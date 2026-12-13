// הלקוח של Supabase (שלב 4). כל הפונקציות שקטות: בלי מפתחות — לא קורה כלום;
// כשל רשת — ניסיון חוזר אחד, ואז מוותרים בלי שגיאה ובלי הודעה ב-console.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { AttemptVerdict, ChallengeResult } from '../challenge/state';
import { parseStats, type CommunityStats } from './stats';
import { buildRow, toJson } from './summary';

/** מזהה השורה שנשמרה והסוד שמאפשר לעדכן אותה. */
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

function getClient(): SupabaseClient | null {
  if (client !== undefined) return client;
  const env = readEnv();
  client = env
    ? createClient(env.url, env.key, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      })
    : null;
  return client;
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
  const c = getClient();
  if (!c) return Promise.resolve(null);
  const ref: SavedRef = { id: currentSessionId(), token: newId() };
  sessionId = null;
  const row = buildRow(result, ref.id, ref.token);
  lastSave = attempt(() => c.from('results').insert(row)).then((o) => (o.ok ? ref : null));
  return lastSave;
}

/**
 * מעדכן את בחירת כרטיסי הפרס בשורה שכבר נשמרה. בלי `saved` — השורה האחרונה ששמרנו.
 * עובר דרך הפונקציה set_prize_choices, שמשווה את הסוד. מחזיר true אם השורה עודכנה.
 */
export async function updatePrizeChoices(choices: unknown, saved?: SavedRef | null): Promise<boolean> {
  const c = getClient();
  if (!c || choices === undefined) return false;
  const ref = saved ?? (lastSave ? await lastSave : null);
  if (!ref) return false;
  const o = await attempt(() =>
    c.rpc('set_prize_choices', { p_id: ref.id, p_token: ref.token, p_choices: toJson(choices) }),
  );
  return o.ok && o.data === true;
}

/** ההתפלגויות המצטברות מהתצוגה community_stats. מחכה לשמירה, כדי שהמשתמש ייכלל. */
export async function fetchCommunityStats(): Promise<CommunityStats | null> {
  const c = getClient();
  if (!c) return null;
  if (lastSave) await lastSave;
  const o = await attempt(() => c.from('community_stats').select('*').maybeSingle());
  return o.ok ? parseStats(o.data) : null;
}

/** "המערכת טעתה כאן": קוד, ה-Verdict והערת המשתמש. מחזיר true אם נשלח. */
export async function sendReport(input: ReportInput): Promise<boolean> {
  const c = getClient();
  if (!c) return false;
  const row = {
    result_id: currentSessionId(),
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
  sessionId = null;
  lastSave = null;
  retryDelayMs = delayMs;
}
