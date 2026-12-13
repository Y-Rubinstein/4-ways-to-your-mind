// "להסביר במילים": התאמה בין הסבר בעברית למשפחות מועמדות, לפי מילון מילות מפתח (החלטה 47).
// בלי AI (החלטה 9). המועמד מוצג כ"לזה התכוונת?", ורק אישור של המשתמש ממלא משבצת.
import { FAMILIES, type FamilyId } from '../engine/families';

/** עד כמה משבצות אפשר למלא במילים בכל האתגר. */
export const MAX_WORD_SLOTS = 2;
/** מינימום מילים בהסבר כדי לחפש מועמדים. */
export const MIN_WORDS = 3;
export const MAX_CANDIDATES = 2;

type WordFamily = Exclude<FamilyId, 'breakthrough'>;

/** המילון. ביטוי של כמה מילים נבדק כרצף. הצורות נכתבות בלי תחיליות ו"ה". */
export const WORD_DICTIONARY: Readonly<Record<WordFamily, readonly string[]>> = {
  'constant-sum': [
    'חיבור', 'לחבר', 'מחבר', 'מחברים', 'חבר', 'סכום', 'עוד', 'פלוס', 'חיסור', 'פחות', 'מינוס',
    'להחסיר', 'מחסיר', 'מחסירים', 'חסר', 'מוריד', 'מורידים', '12', 'שתים עשרה',
  ],
  'constant-product': [
    'כפל', 'כפול', 'להכפיל', 'מכפיל', 'מכפלה', 'חלוקה', 'לחלק', 'מחלק', 'מחלקים', 'חלקי', '35',
  ],
  modulo: ['שארית', 'מודולו', 'מודולוס', 'מעגל', 'מחזורי', 'מחזוריות'],
  'digit-sum': ['ספרות', 'ספרה', 'סכום ספרות'],
  'math-functions': [
    'ערך מוחלט', 'מוחלט', 'קוסינוס', 'סינוס', 'טנגנס', 'שורש', 'חזקה', 'בחזקת', 'מרחק', 'cos', 'sin', 'abs', 'sqrt',
  ],
  'xor-bits': ['xor', 'ביטים', 'ביט', 'ביטי', 'אקסור', 'מסכה', 'מסכת'],
  'binary-digit-flip': ['בינארי', 'בינארית', 'בסיס 2', 'בסיס שתיים', 'להפוך ספרה', 'הופך ספרה', 'אפסים ואחדים'],
  mapping: ['מילון', 'אובייקט', 'מפה', 'מיפוי', 'למפות', 'טבלה', 'זוגות', 'מפתח', 'מפתחות', 'map'],
  'array-index': ['מערך', 'רשימה', 'אינדקס', 'מיקום', 'תא', 'array'],
  complement: ['להוריד', 'למחוק', 'מוחק', 'מחיקה', 'להסיר', 'מסיר', 'להשמיט', 'השמטה', 'השלמה', 'סט', 'מה שנשאר', 'נשאר', 'set'],
};

const FINALS: Readonly<Record<string, string>> = { ך: 'כ', ם: 'מ', ן: 'נ', ף: 'פ', ץ: 'צ' };
const PREFIXES = new Set(['ו', 'ה', 'ב', 'ל', 'מ', 'כ', 'ש']);

/** אותיות סופיות לרגילות, אותיות קטנות, בלי ניקוד ופיסוק. */
export function normalizeWord(word: string): string {
  return word
    .toLowerCase()
    .replace(/[\u0591-\u05C7]/g, '')
    .replace(/[ךםןףץ]/g, (c) => FINALS[c])
    .replace(/[^\p{L}\p{N}]/gu, '');
}

export function tokenize(text: string): string[] {
  return text
    .split(/[\s,.;:!?()"'״׳\-–—־/]+/)
    .map(normalizeWord)
    .filter((w) => w !== '');
}

/** הצורות האפשריות של מילה: כמו שהיא, ובלי עד שתי תחיליות (ו' החיבור, ה' הידיעה, ב/ל/מ...). */
export function variants(word: string): string[] {
  const out = [word];
  let rest = word;
  for (let i = 0; i < 2 && rest.length > 2 && PREFIXES.has(rest[0]); i++) {
    rest = rest.slice(1);
    out.push(rest);
  }
  return out;
}

const DICT: readonly { family: WordFamily; phrases: readonly string[][] }[] = (
  Object.entries(WORD_DICTIONARY) as [WordFamily, readonly string[]][]
).map(([family, words]) => ({ family, phrases: words.map(tokenize) }));

function matchesAt(tokens: readonly string[][], at: number, phrase: readonly string[]): boolean {
  return phrase.every((part, i) => tokens[at + i]?.includes(part) ?? false);
}

/** כמה מופעים של מילות המשפחה יש בטקסט. */
function score(tokens: readonly string[][], phrases: readonly string[][]): number {
  let total = 0;
  for (let at = 0; at < tokens.length; at++) {
    if (phrases.some((p) => matchesAt(tokens, at, p))) total++;
  }
  return total;
}

/**
 * עד 2 משפחות מועמדות, מהחזקה לחלשה (בשוויון — לפי סדר families.ts).
 * פחות מ-3 מילים, או אף מילה מזוהה — אין מועמדים.
 */
export function matchWords(text: string): FamilyId[] {
  const words = tokenize(text);
  if (words.length < MIN_WORDS) return [];
  const tokens = words.map(variants);
  const order = (f: FamilyId) => FAMILIES.findIndex((x) => x.id === f);
  return DICT.map(({ family, phrases }) => ({ family, score: score(tokens, phrases) }))
    .filter((c) => c.score > 0)
    .sort((a, b) => b.score - a.score || order(a.family) - order(b.family))
    .slice(0, MAX_CANDIDATES)
    .map((c) => c.family);
}


// ---------- מספרים בטקסט (החלטה 49) ----------

const NUMBER_WORDS: Readonly<Record<string, number>> = Object.fromEntries(
  (
    [
      [0, ['אפס']],
      [1, ['אחת', 'אחד']],
      [2, ['שתיים', 'שתים', 'שניים', 'שנים', 'שתי', 'שני']],
      [3, ['שלוש', 'שלושה', 'שלש', 'שלשה']],
      [4, ['ארבע', 'ארבעה']],
      [5, ['חמש', 'חמישה', 'חמשה']],
      [6, ['שש', 'שישה', 'ששה']],
      [7, ['שבע', 'שבעה']],
      [8, ['שמונה']],
      [9, ['תשע', 'תשעה']],
      [10, ['עשר', 'עשרה']],
      [20, ['עשרים']],
      [30, ['שלושים', 'שלשים']],
      [40, ['ארבעים']],
      [50, ['חמישים']],
      [60, ['שישים', 'ששים']],
      [70, ['שבעים']],
      [80, ['שמונים']],
      [90, ['תשעים']],
      [100, ['מאה']],
    ] as const
  ).flatMap(([n, words]) => words.map((w) => [normalizeWord(w), n] as const)),
);

function numberOf(token: string): number | null {
  const digits = /\d+/.exec(token);
  if (digits) return Number(digits[0]);
  for (const v of variants(token)) {
    const n = NUMBER_WORDS[v];
    if (n !== undefined) return n;
  }
  return null;
}

const isUnit = (n: number | null): n is number => n !== null && n >= 1 && n <= 9;
const isTens = (n: number | null): n is number => n !== null && n >= 20 && n <= 90 && n % 10 === 0;
const TEEN_SUFFIX = new Set(['עשר', 'עשרה'].map(normalizeWord));

/**
 * כל המספרים בטקסט, לפי הסדר: ספרות ("12", "ל-7"), ומספרים בעברית מאפס עד מאה
 * ("שתיים־עשרה", "שלושים וחמש"), עם או בלי ו' החיבור ותחיליות.
 */
export function extractNumbers(text: string): number[] {
  const tokens = tokenize(text);
  const out: number[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const n = numberOf(tokens[i]);
    if (n === null) continue;
    const next = tokens[i + 1];
    if (isUnit(n) && next !== undefined && !/\d/.test(tokens[i]) && TEEN_SUFFIX.has(next)) {
      out.push(n + 10);
      i++;
      continue;
    }
    if (isTens(n) && next !== undefined && next.startsWith('ו') && !/\d/.test(next)) {
      const unit = NUMBER_WORDS[next.slice(1)];
      if (isUnit(unit ?? null)) {
        out.push(n + unit);
        i++;
        continue;
      }
    }
    out.push(n);
  }
  return out;
}
