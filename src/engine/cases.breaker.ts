// מקרי "פורץ" — ניסיונות להפיל את המנוע. expect נקבע לפי DECISIONS, לא לפי מה שהמנוע מחזיר היום.
// בכל מקרה, ההערה "מנוע:" מתעדת מה המנוע מחזיר כרגע (לפי מעקב אחרי הקוד, בלי הרצה).
//
// BREAKER_CASES      — אותו מבנה כמו CASES; בטוח להריץ עם analyze(code, [], syncExecutor).
// BREAKER_SEQUENCES  — כמו CASES, ועוד previous (פתרונות שהתקבלו קודם, לפי הסדר). בטוח להריץ.
// BREAKER_WORKER_ONLY — אסור להריץ עם syncExecutor: הם תוקעים את vitest או מזהמים את התהליך שלו.
// BREAKER_QUESTIONS  — ההחלטות לא מכריעות. אין expect; צריך /decision.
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
  {
    code: 'x => [5, 7].find(n => n - x)',
    expect: ok('complement', 'generalizing'),
    why: 'החלטות 10, 27: אותה טכניקה כמו [5, 7].filter(n => n - x)[0] (מקרה קיים) — סילוק מתוך [5, 7]',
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
  {
    code: 'x => Reflect.get([..."1234765"], x - 1)',
    expect: ok('array-index', 'deep', true),
    why: 'החלטה 10: גישה לפי אינדקס דרך Reflect.get',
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
];

/** מקרה עם פתרונות קודמים: analyze(code, previous, ...) אחרי שכל previous התקבלו לפי הסדר. */
export interface BreakerSequenceCase extends SolutionCase {
  readonly previous: readonly string[];
}

export const BREAKER_SEQUENCES: readonly BreakerSequenceCase[] = [
  // מנוע: accepted (constant-sum), כי find מסווג לא נכון.
  {
    previous: ['x => [5, 7].filter(n => n - x)[0]'],
    code: 'x => [5, 7].find(n => n - x)',
    expect: { kind: 'similar', family: 'complement', level: 'generalizing' },
    why: 'החלטה 7: filter ו-find על [5, 7] הם אותה טכניקה בתחפושת',
  },
  // מנוע: similar ל-12 - x.
  {
    previous: ['12 - x'],
    code: 'x => [5, 7].find(n => n - x)',
    expect: ok('complement', 'generalizing'),
    why: 'החלטה 7: ממשפחות שונות, אף שבשתיהן יש חיסור',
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
];

/**
 * אסור להריץ עם syncExecutor. אלה מתעדים בעיות שמופיעות רק ב-Worker:
 * הוא נשאר חי בין הרצות (runner.ts מחליף אותו רק אחרי timeout).
 */
export const BREAKER_WORKER_ONLY: readonly BreakerSequenceCase[] = [
  // Worker: broken (timeout) — נכון. syncExecutor: נתקע לנצח, כי ביטוי רגולרי לא עובר דרך tick().
  {
    previous: [],
    code: 'x => (/^(a+)+$/.test("a".repeat(32) + "b"), 12 - x)',
    expect: { kind: 'broken' },
    why: 'החלטה 30: backtracking קטסטרופלי — התקרות לא עוצרות אותו "גם בבדיקות"',
  },
  // מנוע: broken. הפתרון הקודם החליף את Array.prototype.at ב-Worker המשותף.
  {
    previous: ['x => (Array.prototype.at = () => 0, 12 - x)'],
    code: 'x => "1234765".at(x - 1)',
    expect: ok('array-index', 'deep', true),
    why: 'החלטה 31: פתרון תקין נשפט לפי עצמו, לא לפי זיהום שהשאיר פתרון קודם',
  },
  // מנוע: broken (timeout). 21 טיימרים מהפתרון הקודם תוקעים את ה-Worker אחרי שהוא כבר החזיר תשובה.
  {
    previous: ['x => (setTimeout(() => /^(a+)+$/.test("a".repeat(32) + "b")), 12 - x)'],
    code: 'x => x ^ 2',
    expect: ok('xor-bits', 'deep'),
    why: 'החלטות 30, 31: עבודה אסינכרונית שנשארה מפתרון קודם לא אמורה להפיל את הבא',
  },
];

export interface BreakerQuestion {
  readonly code: string;
  readonly previous?: readonly string[];
  readonly engineSays: string;
  readonly question: string;
}

/** ההחלטות לא מכריעות — צריך /decision לפני שאפשר לקבוע expect. */
export const BREAKER_QUESTIONS: readonly BreakerQuestion[] = [
  {
    code: 'x => { try { ({ 7: {} })[x].y; return 5; } catch { return 7; } }',
    engineSays: 'accepted, breakthrough',
    question: 'החלטה 2: האם try/catch שמשמש כענף הוא תנאי מוסווה?',
  },
  {
    code: 'x => [({ 5: 7 })[x]?.valueOf(), 5].find(Number)',
    engineSays: 'accepted, breakthrough',
    question: 'החלטה 2: האם ?. (קיצור-דרך) ו-find(Number) (בדיקת truthy) הם תנאי מוסווה כמו ?? ו-||?',
  },
  {
    code: 'x => { let r = 7; for (const _ of Array(x - 5)) r = 5; return r; }',
    engineSays: 'accepted, constant-sum, direct',
    question: 'החלטה 29: for-of "בלי תנאי" שרץ 0 או 2 פעמים — האם הוא לולאה עם תנאי?',
  },
  {
    code: 'x => 6 - String(x).localeCompare("6")',
    engineSays: 'accepted, constant-sum, direct',
    question: 'החלטה 2: localeCompare היא השוואה שמחזירה מספר (-1/0/1). כמו Math.sign, או תנאי מוסווה? ואם מתקבל — באמת סכום קבוע?',
  },
  {
    code: 'x => ({ true: 7, false: 5 })[!(x - 5)]',
    engineSays: 'accepted, constant-sum, direct',
    question: 'החלטות 2, 28: בוליאני כמפתח בטבלה הוא טרנרי בתחפושת, אבל אין בו חשבון. disguised?',
  },
  {
    code: 'x => [7, 5][[5, 7].indexOf(x)]',
    engineSays: 'accepted, array-index, deep',
    question: 'החלטה 10: שני מערכים מקבילים (מפתח ← ערך) הם מיפוי או מערך לפי אינדקס?',
  },
  {
    code: 'x => ~~(35 / x)',
    engineSays: 'accepted, xor-bits, creative (וגם (12 - x) | 0 → xor-bits, deep)',
    question: 'החלטה 32 מחריגה את Math.floor/trunc/round. האם ~~ ו-| 0 (קיצוץ בביטים) מוחרגים גם הם?',
  },
  {
    code: 'x => 0b1100 - x',
    engineSays: 'accepted, binary-digit-flip, creative (וגם parseInt("1100", 2) - x)',
    question: 'החלטות 7, 32: 12 שנכתב בבינארי הוא עדיין סכום קבוע? (המקרה הקיים x ^ 0b10 קבע הפיכה בינארית)',
  },
  {
    code: 'class Calc { static run(x) { return 12 - x; } }\nconst swap = x => Calc.run(x);',
    engineSays: 'accepted, mapping, direct',
    question: 'החלטה 10 ("מחלקות — נחשב מיפוי") מול החלטה 7 (טכניקה): מחלקה שעוטפת 12 - x היא מיפוי?',
  },
  {
    code: 'const FIVE = 5, SEVEN = 7;\nx => FIVE + SEVEN - x',
    engineSays: 'accepted, constant-sum, deep (אבל const [a, b] = [5, 7]; a + b - x → generalizing, וגם s = 5; s += 7 → deep)',
    question: 'החלטה 27: 5 ו-7 עצמם דרך קבועים בעלי שם, או דרך +=, הם "אותה שרשרת"?',
  },
  {
    previous: ['x => 6 - Math.sign(x - 6)'],
    code: 'x => [5, 7].filter(n => n - x)[0]',
    engineSays: 'accepted, complement, equivalentTo 0 (13 מתוך 19: שניהם מחזירים 5 לכל x > 6)',
    question: 'החלטה 26: האם פלט קבוע ("רוויה") צריך להיחשב שקילות נסתרת?',
  },
  {
    code: 'x => ("5" + "7").split(x).join("")',
    engineSays: 'accepted, digit-sum, creative',
    question: 'החלטה 32: "+" שבונה את המחרוזת לפני split הוא "צבירה"? ברוח ההחלטה זו השלמה',
  },
  {
    code: 'x => "" + (12 - x)',
    engineSays: 'accepted, constant-sum, deep (ואילו String(12 - x) → direct)',
    question: 'החלטות 24, 27: שרשור מחרוזת עם + נספר כפעולה חשבונית?',
  },
  {
    code: 'x => (12 - x) + "e0"',
    engineSays: 'broken ("7e0" לא עובר את הביטוי הרגולרי)',
    question: 'החלטה 31: מה נחשב "מחרוזת מספרית"? "7e0", "+7", "7." נדחים; " 7 " מתקבל',
  },
  {
    code: 'const helper = n => n;\n12 - x',
    engineSays: 'broken (מריץ את helper)',
    question: 'החלטה 24: כשיש פונקציית עזר וביטוי בסוף, הביטוי הוא הפתרון או "הפונקציה האחרונה"?',
  },
  {
    code: 'x => (setTimeout("for(;;);"), 12 - x)',
    engineSays: 'accepted, constant-sum, direct; ב-Worker המחרוזת רצה כקוד אחר כך, בלי שמירה',
    question: 'החלטה 25: הרשימה סגורה, אבל setTimeout/setInterval עם מחרוזת הם eval. להוסיף לחסימות?',
  },
  {
    code: 'x => [...Array(12)].slice(x).length // no reduce here',
    engineSays: 'accepted, digit-sum',
    question: 'החלטה 32: מילות מפתח בהערות ובמחרוזות נספרות?',
  },
  {
    code: 'x => Math.ceil(35 / x)',
    engineSays: 'accepted, math-functions, creative',
    question: 'החלטה 32 מחריגה floor/trunc/round אבל לא ceil. בכוונה?',
  },
];
