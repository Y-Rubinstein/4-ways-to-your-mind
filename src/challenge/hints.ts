// סולם רמזים: עד שלושה רמזים לכל משבצת, מהכללי לקרוב.
// כל רמז מכוון לקבוצה שהמשתמש עוד לא ניסה (החלטה 34: הרמזים נרשמים בהיסטוריה).
import { CORE_GROUPS, type GroupId } from '../engine/families';

export const HINTS_PER_SLOT = 3;

/** מזהה רמז: קבוצה ושלב, למשל "bool-2". נשמר בהיסטוריה. */
export type HintId = `${GroupId}-${1 | 2 | 3}`;

export const HINT_TEXTS: Readonly<Record<GroupId, readonly [string, string, string]>> = {
  math: [
    'נסו לחשוב על חשבון: מה משותף ל-5 ול-7 כשמסתכלים עליהם יחד?',
    '5 + 7 = 12, ו-5 × 7 = 35. מה אפשר לעשות עם מספר כזה ועם x?',
    'נסו להחסיר את x ממספר קבוע אחד, או לחלק מספר קבוע ב-x.',
  ],
  bool: [
    'נסו לחשוב על המספרים בבסיס 2: איך נראים 5 ו-7 בביטים?',
    '5 הוא 101 ו-7 הוא 111. רק ביט אחד מבדיל ביניהם.',
    'האופרטור ^ (XOR) הופך ביטים. איזה מספר הופך בדיוק את הביט האמצעי?',
  ],
  struct: [
    'נסו לחשוב על המספרים כמחרוזת או כאוסף, לא כמספרים.',
    'אפשר להחזיק טבלה קטנה: לכל קלט, הפלט שלו.',
    'נסו אובייקט שבו המפתח 5 מצביע על 7, והמפתח 7 מצביע על 5.',
  ],
  break: [
    'כבר ניסיתם חשבון, ביטים ומבני נתונים. מה עוד יש ב-JavaScript? מחרוזות, אורכים, מיקומים...',
    'אפשר לשאול "איפה" במקום "כמה": באיזה מקום מסתתר x בתוך משהו?',
    'נסו indexOf על מחרוזת שבנויה כך ש-x נמצא בדיוק במקום הנכון.',
  ],
};

/** הקבוצה שהרמז כיוון אליה, למשל "bool" מתוך "bool-2". */
export function hintGroup(id: HintId): GroupId {
  return id.split('-')[0] as GroupId;
}

/** הקבוצה שהרמז הבא יכוון אליה: הראשונה שעוד לא נוסתה, ואם כולן נוסו — פורץ דרך. */
export function targetGroup(triedGroups: ReadonlySet<GroupId>): GroupId {
  return CORE_GROUPS.find((g) => !triedGroups.has(g)) ?? 'break';
}

/**
 * הרמז הבא במשבצת, או null אם כבר נחשפו שלושה.
 * השלב נקבע לפי מספר הרמזים שכבר נחשפו במשבצת; הקבוצה — לפי מה שעוד לא נוסה עכשיו.
 */
export function nextHint(revealedInSlot: readonly HintId[], triedGroups: ReadonlySet<GroupId>): HintId | null {
  if (revealedInSlot.length >= HINTS_PER_SLOT) return null;
  const step = (revealedInSlot.length + 1) as 1 | 2 | 3;
  return `${targetGroup(triedGroups)}-${step}`;
}

export function hintText(id: HintId): string {
  const [group, step] = id.split('-') as [GroupId, string];
  return HINT_TEXTS[group][Number(step) - 1];
}
