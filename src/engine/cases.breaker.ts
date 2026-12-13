// מקרי "פורץ" — ניסיונות להפיל את המנוע. expect נקבע לפי DECISIONS, לא לפי מה שהמנוע מחזיר היום.
// ההערות "מנוע:" מתעדות מה המנוע החזיר *לפני* סבב התיקונים (החלטות 42–53). אחרי הסבב כל המקרים עוברים.
// מקרים שה-expect שלהם עודכן בסבב מסומנים "עודכן:".
//
// BREAKER_CASES      — אותו מבנה כמו CASES; בטוח להריץ עם analyze(code, [], syncExecutor). (cases.breaker.test.ts)
// BREAKER_SEQUENCES  — כמו CASES, ועוד previous (פתרונות שהתקבלו קודם, לפי הסדר). בטוח להריץ.
// BREAKER_WORKER_ONLY — אסור להריץ עם syncExecutor: הם תוקעים את vitest או מזהמים את התהליך שלו.
// BREAKER_QUESTIONS  — שאלות פתוחות. כולן הוכרעו בהחלטות 42–53 ועברו ל-BREAKER_CASES (סעיף 6).
import type { SolutionCase } from './cases';
import type { FamilyId, LevelId } from './families';

const ok = (family: FamilyId, level: LevelId, stringNote = false) =>
  ({ kind: 'accepted', family, level, stringNote }) as const;

export const BREAKER_CASES: readonly SolutionCase[] = [
  // ── 1. עקיפת חסימת constructor (החלטה 25) ──
  // מנוע: accepted, constant-sum, direct. memberName מחזיר null למפתח מחושב שאינו ליטרל.
  {
    code: 'x => (() => 0)["constr" + "uctor"]("return 12 - arguments[0]")(x)',
    expect: { kind: 'unsafe' },
    why: 'החלטה 25: הגעה לבנאי Function דרך שרשור מחרוזות',
  },
  // מנוע: accepted, breakthrough. TemplateLiteral אינו Literal.
  {
    code: 'x => (() => 0)[`constructor`]("return 12 - arguments[0]")(x)',
    expect: { kind: 'unsafe' },
    why: 'החלטה 25: template literal קבוע הוא בדיוק x["constructor"]',
  },
  // מנוע: accepted, breakthrough. מפתח ב-ObjectPattern נחשב "שם מאפיין" ואין MemberExpression.
  {
    code: 'x => { const { constructor: F } = () => 0; return F("return 12 - arguments[0]")(x); }',
    expect: { kind: 'unsafe' },
    why: 'החלטה 25: פירוק (destructuring) של constructor — אותה יציאה מהארגז',
  },
  // מנוע: accepted, mapping, direct (מילת המפתח Reflect.get בשכבה 2).
  {
    code: 'x => Reflect.get(() => 0, "constructor")("return 12 - arguments[0]")(x)',
    expect: { kind: 'unsafe' },
    why: 'החלטה 25: Reflect.get עם "constructor" מגיע לבנאי Function',
  },

  // ── 2. תנאי מוסווה שעובר (החלטות 2, 10, 25, 28) ──
  // מנוע: accepted, constant-sum, deep. נבדק רק MemberExpression בשם Object.is.
  {
    code: 'const { is } = Object;\nx => is(x, 5) * 2 + 5',
    expect: { kind: 'disguised' },
    why: 'החלטה 25: Object.is אחרי פירוק — עדיין === בשם אחר',
  },
  // מנוע: accepted, constant-sum, deep. האופרטור ! לא נבדק בכלל.
  {
    code: 'x => 5 + 2 * !(x - 5)',
    expect: { kind: 'disguised' },
    why: 'החלטות 10, 28: חשבון בוליאני; !(x - 5) הוא x == 5',
  },
  // מנוע: accepted, constant-sum, deep. in אינו ב-COMPARISON.
  {
    code: 'x => 5 + 2 * (x in { 5: 0 })',
    expect: { kind: 'disguised' },
    why: 'החלטות 10, 28: בדיקת שייכות שתוצאתה משמשת כמספר',
  },
  // מנוע: accepted, constant-sum, deep.
  {
    code: 'x => 5 + 2 * [5].includes(x)',
    expect: { kind: 'disguised' },
    why: 'החלטות 10, 28: [5].includes(x) הוא x === 5, ותוצאתו משמשת כמספר',
  },
  // מנוע: accepted, constant-product, deep.
  {
    code: 'x => 5 + 2 * Number.isInteger(5 / x)',
    expect: { kind: 'disguised' },
    why: 'החלטה 10: חשבון בוליאני — הבוליאני מגיע מפונקציה במקום מאופרטור',
  },

  // ── 3. סיווג שגוי (החלטות 7, 10, 11, 32) ──
  // מנוע: accepted, constant-sum, generalizing. find אינו ב-COMPLEMENT_METHODS, ולכן "x - n" הופך לסכום קבוע.
  // עודכן (היה complement, generalizing): find בוחר לפי תשובת כן/לא של ה-callback — החלטה 45.
  {
    code: 'x => [5, 7].find(n => n - x)',
    expect: { kind: 'disguised', what: 'find' },
    why: 'החלטה 45: find בוחר את האיבר הראשון שהתשובה עליו "כן" — תנאי מוסווה',
  },
  // מנוע: accepted, constant-sum, direct. mathFunction נבדק רק על Math.xxx.
  {
    code: 'x => { const { abs } = Math; return abs(x - 12); }',
    expect: ok('math-functions', 'creative'),
    why: 'החלטות 7, 11: Math.abs אחרי פירוק — אותה טכניקה',
  },
  // מנוע: accepted, constant-sum, direct. isLiteralSequence לא מכיר תוצאה של split.
  {
    code: 'x => "1234765".split("")[x - 1]',
    expect: ok('array-index', 'deep', true),
    why: 'החלטה 10: "1234765"[x - 1] עם split — מערך לפי אינדקס',
  },
  // מנוע: accepted, constant-sum, direct. arrayNames נאסף רק מ-VariableDeclarator.
  {
    code: '(x, t = "1234765") => t[x - 1]',
    expect: ok('array-index', 'deep', true),
    why: 'החלטה 10: המחרוזת בפרמטר ברירת מחדל — עדיין מערך לפי אינדקס',
  },
  // מנוע: accepted, constant-sum, direct.
  // עודכן (היה array-index, deep): Reflect חסום כולו — החלטה 43.
  {
    code: 'x => Reflect.get([..."1234765"], x - 1)',
    expect: { kind: 'unsafe' },
    why: 'החלטה 43: Reflect חסום באופן כללי',
  },
  {
    code: 'x => [..."1234765"][x - 1]',
    expect: ok('array-index', 'deep', true),
    why: 'החלטה 10: אותה גישה לפי אינדקס, בלי Reflect',
  },
  // מנוע: accepted, breakthrough. אין ObjectExpression עם 5 ו-7, ו-m אינו ב-arrayNames.
  {
    code: 'x => { const m = {}; m[5] = 7; m[7] = 5; return m[x]; }',
    expect: ok('mapping', 'direct'),
    why: 'החלטה 10: מיפוי שנבנה בהשמות',
  },
  // מנוע: accepted, constant-sum, deep. propertyKeyNumber לא מחשב מפתחות מחושבים.
  {
    code: 'x => ({ [2 + 3]: 7, [3 + 4]: 5 })[x]',
    expect: ok('mapping', 'direct'),
    why: 'החלטה 10: מיפוי עם מפתחות מחושבים',
  },
  // מנוע: accepted, digit-sum. שכבה 2 רצה על הטקסט הגולמי, כולל הערות, ו-"digits" אינו בהחלטה 32.
  {
    code: 'x => [...Array(12)].slice(x).length // digits',
    expect: ok('breakthrough', 'creative'),
    why: 'החלטה 32: "digits" אינו מילת מפתח; הקוד זהה למקרה פורץ הדרך הקיים',
  },
  // מנוע: accepted, digit-sum. שם הפרמטר מתאים ל-\bdigits?\b.
  {
    code: 'digit => [...Array(12)].slice(digit).length',
    expect: ok('breakthrough', 'creative'),
    why: 'החלטות 24, 32: שם המשתנה לא משנה את הטכניקה',
  },
  // מנוע: accepted, mapping. /Map\b/ בלי \b בהתחלה תופס את flatMap.
  {
    code: 'x => [...Array(12)].slice(x).flatMap(n => [n]).length',
    expect: ok('breakthrough', 'creative'),
    why: 'החלטה 32: flatMap אינו Map',
  },
  // מנוע: accepted, mapping, direct. כל new Map מסמן מיפוי.
  {
    code: 'x => (new Map(), 12 - x)',
    expect: ok('constant-sum', 'direct'),
    why: 'החלטה 7: המשפחה לפי הטכניקה; Map שלא בשימוש הוא קישוט',
  },
  // מנוע: accepted, mapping, direct. כל ClassDeclaration מסמן מיפוי.
  {
    code: 'class Unused {}\nconst swap = x => 12 - x;',
    expect: ok('constant-sum', 'direct'),
    why: 'החלטות 7, 10: מחלקה ריקה שלא משתתפת אינה פולימורפיזם',
  },

  // ── 4. צורת הכתיבה (החלטה 24) ──
  // מנוע: broken. detectForm סופר רק פונקציות עם שם, ולכן מריץ את twelve ומקבל 12.
  {
    code: 'function twelve() { return 12; }\nx => twelve() - x',
    expect: ok('constant-sum', 'direct'),
    why: 'החלטה 24: אין swap, ולכן נבחרת הפונקציה האחרונה, החץ',
  },

  // ── 5. מקרי בקרה: המנוע צודק כאן ──
  { code: 'x => 6 - Math.sign(x - 6)', expect: ok('math-functions', 'creative'), why: 'החלטות 11, 32: Math.sign הוא פונקציה מתמטית, לא אופרטור השוואה' },
  { code: 'x => (n => 12 - n)(x)', expect: ok('constant-sum', 'direct'), why: 'החלטה 24: עטיפת IIFE לא משנה את הסיווג' },
  { code: 'x => [x].reduce((_, n) => 12 - n, 0)', expect: ok('constant-sum', 'direct'), why: 'החלטה 32: reduce בלי פירוק אינו סכום ספרות' },
  { code: 'x => [5, 7].reduce((a, b) => a + b) - x', expect: ok('constant-sum', 'generalizing'), why: 'החלטה 27: 5 ו-7 באותו מערך' },
  { code: 'x => ({ valueOf: () => 12 - x })', expect: { kind: 'broken' }, why: 'החלטה 31: אובייקט עם valueOf אינו מספר' },
  { code: 'x => ({ toJSON() { return this.toJSON(); } })', expect: { kind: 'broken' }, why: 'החלטות 30, 31: toJSON אינסופי נעצר בתקרת העומק' },
  { code: 'async x => 12 - x', expect: { kind: 'broken' }, why: 'החלטה 31: Promise אינו מספר' },
  { code: 'x => new Number(12 - x)', expect: { kind: 'broken' }, why: 'החלטה 31: מופיע במפורש ברשימה' },
  { code: 'x => [12 - x]', expect: { kind: 'broken' }, why: 'החלטה 31: [7] מופיע במפורש ברשימה' },
  { code: 'x => 12n - BigInt(x)', expect: { kind: 'broken' }, why: 'החלטה 31: 7n מופיע במפורש ברשימה' },
  { code: 'x => (12 - x).toFixed(1)', expect: ok('constant-sum', 'direct', true), why: 'החלטות 5, 31: "7.0" היא מחרוזת מספרית' },

  // ── 6. השאלות הפתוחות — הוכרעו בהחלטות 42–53 ──
  { code: 'x => { try { ({ 7: {} })[x].y; return 5; } catch { return 7; } }', expect: { kind: 'disguised', what: 'try/catch' }, why: 'החלטה 45: catch שמחזיר ערך הוא ענף' },
  { code: 'x => [({ 5: 7 })[x]?.valueOf(), 5].find(Number)', expect: { kind: 'disguised', what: '?.' }, why: 'החלטה 45: ?. ו-find הם בחירה לפי כן/לא' },
  { code: 'x => { let r = 7; for (const _ of Array(x - 5)) r = 5; return r; }', expect: { kind: 'disguised', what: 'for-of' }, why: 'החלטה 45: לולאה שרצה או לא רצה לפי x ורק דורסת ערך' },
  { code: 'x => 6 - String(x).localeCompare("6")', expect: { kind: 'disguised', what: 'localeCompare' }, why: 'החלטה 45: localeCompare היא השוואה שמחזירה מספר' },
  { code: 'x => ({ true: 7, false: 5 })[!(x - 5)]', expect: { kind: 'disguised' }, why: 'החלטה 45: בוליאני כמפתח בטבלה' },
  { code: 'x => [7, 5][[5, 7].indexOf(x)]', expect: { kind: 'disguised', what: 'indexOf' }, why: 'החלטה 45: מיקום שמשמש כאינדקס' },
  { code: 'x => ~~(35 / x)', expect: ok('constant-product', 'deep'), why: 'החלטה 48: ~~ הוא עיגול, כמו Math.floor' },
  { code: 'x => (12 - x) | 0', expect: ok('constant-sum', 'direct'), why: 'החלטה 48: | 0 הוא עיגול' },
  { code: 'x => 0b1100 - x', expect: ok('constant-sum', 'direct'), why: 'החלטה 46: הכלי במסלול של x הוא החיסור' },
  { code: 'x => parseInt("1100", 2) - x', expect: ok('constant-sum', 'direct'), why: 'החלטות 46, 47: parseInt של קבוע הוא קבוע' },
  { code: 'class Calc { static run(x) { return 12 - x; } }\nconst swap = x => Calc.run(x);', expect: ok('constant-sum', 'direct'), why: 'החלטה 49: מחלקה נבדקת לפי מה שבתוכה' },
  { code: 'const FIVE = 5, SEVEN = 7;\nx => FIVE + SEVEN - x', expect: ok('constant-sum', 'generalizing'), why: 'החלטות 47, 48: אחרי נרמול הקבועים — 5 + 7 - x' },
  { code: 'const [a, b] = [5, 7];\nx => a + b - x', expect: ok('constant-sum', 'generalizing'), why: 'החלטה 47: פירוק מערך קבוע' },
  { code: 'x => ("5" + "7").split(x).join("")', expect: ok('complement', 'creative', true), why: 'החלטה 46: split לפי x על אוסף קבוע — השלמה' },
  { code: 'x => "" + (12 - x)', expect: ok('constant-sum', 'direct', true), why: 'החלטה 48: שרשור מחרוזת אינו פעולה' },
  { code: 'x => (12 - x) + "e0"', expect: { kind: 'broken' }, why: 'החלטה 53: "7e0" אינה מחרוזת מספרית' },
  { code: 'const helper = n => n;\n12 - x', expect: ok('constant-sum', 'direct'), why: 'החלטה 42: הצורה האחרונה ברמה העליונה מנצחת' },
  { code: 'x => (setTimeout("for(;;);"), 12 - x)', expect: { kind: 'unsafe' }, why: 'החלטה 43: setTimeout חסום' },
  { code: 'x => [...Array(12)].slice(x).length // no reduce here', expect: ok('breakthrough', 'creative'), why: 'החלטה 50: הערות אינן מילות מפתח' },
  { code: 'x => Math.ceil(35 / x)', expect: ok('constant-product', 'deep'), why: 'החלטה 48: ceil מוחרג כמו floor' },

  // ── 7. בטיחות לפי התנהגות (החלטה 43) ──
  { code: 'x => (() => 0)["proto" + "type"]', expect: { kind: 'unsafe' }, why: 'החלטה 43: prototype דרך שרשור' },
  { code: 'x => (Array.prototype.at = () => 0, 12 - x)', expect: { kind: 'unsafe' }, why: 'החלטה 43: שינוי prototype' },
  { code: 'x => (() => 0)["rotcurtsnoc".split("").reverse().join("")]', expect: { kind: 'unsafe' }, why: 'החלטה 43: מפתח שנבנה מטקסט' },
  { code: 'x => new Proxy({}, {}) && 12 - x', expect: { kind: 'unsafe' }, why: 'החלטה 43: Proxy חסום' },
  { code: 'x => (queueMicrotask(() => 0), 12 - x)', expect: { kind: 'unsafe' }, why: 'החלטה 43: queueMicrotask חסום' },
  { code: 'x => !!1 * (12 - x)', expect: ok('constant-sum', 'direct'), why: 'החלטה 45: !! על ליטרל הוא קבוע' },
  { code: 'x => 12 - x + 0', expect: ok('constant-sum', 'direct'), why: 'החלטה 47: + 0 היא פעולת זהות' },
  { code: 'x => (5 % 3, 12 - x)', expect: ok('constant-sum', 'direct'), why: 'החלטה 46: % על קבוע אינו במסלול של x' },
];

/** מקרה עם פתרונות קודמים: analyze(code, previous, ...) אחרי שכל previous התקבלו לפי הסדר. */
export interface BreakerSequenceCase extends SolutionCase {
  readonly previous: readonly string[];
}

export const BREAKER_SEQUENCES: readonly BreakerSequenceCase[] = [
  // מנוע: accepted (constant-sum), כי find מסווג לא נכון.
  // עודכן (היה similar ל-filter): find הוא תנאי מוסווה — החלטה 45.
  {
    previous: ['x => [5, 7].filter(n => n - x)[0]'],
    code: 'x => [5, 7].find(n => n - x)',
    expect: { kind: 'disguised', what: 'find' },
    why: 'החלטה 45: find בוחר לפי תשובה של כן/לא, ולא משנה מה התקבל קודם',
  },
  // מנוע: similar ל-12 - x.
  // עודכן (היה complement, generalizing): החלטה 45.
  {
    previous: ['12 - x'],
    code: 'x => [5, 7].find(n => n - x)',
    expect: { kind: 'disguised', what: 'find' },
    why: 'החלטה 45: find הוא תנאי מוסווה',
  },
  // מנוע: accepted (constant-sum, direct) ועם equivalentTo 0.
  {
    previous: ['x => Math.abs(x - 12)'],
    code: 'x => { const { abs } = Math; return abs(x - 12); }',
    expect: { kind: 'similar', family: 'math-functions', level: 'creative' },
    why: 'החלטה 7: אותו Math.abs אחרי שינוי שם',
  },
  // מנוע: similar (digit-sum), בגלל שם הפרמטר.
  {
    previous: ['x => (30 - x) % 10 + Math.floor((30 - x) / 10)'],
    code: 'digit => [...Array(12)].slice(digit).length',
    expect: ok('breakthrough', 'creative'),
    why: 'החלטה 9: פורץ דרך אף פעם אינו "דומה מדי"; שם המשתנה לא קובע משפחה',
  },
  // שאלה פתוחה לשעבר (רוויה). equivalentTo נבדק בנפרד ב-cases.breaker.test.ts.
  {
    previous: ['x => 6 - Math.sign(x - 6)'],
    code: 'x => [5, 7].filter(n => n - x)[0]',
    expect: ok('complement', 'generalizing'),
    why: 'החלטה 52: פלט רווי (5 כמעט תמיד) אינו שקילות נסתרת',
  },
  // "דומה מדי" רק לפי המשפחה הראשית: Math.abs על x עם מיפוי אחריו
  {
    previous: ['x => 12 - x'],
    code: 'x => 12 - Math.abs(x)',
    expect: ok('math-functions', 'creative'),
    why: 'החלטה 51: החיסור הוא דבק; המשפחה הראשית היא פונקציות מתמטיות',
  },
];

/**
 * אסור להריץ עם syncExecutor. אלה מתעדים בעיות שמופיעות רק ב-Worker.
 * אחרי החלטות 43–44: Worker חדש לכל ניתוח, ו-prototype / setTimeout חסומים סטטית,
 * כך ששני ה-previous האחרונים נחסמים כ-unsafe ממילא ולא יכולים לזהם.
 */
export const BREAKER_WORKER_ONLY: readonly BreakerSequenceCase[] = [
  // Worker: broken (timeout) — נכון. syncExecutor: נתקע לנצח, כי ביטוי רגולרי לא עובר דרך tick().
  {
    previous: [],
    code: 'x => (/^(a+)+$/.test("a".repeat(32) + "b"), 12 - x)',
    expect: { kind: 'broken' },
    why: 'החלטה 30: backtracking קטסטרופלי — רק מגבלת הזמן של ה-Worker עוצרת אותו',
  },
  // לפני: broken, כי הפתרון הקודם החליף את Array.prototype.at ב-Worker המשותף.
  {
    previous: ['x => (Array.prototype.at = () => 0, 12 - x)'],
    code: 'x => "1234765".at(x - 1)',
    expect: ok('array-index', 'deep', true),
    why: 'החלטות 31, 44: פתרון תקין נשפט לפי עצמו, לא לפי זיהום שהשאיר פתרון קודם',
  },
  // לפני: broken (timeout). 21 טיימרים מהפתרון הקודם תקעו את ה-Worker המשותף.
  {
    previous: ['x => (setTimeout(() => /^(a+)+$/.test("a".repeat(32) + "b")), 12 - x)'],
    code: 'x => x ^ 2',
    expect: ok('xor-bits', 'deep'),
    why: 'החלטות 30, 44: עבודה אסינכרונית שנשארה מפתרון קודם לא מפילה את הבא',
  },
];

export interface BreakerQuestion {
  readonly code: string;
  readonly previous?: readonly string[];
  readonly engineSays: string;
  readonly question: string;
}

/** שאלות שההחלטות לא מכריעות. כל השאלות הקודמות הוכרעו (החלטות 42–53) ועברו ל-BREAKER_CASES, סעיף 6. */
export const BREAKER_QUESTIONS: readonly BreakerQuestion[] = [];
