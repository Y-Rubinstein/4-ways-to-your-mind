// הלקוח של Supabase (שלב 4). כל הפונקציות שקטות: בלי מפתחות — לא קורה כלום;
// כשל רשת — ניסיון חוזר אחד, ואז מוותרים בלי שגיאה ובלי הודעה ב-console.
// supabase-js נטען רק כשצריך אותו (dynamic import), כדי שלא ייכנס לבאנדל הראשי.
import type { SupabaseClient } from '@supabase/supabase-js';
import type { AttemptVerdict, ChallengeResult, PrizeChoice } from '../challenge/state';
import { parseStats, type CommunityStats } from './stats';
import { buildRow, toJson } from './summary';

/**
 * מזהה השורה שנשמרה והסוד שמאפשר לעדכן אותה. נשמרים גם במכשיר, עם הפרופיל האחרון
 * (`StoredRef` ב-progress.ts, החלטה 83), כדי שבחירת כרטיס פרס אחרי רענון תגיע לשרת.
 */
export interface SavedRef {
  readonly id: string;
  readonly token: string;
}

export interface ReportInput {
  readonly code: string;
  readonly verdict: AttemptVerdict | null;
  readonly note: string;
}

/** גבולות אורך — זהים ל-check בטבלאות (supabase/schema.sql). */
export const MAX_REPORT_CODE = 5000;
export const MAX_REPORT_NOTE = 1000;

let client: SupabaseClient | null | undefined;
let clientLoading: Promise<SupabaseClient | null> | undefined;
let retryDelayMs = 800;
/** מזהה השורה של האתגר הנוכחי. דיווחים בזמן האתגר מצביעים עליו, והשמירה בסוף משתמשת בו. */
let sessionId: string | null = null;
let lastSave: Promise<SavedRef | null> | null = null;

function readEnv(): { url: string; key: string } | null {
  const url = String(import.meta.env.VITE_SUPABASE_URL ?? '').trim();
  const key = String(import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim();
  return url && key ? { url, key } : null;
}

/** יש מפתחות ל-Supabase. בלעדיהם האתר עובד כרגיל, בלי לשמור ובלי להשוות. */
export function isCommunityConfigured(): boolean {
  return readEnv() !== null;
}

/** ידוע כבר עכשיו, בלי לטעון את supabase-js, שלא יהיה לקוח. */
function clientUnavailable(): boolean {
  return client === null || (client === undefined && readEnv() === null);
}

/** הלקוח, אחרי טעינה אחת של supabase-js. בלי מפתחות — null, בלי לטעון כלום. */
async function getClient(): Promise<SupabaseClient | null> {
  if (client !== undefined) return client;
  const env = readEnv();
  if (!env) {
    client = null;
    return client;
  }
  clientLoading ??= import('@supabase/supabase-js').then(({ createClient }) => {
    client = createClient(env.url, env.key, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    return client;
  });
  return clientLoading;
}

/** UUID אקראי. crypto.randomUUID קיים רק בהקשר מאובטח; אחרת — getRandomValues. */
export function newId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const hex = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function currentSessionId(): string {
  sessionId ??= newId();
  return sessionId;
}

/** שגיאת PostgREST נושאת קוד (הרשאה, אילוץ). כשל רשת — בלי קוד. */
function isNetworkError(error: unknown): boolean {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code !== 'string' || code === '';
}

type Outcome<T> = { readonly ok: true; readonly data: T } | { readonly ok: false };

async function attempt<T>(op: () => PromiseLike<{ data: T; error: unknown }>): Promise<Outcome<T>> {
  for (let round = 0; round < 2; round++) {
    try {
      const { data, error } = await op();
      if (!error) return { ok: true, data };
      if (!isNetworkError(error)) return { ok: false };
    } catch {
      // כשל רשת שנזרק — ננסה שוב פעם אחת.
    }
    if (round === 0) await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
  }
  return { ok: false };
}

/**
 * שומר שורה אחת לתוצאה (אחרי "סיימתי"). המזהה נוצר בדפדפן, כך שאין צורך לקרוא את השורה חזרה
 * (anon לא יכול לקרוא את results), וניסיון חוזר לא יוצר כפילות.
 */
export function saveResult(result: ChallengeResult): Promise<SavedRef | null> {
  if (clientUnavailable()) return Promise.resolve(null);
  // המזהה נלקח ומתאפס מיד, לפני כל המתנה: דיווח שנשלח אחרי "סיימתי" שייך כבר לאתגר הבא.
  const ref: SavedRef = { id: currentSessionId(), token: newId() };
  sessionId = null;
  const row = buildRow(result, ref.id, ref.token);
  lastSave = getClient().then(async (c) => {
    if (!c) return null;
    const o = await attempt(() => c.from('results').insert(row));
    return o.ok ? ref : null;
  });
  return lastSave;
}

/**
 * מעדכן את בחירת כרטיסי הפרס בשורה שכבר נשמרה. בלי `saved` — השורה האחרונה ששמרנו.
 * עובר דרך הפונקציה set_prize_choices, שמשווה את הסוד. מחזיר true אם השורה עודכנה.
 */
export async function updatePrizeChoices(
  choices: readonly PrizeChoice[] | undefined,
  saved?: SavedRef | null,
): Promise<boolean> {
  if (clientUnavailable() || choices === undefined) return false;
  const pendingSave = lastSave;
  const c = await getClient();
  if (!c) return false;
  const ref = saved ?? (pendingSave ? await pendingSave : null);
  if (!ref) return false;
  const o = await attempt(() =>
    c.rpc('set_prize_choices', { p_id: ref.id, p_token: ref.token, p_choices: toJson(choices) }),
  );
  return o.ok && o.data === true;
}

/** ההתפלגויות המצטברות מהתצוגה community_stats. מחכה לשמירה, כדי שהמשתמש ייכלל. */
export async function fetchCommunityStats(): Promise<CommunityStats | null> {
  if (clientUnavailable()) return null;
  const pendingSave = lastSave;
  const c = await getClient();
  if (!c) return null;
  if (pendingSave) await pendingSave;
  const o = await attempt(() => c.from('community_stats').select('*').maybeSingle());
  return o.ok ? parseStats(o.data) : null;
}

/** "המערכת טעתה כאן": קוד, ה-Verdict והערת המשתמש. מחזיר true אם נשלח. */
export async function sendReport(input: ReportInput): Promise<boolean> {
  if (clientUnavailable()) return false;
  // המזהה נלקח לפני ההמתנה, כדי שהדיווח יצביע על האתגר שבו נשלח.
  const resultId = currentSessionId();
  const c = await getClient();
  if (!c) return false;
  const row = {
    result_id: resultId,
    code: input.code.slice(0, MAX_REPORT_CODE),
    verdict: toJson(input.verdict),
    note: input.note.trim().slice(0, MAX_REPORT_NOTE),
  };
  const o = await attempt(() => c.from('reports').insert(row));
  return o.ok;
}

/** לבדיקות בלבד: מאפס את הלקוח והמצב, וקובע את ההמתנה לפני ניסיון חוזר. */
export function resetCommunityForTests(delayMs = 0): void {
  client = undefined;
  clientLoading = undefined;
  sessionId = null;
  lastSave = null;
  retryDelayMs = delayMs;
}
