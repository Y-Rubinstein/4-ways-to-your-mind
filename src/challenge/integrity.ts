// זיהוי הדבקה וקצב הקלדה לא אנושי (החלטות 35, 50).
// פונקציות טהורות: העורך מדווח על כל שינוי (מה נכנס, מה נמחק, מתי), והמעקב מחליט אם יש חשד.
// חשד לא פוסל: הוא רק פותח את השאלה "איך הקוד נוצר?" (החלטה 50).

/** הדבקה: קטע של 20 תווים ומעלה שנכנס בשינוי אחד (החלטה 35). */
export const PASTE_MIN_CHARS = 20;
/** קצב: 40 תווים שנכנסו בתוך פחות מ-1500ms (כ-27 תווים בשנייה). */
export const SPEED_WINDOW_CHARS = 40;
export const SPEED_WINDOW_MS = 1500;

export interface EditChange {
  /** הטקסט שנכנס בשינוי (ריק במחיקה). */
  readonly inserted: string;
  /** הטקסט שנמחק בשינוי (ריק בהוספה). */
  readonly removed: string;
  /** השינוי הגיע מ-undo או מ-redo, לא מהקלדה או מהדבקה. */
  readonly history?: boolean;
}

/** מה שהמשתמש אמר על הטיוטה הנוכחית אחרי השאלה (החלטה 50). */
export type Declaration = 'ai' | 'self';

export interface IntegrityState {
  readonly paste: boolean;
  readonly inhumanSpeed: boolean;
  /** הוספות אחרונות: זמן ומספר תווים. */
  readonly inserts: readonly { readonly at: number; readonly chars: number }[];
  /** טקסט שהמשתמש כבר כתב בעצמו — העתקה ממנו אינה חשודה. */
  readonly ownText: string;
  /** קטעים חשודים: הודבקו, או נמחקו כשהטיוטה הייתה חשודה. undo/redo שמחזיר אותם — חשוד. */
  readonly foreign: readonly string[];
  /** ההצהרה על הטיוטה הנוכחית. נשמרת עד שהטיוטה מתרוקנת. */
  readonly declared: Declaration | null;
}

export function createIntegrity(ownText = '', foreign: readonly string[] = []): IntegrityState {
  return { paste: false, inhumanSpeed: false, inserts: [], ownText, foreign, declared: null };
}

/** טיוטה חדשה: הדגלים וההצהרה מתאפסים, הזיכרון של מה שכתוב ומה שחשוד נשאר. */
export function freshDraft(state: IntegrityState): IntegrityState {
  return createIntegrity(state.ownText, state.foreign);
}

/** כמה תווים "נחשבים" בהוספה: בלי רווחים לבנים, כי הזחה אוטומטית של העורך אינה הקלדה. */
function countedChars(text: string): number {
  return text.replace(/\s/g, '').length;
}

/** הטיוטה מכילה כרגע קוד שלא נכתב (או שלא הוצהר שנכתב) ביד. */
function isTainted(state: IntegrityState): boolean {
  return state.paste || state.inhumanSpeed || state.declared === 'ai';
}

function overlapsForeign(text: string, foreign: readonly string[]): boolean {
  const trimmed = text.trim();
  return foreign.some((f) => f !== '' && (trimmed.includes(f) || f.includes(trimmed)));
}

/** טקסט, או פונקציה שמחזירה אותו — כשחישוב הטקסט יקר ונחוץ רק לפעמים. */
export type LazyText = string | (() => string);

function textOf(text: LazyText): string {
  return typeof text === 'function' ? text() : text;
}

/**
 * @param docBefore הטקסט שהמשתמש כבר כתב לפני השינוי. מחושב רק לקטע גדול (הדבקה אפשרית).
 */
export function recordEdit(
  state: IntegrityState,
  change: EditChange,
  docBefore: LazyText,
  at: number,
): IntegrityState {
  // מחיקה: טקסט שנמחק מטיוטה נקייה הוא של המשתמש (גזירה והדבקה בתוך העורך).
  // מטיוטה חשודה — הוא לא נזקף לזכותו, אלא נרשם כחשוד (specs/stage-2/review.md, ממצא 3).
  let { ownText, foreign } = state;
  if (change.removed) {
    if (!isTainted(state)) ownText = `${ownText}\n${change.removed}`;
    else if (countedChars(change.removed) >= PASTE_MIN_CHARS) foreign = [...foreign, change.removed.trim()];
  }
  const base = { ...state, ownText, foreign };

  const chars = countedChars(change.inserted);
  if (chars === 0) return base;
  const isChunk = chars >= PASTE_MIN_CHARS;

  // undo/redo אינו הקלדה ואינו הדבקה (specs/stage-2/review.md, ממצא 7) — אלא אם הוא מחזיר קטע חשוד.
  if (change.history) {
    return isChunk && overlapsForeign(change.inserted, foreign) ? { ...base, paste: true } : base;
  }

  // העתקה מקוד שהמשתמש כבר כתב (פתרון קודם, או גזירה והדבקה בתוך העורך) — לא חשודה.
  // נבדק רק לקטעים גדולים: תו בודד כמעט תמיד מופיע איפשהו בטקסט הקודם.
  if (isChunk && `${state.ownText}\n${textOf(docBefore)}`.includes(change.inserted.trim())) return base;

  const paste = state.paste || isChunk;
  const nextForeign = isChunk ? [...foreign, change.inserted.trim()] : foreign;
  const inserts = [...state.inserts, { at, chars }].filter((i) => at - i.at < SPEED_WINDOW_MS);
  const inWindow = inserts.reduce((sum, i) => sum + i.chars, 0);
  const inhumanSpeed = state.inhumanSpeed || inWindow >= SPEED_WINDOW_CHARS;
  return { ...base, paste, inhumanSpeed, inserts, foreign: nextForeign };
}

/**
 * כל השינויים של אירוע עריכה אחד.
 * @param selfWrittenCode קוד שהמשתמש כבר הגיש כשלו (בלי ניסיונות שהוחלפו ובלי קוד שהוצהר כ-AI).
 * אפשר להעביר פונקציה: היא נקראת רק כשנכנס קטע גדול, ולכל היותר פעם אחת.
 * טיוטה שהתרוקנה מתחילה מחדש: הדגלים וההצהרה מתאפסים.
 */
export function recordEdits(
  state: IntegrityState,
  changes: readonly EditChange[],
  selfWrittenCode: LazyText,
  draftBefore: string,
  draftAfter: string,
  at: number,
): IntegrityState {
  let docBefore: string | null = null;
  const known = () => (docBefore ??= `${textOf(selfWrittenCode)}\n${draftBefore}`);
  let track = state;
  for (const change of changes) track = recordEdit(track, change, known, at);
  return draftAfter.trim() === '' ? freshDraft(track) : track;
}

export function isSuspicious(state: IntegrityState): boolean {
  return state.paste || state.inhumanSpeed;
}

/** אחרי שהמשתמש ענה על השאלה: הדגלים מתאפסים, וההצהרה חלה על הטיוטה עד שתתרוקן. */
export function declare(state: IntegrityState, declared: Declaration): IntegrityState {
  return { ...state, paste: false, inhumanSpeed: false, inserts: [], declared };
}

/** הפרש בין שני מצבים של טקסט: תחילית וסיומת משותפות, והאמצע הוא השינוי. לעורך textarea. */
export function diffText(before: string, after: string): EditChange {
  let start = 0;
  const max = Math.min(before.length, after.length);
  while (start < max && before[start] === after[start]) start += 1;
  let end = 0;
  while (
    end < max - start
    && before[before.length - 1 - end] === after[after.length - 1 - end]
  ) end += 1;
  return {
    inserted: after.slice(start, after.length - end),
    removed: before.slice(start, before.length - end),
  };
}
