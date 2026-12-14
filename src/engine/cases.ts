// ספריית הפתרונות הידועים (PLAN שלב 1). נכתבה מתוך DECISIONS לפני המנוע.
// כל מקרה נבדק בנפרד, בלי פתרונות קודמים (previous = []).
import type { FamilyId, LevelId } from './families';

export type ExpectedKind =
  | 'syntax' | 'unsafe' | 'banned' | 'disguised' | 'broken' | 'similar' | 'accepted';

export interface SolutionCase {
  readonly code: string;
  readonly expect: {
    readonly kind: ExpectedKind;
    readonly family?: FamilyId;
    readonly level?: LevelId;
    /** החזיר מחרוזת במקום מספר (החלטה 5) */
    readonly stringNote?: boolean;
    /** מה נתפס, ב-banned וב-disguised */
    readonly what?: string;
  };
  readonly why: string;
}

const ok = (family: FamilyId, level: LevelId, stringNote = false) =>
  ({ kind: 'accepted', family, level, stringNote }) as const;

export const CASES: readonly SolutionCase[] = [
  // ── טבלת החלטה 11: כל תא מלא ──
  { code: '12 - x', expect: ok('constant-sum', 'direct'), why: 'החלטה 11: סכום קבוע, ישירה' },
  { code: '6 + (6 - x)', expect: ok('constant-sum', 'deep'), why: 'החלטה 11: שתי פעולות — עמוקה' },
  { code: '5 + 7 - x', expect: ok('constant-sum', 'generalizing'), why: 'החלטה 11: 5 ו-7 עצמם' },
  { code: '35 / x', expect: ok('constant-product', 'deep'), why: 'החלטה 11: מכפלה קבועה, עמוקה' },
  { code: '35 * x ** -1', expect: ok('constant-product', 'creative'), why: 'החלטה 11: חזקה שלילית — יצירתית' },
  { code: '5 * 7 / x', expect: ok('constant-product', 'generalizing'), why: 'החלטה 11: 5 ו-7 עצמם' },
  { code: '(x + 2) % 4 + 4', expect: ok('modulo', 'deep'), why: 'החלטה 11: מודולו, עמוקה' },
  {
    code: '[...String(30 - x)].reduce((sum, d) => sum + Number(d), 0)',
    expect: ok('digit-sum', 'creative'),
    why: 'החלטה 11: ספרות של 30 - x',
  },
  { code: 'Math.abs(x - 12)', expect: ok('math-functions', 'creative'), why: 'החלטה 11: Math.abs' },
  {
    code: '6 + Math.cos(Math.PI * (x - 5) / 2)',
    expect: ok('math-functions', 'creative'),
    why: 'החלטה 11: cos',
  },
  { code: 'x ^ 2', expect: ok('xor-bits', 'deep'), why: 'החלטה 11: XOR אחד — עמוקה' },
  { code: '(~x & 7) | 5', expect: ok('xor-bits', 'creative'), why: 'החלטה 11: מסכות — יצירתית (5 ו-7 כמסכות נפרדות, לא מכלילה)' },
  { code: 'x ^ 5 ^ 7', expect: ok('xor-bits', 'generalizing'), why: 'החלטה 11: 5 ^ 7 עצמם' },
  {
    code: 'parseInt("1" + (1 - x.toString(2)[1]) + "1", 2)',
    expect: ok('binary-digit-flip', 'creative'),
    why: 'החלטה 11: 101 ⇄ 111 — הופכים את הספרה האמצעית',
  },
  { code: '{5: 7, 7: 5}[x]', expect: ok('mapping', 'direct'), why: 'החלטה 11: מיפוי, כתוב בדיוק כמו בטבלה' },
  {
    code: '"1234765"[x - 1]',
    expect: ok('array-index', 'deep', true),
    why: 'החלטה 11: מחרוזת כמערך; מחזיר "7" — הערה (החלטה 5)',
  },
  {
    code: '"57".replace(x, "")',
    expect: ok('complement', 'creative', true),
    why: 'החלטות 10, 11: המחרוזת משמשת כאוסף',
  },
  {
    code: 'x => { const s = new Set([5, 7]); s.delete(x); return [...s][0]; }',
    expect: ok('complement', 'generalizing'),
    why: 'החלטה 11: Set + delete',
  },
  {
    code: 'x => [...Array(12)].slice(x).length',
    expect: ok('breakthrough', 'creative'),
    why: 'החלטות 9, 11: ספירה בלי שום אופרטור — לא מתאים לאף משפחה',
  },

  // ── דוגמאות מהחלטה 10 ──
  { code: '[0,1,2,3,4,7,6,5][x]', expect: ok('array-index', 'deep'), why: 'החלטה 10: רצף שבו 5 ו-7 החליפו מקום' },
  { code: '[,,,,,7,,5][x]', expect: ok('array-index', 'deep'), why: 'החלטה 10: מערך דליל' },
  {
    code: '(x==5)*7 + (x==7)*5',
    expect: { kind: 'disguised', what: 'boolean-arithmetic' },
    why: 'החלטה 10: חשבון בוליאני נפסל כתנאי מוסווה',
  },
  {
    code: 'x => (x === 5) * 2 + 5',
    expect: { kind: 'disguised', what: 'boolean-arithmetic' },
    why: 'החלטה 10: השוואה שמשמשת כמספר',
  },
  { code: 'x => 6 - (x - 6)', expect: ok('constant-sum', 'deep'), why: 'החלטה 10: שיקוף סביב הממוצע — רמה בתוך סכום קבוע' },
  {
    code: 'class Five { other() { return 7; } }\nclass Seven { other() { return 5; } }\nconst swap = x => new ({ 5: Five, 7: Seven })[x]().other();',
    expect: ok('mapping', 'direct'),
    why: 'החלטה 10: פולימורפיזם נחשב מיפוי',
  },

  // ── if / switch / השוואות (החלטה 2) ──
  {
    code: 'x => { if (x === 5) return 7; return 5; }',
    expect: { kind: 'banned', what: 'if' },
    why: 'החלטה 2: if',
  },
  {
    code: 'function swap(x) { switch (x) { case 5: return 7; default: return 5; } }',
    expect: { kind: 'banned', what: 'switch' },
    why: 'החלטה 2: switch',
  },
  {
    code: 'x => x === 5 ? 7 : 5',
    expect: { kind: 'banned', what: '===' },
    why: 'החלטה 2: השוואה נתפסת לפני הטרנרי',
  },
  { code: 'x => [5, 7].find(n => n !== x)', expect: { kind: 'banned', what: '!==' }, why: 'החלטה 2: !==' },
  { code: 'x => x < 6 ? 7 : 5', expect: { kind: 'banned', what: '<' }, why: 'החלטה 2: <' },
  { code: 'x => x >= 6 ? 5 : 7', expect: { kind: 'banned', what: '>=' }, why: 'החלטה 2: >=' },
  { code: 'x => [7, 5].filter(n => n != x)[0]', expect: { kind: 'banned', what: '!=' }, why: 'החלטה 2: !=' },
  // עודכן בהחלטה 57 (היה creative): 1 << 1 הוא קבוע שמחושב מראש, ולכן זה x ^ 2 — פעולה ביטית אחת על x
  { code: 'x => x ^ (1 << 1)', expect: ok('xor-bits', 'deep'), why: 'החלטות 2, 57: << אינו השוואה; 1 << 1 הוא קבוע' },
  { code: 'x => x ^ (4 >> 1)', expect: ok('xor-bits', 'deep'), why: 'החלטות 2, 57: >> אינו השוואה; 4 >> 1 הוא קבוע' },

  // ── תנאי מוסווה (החלטות 2, 3) ──
  { code: 'x => x - 5 ? 5 : 7', expect: { kind: 'disguised', what: '?:' }, why: 'החלטה 2: טרנרי' },
  { code: 'x => ({ 7: 5 })[x] || 7', expect: { kind: 'disguised', what: '||' }, why: 'החלטה 2: || שמחזיר ערך' },
  { code: 'x => (x - 5 && 5) + (x - 7 && 7) - x', expect: { kind: 'disguised', what: '&&' }, why: 'החלטה 2: && שמחזיר ערך' },
  { code: 'x => ({ 7: 5 })[x] ?? 7', expect: { kind: 'disguised', what: '??' }, why: 'החלטה 2: ?? הוא || בתחפושת' },
  {
    code: 'x => { let r = 7; while (x - 5) { r = 5; x = 5; } return r; }',
    expect: { kind: 'disguised', what: 'while' },
    why: 'החלטה 2: לולאה עם תנאי',
  },
  {
    code: 'x => { let r = 7; do { r = 5; } while (x - 7); return r; }',
    expect: { kind: 'disguised', what: 'do-while' },
    why: 'החלטה 2: do-while עם תנאי',
  },
  {
    code: 'x => { for (; x - 5; x = 5) return 5; return 7; }',
    expect: { kind: 'disguised', what: 'for' },
    why: 'החלטה 2: for עם תנאי',
  },
  { code: 'x => Object.is(x, 5) * 2 + 5', expect: { kind: 'disguised', what: 'Object.is' }, why: 'החלטה 25: Object.is הוא === בתחפושת' },
  {
    code: 'x => { let r = 0; r ||= 12 - x; return r; }',
    expect: { kind: 'disguised', what: '||=' },
    why: 'החלטה 29: השמה לוגית היא תנאי',
  },
  {
    code: 'x => { while (true) { return 12 - x; } }',
    expect: ok('constant-sum', 'direct'),
    why: 'החלטה 2: while(true) אינו תנאי',
  },
  { code: 'x => { for (;;) return x ^ 2; }', expect: ok('xor-bits', 'deep'), why: 'החלטה 2: for בלי תנאי מותר' },

  // ── חסימות בטיחות (החלטה 25) ──
  { code: 'x => eval("12 - x")', expect: { kind: 'unsafe' }, why: 'החלטה 25: eval' },
  { code: 'x => new Function("return 7")()', expect: { kind: 'unsafe' }, why: 'החלטה 25: Function' },
  { code: 'x => fetch("https://example.com") && 12 - x', expect: { kind: 'unsafe' }, why: 'החלטה 25: רשת; נתפס לפני התנאי המוסווה' },
  { code: 'x => (globalThis, 12 - x)', expect: { kind: 'unsafe' }, why: 'החלטה 25: globalThis' },
  { code: 'x => self.postMessage(x)', expect: { kind: 'unsafe' }, why: 'החלטה 25: self / postMessage' },
  { code: 'x => (() => 0).constructor("return 7")()', expect: { kind: 'unsafe' }, why: 'החלטה 25: .constructor' },
  { code: 'x => x["constructor"]', expect: { kind: 'unsafe' }, why: 'החלטה 25: גישה מחושבת ל-constructor' },
  { code: 'x => ({}).__proto__', expect: { kind: 'unsafe' }, why: 'החלטה 25: __proto__' },
  { code: 'x => import("data:text/javascript,")', expect: { kind: 'unsafe' }, why: 'החלטה 25: import דינמי' },
  { code: 'x => { if (x) eval(""); }', expect: { kind: 'unsafe' }, why: 'סדר: בטיחות לפני if' },

  // ── תחביר ──
  { code: 'x => 12 -', expect: { kind: 'syntax' }, why: 'שגיאת תחביר' },
  { code: '', expect: { kind: 'syntax' }, why: 'קוד ריק' },
  { code: 'function swap(x) { return 12 - x', expect: { kind: 'syntax' }, why: 'סוגר חסר' },

  // ── פתרונות שבורים ──
  { code: 'x => x', expect: { kind: 'broken' }, why: 'מחזיר את הקלט' },
  { code: 'x => 12 + x', expect: { kind: 'broken' }, why: 'חשבון שגוי' },
  { code: 'x => { throw new Error("oops"); }', expect: { kind: 'broken' }, why: 'זורק שגיאה' },
  { code: 'let y = 5;', expect: { kind: 'broken' }, why: 'אין פונקציה או ביטוי להריץ' },
  { code: 'x => "seven"', expect: { kind: 'broken' }, why: 'מחרוזת שאינה מספר' },
  { code: 'x => { for (;;) {} }', expect: { kind: 'broken' }, why: 'לולאה אינסופית — נעצרת בתקרת האיטרציות' },
  { code: 'const swap = x => swap(x);', expect: { kind: 'broken' }, why: 'רקורסיה אינסופית — נעצרת בתקרת העומק' },

  // ── מחרוזת במקום מספר (החלטה 5) ──
  { code: 'x => String(12 - x)', expect: ok('constant-sum', 'direct', true), why: 'החלטה 5: "7" מתקבל עם הערה' },
  { code: 'x => `${12 - x}`', expect: ok('constant-sum', 'direct', true), why: 'החלטה 5: template מחזיר מחרוזת' },

  // ── צורות הכתיבה (החלטה 24) ──
  { code: 'const swap = (x) => 12 - x;', expect: ok('constant-sum', 'direct'), why: 'החלטה 24: const' },
  { code: 'let swap = x => 12 - x', expect: ok('constant-sum', 'direct'), why: 'החלטה 24: let' },
  { code: 'var swap = function (x) { return 12 - x; };', expect: ok('constant-sum', 'direct'), why: 'החלטה 24: var + function' },
  { code: 'function swap(x) { return 12 - x; }', expect: ok('constant-sum', 'direct'), why: 'החלטה 24: הצהרת פונקציה' },
  { code: '(x) => { return 12 - x; }', expect: ok('constant-sum', 'direct'), why: 'החלטה 24: חץ עם גוף' },
  { code: 'function swap(n) { return 12 - n; }', expect: ok('constant-sum', 'direct'), why: 'החלטה 24: שם פרמטר אחר' },
  {
    code: 'function swap(x) { return 12 - x; }\nfunction other(x) { return x; }',
    expect: ok('constant-sum', 'direct'),
    why: 'החלטה 24: פונקציה בשם swap גוברת על האחרונה',
  },
  {
    code: 'function twelve() { return 12; }\nconst flip = n => twelve() - n;',
    expect: ok('constant-sum', 'direct'),
    why: 'החלטה 24: בלי swap — האחרונה; פונקציית עזר',
  },
  { code: '12 - x;', expect: ok('constant-sum', 'direct'), why: 'החלטה 24: ביטוי עם נקודה-פסיק' },

  // ── משפחות נוספות ורמות ──
  { code: 'x => -x + 12', expect: ok('constant-sum', 'direct'), why: 'מינוס אונרי אינו פעולה נוספת' },
  { code: 'x => { let r = 12; r -= x; return r; }', expect: ok('constant-sum', 'direct'), why: 'השמה מצטברת היא פעולה אחת' },
  { code: 'x => 7 - x + 5', expect: ok('constant-sum', 'generalizing'), why: '5 ו-7 באותה שרשרת חיבור' },
  { code: 'x => 70 / x / 2', expect: ok('constant-product', 'deep'), why: 'חלוקה ב-x' },
  { code: 'x => Math.floor(35 / x)', expect: ok('constant-product', 'deep'), why: 'Math.floor אינו פונקציה מתמטית לצורך הסיווג' },
  { code: 'x => x * 3 % 8', expect: ok('modulo', 'deep'), why: '15 % 8 = 7, 21 % 8 = 5' },
  {
    code: 'x => (30 - x) % 10 + Math.floor((30 - x) / 10)',
    expect: ok('digit-sum', 'creative'),
    why: 'סכום ספרות בחשבון: % 10 יחד עם / 10',
  },
  {
    code: 'x => String(30 - x).split("").reduce((a, d) => a + +d, 0)',
    expect: ok('digit-sum', 'creative'),
    why: 'סכום ספרות עם split',
  },
  // עודכנו בהחלטות 56, 58 (היו math-functions, creative): Math.* שלא פועל על x אינו הכלי במסלול של x
  {
    code: 'x => Math.max(5, 7) + Math.min(5, 7) - x',
    expect: ok('constant-sum', 'generalizing'),
    why: 'החלטות 56, 58: הכלי על x הוא החיסור; 5 ו-7 עצמם כארגומנטים של אותה קריאה — מכלילה',
  },
  { code: 'x => Math.sqrt(144) - x', expect: ok('constant-sum', 'direct'), why: 'החלטות 56, 57: Math.sqrt(144) הוא הקבוע 12' },
  { code: 'x => 12 - Math.sqrt(x * x)', expect: ok('math-functions', 'creative'), why: 'החלטה 56: Math.sqrt שהארגומנט שלו תלוי ב-x' },
  {
    code: 'x => parseInt(x.toString(2).replace(/.(?=.$)/, d => 1 - d), 2)',
    expect: ok('binary-digit-flip', 'creative'),
    why: 'הופך את ספרת הבינארי השנייה מימין; replace לא הופך אותו להשלמה',
  },
  { code: 'x => ({ "101": 7, "111": 5 })[x.toString(2)]', expect: ok('binary-digit-flip', 'creative'), why: 'מיפוי על ייצוג בינארי — הספציפי גובר' },
  { code: 'x => x ^ 0b10', expect: ok('binary-digit-flip', 'creative'), why: 'ליטרל 0b נחשב הפיכת ספרה בינארית (הסדר מהספציפי לכללי)' },
  { code: 'x => ({ 5: () => 7, 7: () => 5 })[x]()', expect: ok('mapping', 'direct'), why: 'מיפוי לפונקציות' },
  { code: 'x => new Map([[5, 7], [7, 5]]).get(x)', expect: ok('mapping', 'direct'), why: 'Map' },
  { code: 'x => Object.fromEntries([[5, 7], [7, 5]])[x]', expect: ok('mapping', 'direct'), why: 'החלטה 56: fromEntries שניגשים אליו לפי x' },
  { code: 'x => [7, 5][(x - 5) / 2]', expect: ok('array-index', 'deep'), why: 'אינדקס מחושב' },
  { code: 'x => "57".charAt((7 - x) / 2)', expect: ok('array-index', 'deep', true), why: 'charAt' },
  { code: 'x => [5, 7].filter(n => n - x)[0]', expect: ok('complement', 'generalizing'), why: 'filter על [5, 7]' },
  { code: 'x => "57".split(x).join("")', expect: ok('complement', 'creative', true), why: 'החלטה 56: split לפי x על אוסף קבוע מסלק את x' },
  { code: 'x => [...new Set([x, 7, 5])].pop()', expect: ok('complement', 'generalizing'), why: 'החלטה 56: Set מסלק את הכפילות' },

  // ── פורץ דרך ──
  { code: 'x => "-----7-5".indexOf(x)', expect: ok('breakthrough', 'creative'), why: 'המיקום הוא התשובה' },
  { code: 'x => [0, 0, 0, 0, 0, 7, 0, 5].indexOf(x)', expect: ok('breakthrough', 'creative'), why: 'חיפוש הפוך במערך' },
  { code: 'x => "abcdefghijkl".slice(x).length', expect: ok('breakthrough', 'creative'), why: 'אורך של מה שנשאר' },
];
