// זיהוי הדבקה וקצב הקלדה לא אנושי (החלטה 4).
// פונקציות טהורות: העורך מדווח על כל שינוי (מה נכנס, מה נמחק, מתי), והמעקב מחליט אם יש חשד.

/** הדבקה: קטע של 20 תווים ומעלה שנכנס בשינוי אחד (החלטה 4). */
export const PASTE_MIN_CHARS = 20;
/** קצב: 40 תווים שנכנסו בתוך פחות מ-1500ms (כ-27 תווים בשנייה). */
export const SPEED_WINDOW_CHARS = 40;
export const SPEED_WINDOW_MS = 1500;

export interface EditChange {
  /** הטקסט שנכנס בשינוי (ריק במחיקה). */
  readonly inserted: string;
  /** הטקסט שנמחק בשינוי (ריק בהוספה). */
  readonly removed: string;
}

export interface IntegrityState {
  readonly paste: boolean;
  readonly inhumanSpeed: boolean;
  /** הוספות אחרונות: זמן ומספר תווים. */
  readonly inserts: readonly { readonly at: number; readonly chars: number }[];
  /** טקסט שהמשתמש כבר כתב בעצמו — העתקה ממנו אינה חשודה. */
  readonly ownText: string;
}

export function createIntegrity(ownText = ''): IntegrityState {
  return { paste: false, inhumanSpeed: false, inserts: [], ownText };
}

/** כמה תווים "נחשבים" בהוספה: בלי רווחים לבנים, כי הזחה אוטומטית של העורך אינה הקלדה. */
function countedChars(text: string): number {
  return text.replace(/\s/g, '').length;
}

export function recordEdit(
  state: IntegrityState,
  change: EditChange,
  docBefore: string,
  at: number,
): IntegrityState {
  const known = state.ownText + '\n' + docBefore;
  const ownText = change.removed ? `${state.ownText}\n${change.removed}` : state.ownText;
  const chars = countedChars(change.inserted);
  if (chars === 0) return { ...state, ownText };

  // העתקה מקוד שהמשתמש כבר כתב (פתרון קודם, או גזירה והדבקה בתוך העורך) — לא חשודה.
  // נבדק רק לקטעים גדולים: תו בודד כמעט תמיד מופיע איפשהו בטקסט הקודם.
  const isChunk = chars >= PASTE_MIN_CHARS;
  if (isChunk && known.includes(change.inserted.trim())) return { ...state, ownText };

  const paste = state.paste || isChunk;
  const inserts = [...state.inserts, { at, chars }].filter((i) => at - i.at < SPEED_WINDOW_MS);
  const inWindow = inserts.reduce((sum, i) => sum + i.chars, 0);
  const inhumanSpeed = state.inhumanSpeed || inWindow >= SPEED_WINDOW_CHARS;
  return { paste, inhumanSpeed, inserts, ownText };
}

export function isSuspicious(state: IntegrityState): boolean {
  return state.paste || state.inhumanSpeed;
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
