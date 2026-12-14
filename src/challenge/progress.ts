// שמירת ההתקדמות במכשיר של המשתמש בלבד (החלטה 78). שום דבר מכאן לא נשלח לשרת.
// הקריאה והכתיבה עוברות דרך KeyValueStore, כך שבבדיקות מזריקים זיכרון במקום localStorage.
import { SLOT_COUNT, type ChallengeResult, type ChallengeState } from './state';

/** מה שצריך מ-localStorage. */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/**
 * עולה כששדה קיים משנה צורה או כשנוסף שדה חובה. שמירה מגרסה אחרת נמחקת בשקט.
 * שדה לא חובה עם ברירת מחדל לא מעלה את הגרסה (החלטה 85).
 */
export const PROGRESS_VERSION = 1;
export const PROGRESS_KEY = 'four-ways:progress';
export const LAST_RESULT_KEY = 'four-ways:last-result';

/** אתגר שלא הסתיים. מעקב ההדבקה (integrity) לא נשמר בכוונה. */
export interface SavedProgress {
  readonly version: number;
  /** שעון קיר ברגע השמירה. הזמן מכאן ועד ההמשך נספר כזמן ברקע. */
  readonly savedAt: number;
  /** הזמן הפעיל ברגע השמירה. */
  readonly activeMs: number;
  readonly state: ChallengeState;
  /** הטיוטה של כל משבצת. */
  readonly drafts: readonly string[];
}

interface SavedResult {
  readonly version: number;
  readonly result: ChallengeResult;
  /** לא חובה (החלטות 83, 85): שמירה ישנה בלעדיו נטענת כרגיל. */
  readonly saved?: StoredRef;
}

/** localStorage, בלי לזרוק: מצב פרטי, מכסה מלאה או דפדפן בלי אחסון פשוט לא שומרים. */
export const browserStore: KeyValueStore = {
  getItem(key) {
    try {
      return globalThis.localStorage?.getItem(key) ?? null;
    } catch {
      return null;
    }
  },
  setItem(key, value) {
    try {
      globalThis.localStorage?.setItem(key, value);
    } catch {
      // אין מקום או אין הרשאה: ממשיכים בלי לשמור.
    }
  },
  removeItem(key) {
    try {
      globalThis.localStorage?.removeItem(key);
    } catch {
      // כנ"ל.
    }
  },
};

/** אחסון בזיכרון, לבדיקות. */
export function memoryStore(initial: Record<string, string> = {}): KeyValueStore & { readonly data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  };
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const SLOT_STATUSES = new Set(['locked', 'active', 'done']);

function isSlot(v: unknown): boolean {
  return isObject(v)
    && typeof v.status === 'string' && SLOT_STATUSES.has(v.status)
    && (v.openedAt === null || isNum(v.openedAt))
    && Array.isArray(v.hints) && Array.isArray(v.hintReveals)
    && isNum(v.msHidden);
}

function isState(v: unknown): v is ChallengeState {
  return isObject(v)
    && typeof v.nickname === 'string'
    && isNum(v.startedAt) && isNum(v.activeStart) && isNum(v.backgroundMs) && isNum(v.returns)
    && (v.lastLongReturnAt === null || isNum(v.lastLongReturnAt))
    && Array.isArray(v.slots) && v.slots.length === SLOT_COUNT && v.slots.every(isSlot)
    && Array.isArray(v.accepted) && Array.isArray(v.history)
    && Array.isArray(v.explanations) && Array.isArray(v.nudges)
    && (v.engineErrors === undefined || Array.isArray(v.engineErrors));
}

/**
 * engineErrors נוסף אחרי גרסה 1 (החלטה 80). שמירה ישנה בלעדיו נטענת עם רשימה ריקה,
 * ולכן מספר הגרסה לא עלה: שדה לא חובה עם ברירת מחדל לא מעלה גרסה (החלטה 85).
 */
function withEngineErrors<T extends object>(v: T): T & { engineErrors: unknown[] } {
  const errors = (v as { engineErrors?: unknown }).engineErrors;
  return { ...v, engineErrors: Array.isArray(errors) ? errors : [] };
}

function parse(raw: string | null): unknown {
  if (raw === null) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/** האתגר הפתוח, אם יש. שמירה מגרסה ישנה או פגומה נמחקת בשקט. */
export function loadProgress(store: KeyValueStore): SavedProgress | null {
  const raw = store.getItem(PROGRESS_KEY);
  if (raw === null) return null;
  const v = parse(raw);
  const ok = isObject(v)
    && v.version === PROGRESS_VERSION
    && isNum(v.savedAt) && isNum(v.activeMs)
    && isState(v.state)
    && Array.isArray(v.drafts) && v.drafts.length === SLOT_COUNT && v.drafts.every((d) => typeof d === 'string');
  if (!ok) {
    store.removeItem(PROGRESS_KEY);
    return null;
  }
  return { ...v, state: withEngineErrors(v.state as ChallengeState) } as unknown as SavedProgress;
}

export function saveProgress(
  store: KeyValueStore,
  progress: Omit<SavedProgress, 'version'>,
): void {
  store.setItem(PROGRESS_KEY, JSON.stringify({ version: PROGRESS_VERSION, ...progress }));
}

export function clearProgress(store: KeyValueStore): void {
  store.removeItem(PROGRESS_KEY);
}

/**
 * המזהה והסוד של השורה ב-Supabase (`SavedRef`), נשמרים לצד הפרופיל האחרון (החלטה 83),
 * כדי שבחירת כרטיסי פרס אחרי רענון תגיע לשרת. שדה לא חובה (החלטה 85).
 */
export interface StoredRef {
  readonly id: string;
  readonly token: string;
}

function isRef(v: unknown): v is StoredRef {
  return isObject(v) && typeof v.id === 'string' && typeof v.token === 'string';
}

/** הפרופיל האחרון, כדי שרענון של הדף לא יאבד אותו. גרסה ישנה או פגומה נמחקת בשקט. */
export function loadLastResult(store: KeyValueStore): ChallengeResult | null {
  const raw = store.getItem(LAST_RESULT_KEY);
  if (raw === null) return null;
  const v = parse(raw);
  const r = isObject(v) && v.version === PROGRESS_VERSION ? v.result : null;
  const ok = isObject(r)
    && typeof r.nickname === 'string'
    && isNum(r.durationMs)
    && Array.isArray(r.solutions) && Array.isArray(r.history) && Array.isArray(r.hintsBySlot)
    && Array.isArray(r.explanations) && Array.isArray(r.nudges) && Array.isArray(r.prizeChoices)
    && (r.engineErrors === undefined || Array.isArray(r.engineErrors));
  if (!ok) {
    store.removeItem(LAST_RESULT_KEY);
    return null;
  }
  return withEngineErrors(r) as unknown as ChallengeResult;
}

/** המזהה והסוד של הפרופיל האחרון, או null: שמירה ישנה בלעדיהם, או שדה פגום (בלי למחוק את הפרופיל). */
export function loadLastSavedRef(store: KeyValueStore): StoredRef | null {
  if (loadLastResult(store) === null) return null;
  const v = parse(store.getItem(LAST_RESULT_KEY));
  const saved = isObject(v) ? v.saved : undefined;
  return isRef(saved) ? { id: saved.id, token: saved.token } : null;
}

export function saveLastResult(store: KeyValueStore, result: ChallengeResult, saved: StoredRef | null = null): void {
  const entry: SavedResult = saved ? { version: PROGRESS_VERSION, result, saved } : { version: PROGRESS_VERSION, result };
  store.setItem(LAST_RESULT_KEY, JSON.stringify(entry));
}

/** מוסיף את המזהה והסוד לפרופיל האחרון שכבר נשמר. בלי פרופיל שמור (למשל אחרי "להתחיל מחדש") — לא כותב כלום. */
export function saveLastSavedRef(store: KeyValueStore, saved: StoredRef): void {
  const result = loadLastResult(store);
  if (result) saveLastResult(store, result, saved);
}

/** מוחק את הפרופיל האחרון, ואיתו את המזהה והסוד (החלטה 83). */
export function clearLastResult(store: KeyValueStore): void {
  store.removeItem(LAST_RESULT_KEY);
}
