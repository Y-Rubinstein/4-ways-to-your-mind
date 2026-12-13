// שכבה 2 (החלטות 9, 32, 50): מילות מפתח — גיבוי כשהניתוח המבני לא זיהה דבר.
// נבדק רק הקוד עצמו: טוקנים של acorn, בלי הערות, בלי מחרוזות ובלי שמות שהמשתמש הצהיר עליהם.
import { tokenizer, type Token } from 'acorn';
import type { FamilyId } from './families';

interface Tok {
  readonly label: string;
  /** שם (למזהה או מילה שמורה), או ה-raw של מספר */
  readonly text: string;
}

function tokens(source: string, declared: ReadonlySet<string>): Tok[] {
  const out: Tok[] = [];
  try {
    for (const token of tokenizer(source, { ecmaVersion: 'latest' }) as Iterable<Token>) {
      const label = token.type.label;
      if (label === 'string' || label === 'template' || label === 'regexp') continue;
      if (label === 'name') {
        // שם שהמשתמש בחר (משתנה, פרמטר, פונקציה) אינו מילת מפתח — אלא אם הוא אחרי נקודה (מתודה)
        const previous = out[out.length - 1];
        // value ולא הטקסט הגולמי, כדי ש-Map ייקרא Map
        const name = String((token as unknown as { value: unknown }).value);
        if (declared.has(name) && previous?.label !== '.') continue;
        out.push({ label, text: name });
      } else if (label === 'num') {
        out.push({ label, text: source.slice(token.start, token.end) });
      } else {
        out.push({ label, text: token.type.keyword ?? label });
      }
    }
  } catch {
    // קוד שלא מתפרק לטוקנים — אין מילות מפתח
  }
  return out;
}

const isName = (t: Tok | undefined, ...names: string[]) => !!t && (t.label === 'name' || t.text === t.label) && names.includes(t.text);
const isPunct = (t: Tok | undefined, label: string) => !!t && t.label === label;

/** האינדקס של הסוגר שסוגר את הסוגר הפותח ב-open, או -1. */
function closing(list: readonly Tok[], open: number): number {
  let depth = 0;
  for (let i = open; i < list.length; i += 1) {
    if (list[i].label === '(') depth += 1;
    if (list[i].label === ')') {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

type Matcher = (list: readonly Tok[], i: number) => boolean;

/** method(...) אחרי נקודה */
const methodCall = (...names: string[]): Matcher => (list, i) =>
  isPunct(list[i - 1], '.') && isName(list[i], ...names) && isPunct(list[i + 1], '(');

const RULES: readonly (readonly [FamilyId, readonly Matcher[]])[] = [
  ['binary-digit-flip', [
    // toString(2)
    (l, i) => methodCall('toString')(l, i) && l[i + 2]?.label === 'num' && Number(l[i + 2].text) === 2 && isPunct(l[i + 3], ')'),
    // parseInt(..., 2)
    (l, i) => {
      if (!isName(l[i], 'parseInt') || !isPunct(l[i + 1], '(')) return false;
      const end = closing(l, i + 1);
      return end > 2 && l[end - 1].label === 'num' && Number(l[end - 1].text) === 2 && isPunct(l[end - 2], ',');
    },
    (l, i) => l[i].label === 'num' && /^0[bB]/.test(l[i].text),
  ]],
  ['digit-sum', [methodCall('reduce')]],
  ['mapping', [
    (l, i) => l[i].label === 'name' && ['Map', 'WeakMap', 'fromEntries'].includes(l[i].text),
    (l, i) => l[i].label === 'class',
  ]],
  ['complement', [
    (l, i) => l[i].label === 'name' && ['Set', 'WeakSet'].includes(l[i].text),
    (l, i) => l[i].label === 'delete',
    // split(...).join(
    (l, i) => {
      if (!methodCall('split')(l, i)) return false;
      const end = closing(l, i + 1);
      return end > 0 && isPunct(l[end + 1], '.') && isName(l[end + 2], 'join') && isPunct(l[end + 3], '(');
    },
  ]],
  ['array-index', [methodCall('at', 'charAt')]],
  ['math-functions', [(l, i) => isName(l[i], 'Math') && l[i].label === 'name' && isPunct(l[i + 1], '.')]],
];

/** כל המשפחות שמילות המפתח שלהן מופיעות, לפי הסדר של החלטה 32. */
export function keywordFamilies(source: string, declared: ReadonlySet<string> = new Set()): FamilyId[] {
  const list = tokens(source, declared);
  const found: FamilyId[] = [];
  for (const [family, matchers] of RULES) {
    if (list.some((_, i) => matchers.some((m) => m(list, i)))) found.push(family);
  }
  return found;
}

export function classifyByKeywords(source: string, declared: ReadonlySet<string> = new Set()): FamilyId | null {
  return keywordFamilies(source, declared)[0] ?? null;
}
