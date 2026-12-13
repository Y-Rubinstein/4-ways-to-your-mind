// כרטיסי פרס (החלטה 69, מחליפה את הגלריה של החלטה 44).
// כל פתרון שהתקבל שווה מפתח אחד, וכל מפתח פותח כרטיס סגור אחד. הכרטיסים הם הדוגמאות
// מהטבלה של החלטה 11, פחות מה שהמשתמש כבר מצא בעצמו (לפי משפחה ורמה).
// פונקציות טהורות. הבחירות נשמרות ב-ChallengeResult.prizeChoices (החלטה 34).
import type { AcceptedSolution, PrizeChoice } from '../challenge/state';
import { FAMILIES, LEVELS, getFamily, type FamilyId, type GroupId, type LevelId } from '../engine/families';

export type { PrizeChoice };

type CoreFamilyId = Exclude<FamilyId, 'breakthrough'>;

/** הרעיון של המשפחה בשורה אחת. מוצג על כרטיס פתוח. */
export const FAMILY_IDEAS: Readonly<Record<CoreFamilyId, string>> = {
  'constant-sum': 'שני המספרים מסתכמים ל-12.',
  'constant-product': 'שני המספרים מוכפלים ל-35.',
  modulo: 'שארית החלוקה מסובבת את המספרים במעגל.',
  'digit-sum': 'סכום הספרות של מספר שנבחר בקפידה.',
  'math-functions': 'פונקציה מתמטית מוכנה שעושה את העבודה.',
  'xor-bits': 'XOR הופך בדיוק את הביטים שבהם 5 ו-7 שונים.',
  'binary-digit-flip': 'כותבים את המספר בבינארית ומחליפים ספרה.',
  mapping: 'טבלה קטנה: לכל קלט, הפלט שלו.',
  'array-index': 'רצף שבו 5 ו-7 החליפו מקום, ו-x הוא המיקום.',
  complement: 'מתחילים מהזוג ומסלקים את מה שקיבלנו.',
};

interface PrizeSource {
  readonly family: CoreFamilyId;
  readonly level: LevelId;
  /** קוד שרץ באמת. מסווג למשפחה ולרמה של הכרטיס (נבדק ב-prizes.test.ts). */
  readonly code: string;
  /** 2–4 מילים. מסקרן, ולא מגלה את התשובה. */
  readonly hint: string;
  /** משפט אחד: למה זה עובד. */
  readonly explain: string;
}

/** תא אחד בטבלה של החלטה 11 = כרטיס אחד. "פורץ דרך" אינו כרטיס: אין לו דוגמה. */
const SOURCES: readonly PrizeSource[] = [
  {
    family: 'constant-sum', level: 'direct', code: 'x => 12 - x',
    hint: 'מספר אחד קבוע',
    explain: '5 + 7 = 12, ולכן 12 פחות אחד מהם הוא תמיד השני.',
  },
  {
    family: 'constant-sum', level: 'deep', code: 'x => 6 + (6 - x)',
    hint: 'באמצע בין השניים',
    explain: '6 יושב בדיוק באמצע בין 5 ל-7, ו-6 + (6 - x) מעביר את x לצד השני של האמצע.',
  },
  {
    family: 'constant-sum', level: 'generalizing', code: 'x => 5 + 7 - x',
    hint: 'בלי מספר קסם',
    explain: 'בלי מספר קסם שחושב מראש: מחברים את שני המספרים ומורידים את זה שהגיע.',
  },
  {
    family: 'constant-product', level: 'deep', code: 'x => 35 / x',
    hint: 'חילוק במקום חיסור',
    explain: '5 × 7 = 35, ולכן 35 חלקי אחד מהם הוא השני.',
  },
  {
    family: 'constant-product', level: 'creative', code: 'x => 35 * x ** -1',
    hint: 'חזקה שלילית אחת',
    explain: 'x ** -1 הוא 1 חלקי x, כך שזה בדיוק 35 / x בכתיב אחר.',
  },
  {
    family: 'constant-product', level: 'generalizing', code: 'x => 5 * 7 / x',
    hint: 'כפל של הזוג',
    explain: 'המכפלה נבנית מ-5 ומ-7 עצמם, והחילוק ב-x משאיר את השני.',
  },
  {
    family: 'modulo', level: 'deep', code: 'x => (x + 2) % 4 + 4',
    hint: 'מה נשאר אחרי חלוקה?',
    explain: 'השארית מגלגלת את המספרים במעגל: (5 + 2) % 4 + 4 יוצא 7, ו-(7 + 2) % 4 + 4 יוצא 5.',
  },
  {
    family: 'digit-sum', level: 'creative', code: 'x => [...String(30 - x)].reduce((sum, d) => sum + Number(d), 0)',
    hint: 'כל ספרה נספרת',
    explain: '30 - 5 = 25 ו-2 + 5 = 7, ואילו 30 - 7 = 23 ו-2 + 3 = 5.',
  },
  {
    family: 'math-functions', level: 'creative', code: 'x => Math.abs(x - 12)',
    hint: 'מרחק בלי כיוון',
    explain: 'המרחק של 5 מ-12 הוא 7, המרחק של 7 מ-12 הוא 5, ו-Math.abs מחזיר בדיוק מרחק.',
  },
  {
    family: 'xor-bits', level: 'deep', code: 'x => x ^ 2',
    hint: 'ביט אחד מבדיל',
    explain: '5 הוא 101 ו-7 הוא 111, ו-x ^ 2 הופך בדיוק את הביט האמצעי.',
  },
  {
    family: 'xor-bits', level: 'creative', code: 'x => (~x & 7) | 5',
    hint: 'היפוך, מסכה ועוד מסכה',
    explain: '~x הופך את כל הביטים, & 7 משאיר את שלושת האחרונים, ו-| 5 מחזיר את הביטים שמשותפים ל-5 ול-7.',
  },
  {
    family: 'xor-bits', level: 'generalizing', code: 'x => x ^ 5 ^ 7',
    hint: '5 ו-7 בעצמם',
    explain: 'XOR מבטל כל מה שמופיע פעמיים, ולכן x ^ 5 ^ 7 משאיר את המספר שאינו x.',
  },
  {
    family: 'binary-digit-flip', level: 'creative', code: 'x => parseInt("1" + (1 - x.toString(2)[1]) + "1", 2)',
    hint: 'שפה של אפס ואחד',
    explain: 'x.toString(2) נותן "101" או "111", מחליפים את הספרה האמצעית וממירים חזרה.',
  },
  {
    family: 'mapping', level: 'direct', code: 'x => ({5: 7, 7: 5})[x]',
    hint: 'התשובה כבר כתובה',
    explain: 'אובייקט שבו המפתח 5 מצביע על 7 והמפתח 7 מצביע על 5: בלי חשבון, רק שליפה.',
  },
  {
    family: 'array-index', level: 'deep', code: 'x => "1234765"[x - 1]',
    hint: 'המקום הוא התשובה',
    explain: 'ב-"1234765" יושב 7 במקום של 5 ו-5 במקום של 7, ו-x - 1 הוא האינדקס.',
  },
  {
    family: 'complement', level: 'creative', code: 'x => "57".replace(x, "")',
    hint: 'המספר כמחרוזת',
    explain: 'מוחקים את x מתוך "57", ומה שנשאר הוא השני.',
  },
  {
    family: 'complement', level: 'generalizing', code: 'x => { const s = new Set([5, 7]); s.delete(x); return [...s][0]; }',
    hint: 'מוציאים אחד, נשאר אחד',
    explain: 'שמים את 5 ו-7 בקבוצה, מוחקים ממנה את x, ומחזירים את מי שנשאר.',
  },
];

export interface PrizeCard extends PrizeSource {
  /** `${family}/${level}` */
  readonly id: string;
  readonly group: GroupId;
  readonly name: string;
  readonly idea: string;
}

const familyOrder = (id: FamilyId) => FAMILIES.findIndex((f) => f.id === id);
const levelOrder = (id: LevelId) => LEVELS.findIndex((l) => l.id === id);

/** כל הכרטיסים, לפי סדר המשפחות והרמות בטבלה. */
export const PRIZE_CARDS: readonly PrizeCard[] = [...SOURCES]
  .sort((a, b) => familyOrder(a.family) - familyOrder(b.family) || levelOrder(a.level) - levelOrder(b.level))
  .map((s) => {
    const family = getFamily(s.family);
    return { ...s, id: `${s.family}/${s.level}`, group: family.group, name: family.name, idea: FAMILY_IDEAS[s.family] };
  });

/** מפתח לכל פתרון שהתקבל, כולל במילים ובעבודה עם AI. מי שסיים בלי פתרונות מקבל מפתח אחד. */
export function prizeKeys(solutions: readonly unknown[]): number {
  return Math.max(1, solutions.length);
}

type Found = Pick<AcceptedSolution, 'family' | 'level'>;

/** הכרטיסים שמוצגים: כל הטבלה, פחות מה שהמשתמש כבר מצא (משפחה ורמה). */
export function prizeCardsFor(solutions: readonly Found[]): PrizeCard[] {
  return PRIZE_CARDS.filter((c) => !solutions.some((s) => s.family === c.family && s.level === c.level));
}

export function isOpened(card: Pick<PrizeCard, 'family' | 'level'>, choices: readonly PrizeChoice[]): boolean {
  return choices.some((c) => c.familyId === card.family && c.level === card.level);
}

export function keysLeft(keys: number, choices: readonly PrizeChoice[]): number {
  return Math.max(0, keys - choices.length);
}

/**
 * פותח כרטיס ומחזיר את רשימת הבחירות החדשה. אין מפתחות, או שהכרטיס כבר פתוח — אותה רשימה בדיוק.
 * `order` מתחיל ב-1.
 */
export function openPrize(
  choices: readonly PrizeChoice[],
  card: Pick<PrizeCard, 'family' | 'level'>,
  keys: number,
  msFromProfileOpen: number,
): readonly PrizeChoice[] {
  if (keysLeft(keys, choices) === 0 || isOpened(card, choices)) return choices;
  return [
    ...choices,
    { familyId: card.family, level: card.level, order: choices.length + 1, msFromProfileOpen: Math.max(0, msFromProfileOpen) },
  ];
}
