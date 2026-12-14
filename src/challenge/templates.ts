// תבניות "להסביר במילים" (החלטה 49): שלד קוד עם חורים לכל משפחה, ופרמטרים שמחולצים מהטקסט.
// העיקרון: אנחנו מתרגמים תחביר, לא פותרים במקום המשתמש. המספרים מגיעים ממנו — מהטקסט או מהשלד.
import type { FamilyId } from '../engine/families';
import { MIN_WORDS, extractNumbers, matchWords, tokenize } from './words';

export type SkeletonPart = string | { readonly param: string };

export interface Template {
  readonly family: FamilyId;
  readonly skeleton: string;
  readonly params: readonly string[];
  /** numbers — המספרים בטקסט לפי הסדר; pairs — זוגות "5 הופך ל-7". */
  readonly extract: 'numbers' | 'pairs';
}

export type ParamValues = Readonly<Record<string, number>>;

const TEMPLATE_LIST: readonly Template[] = [
  { family: 'constant-sum', skeleton: 'x => {k} - x', params: ['k'], extract: 'numbers' },
  { family: 'constant-product', skeleton: 'x => {k} / x', params: ['k'], extract: 'numbers' },
  { family: 'modulo', skeleton: 'x => (x + {a}) % {m} + {b}', params: ['a', 'm', 'b'], extract: 'numbers' },
  {
    family: 'digit-sum',
    skeleton: 'x => [...String({k} - x)].reduce((s, d) => s + +d, 0)',
    params: ['k'],
    extract: 'numbers',
  },
  { family: 'xor-bits', skeleton: 'x => x ^ {k}', params: ['k'], extract: 'numbers' },
  { family: 'mapping', skeleton: 'x => ({5: {a}, 7: {b}})[x]', params: ['a', 'b'], extract: 'pairs' },
  { family: 'array-index', skeleton: 'x => [0, 1, 2, 3, 4, {a}, 6, {b}][x]', params: ['a', 'b'], extract: 'pairs' },
  { family: 'complement', skeleton: 'x => +"{s}".replace(x, "")', params: ['s'], extract: 'numbers' },
];

/** התבנית של המשפחה, או null (הפיכה בינארית ופונקציות מתמטיות — קשה לבנות מפרמטרים). */
export function templateFor(family: FamilyId): Template | null {
  return TEMPLATE_LIST.find((t) => t.family === family) ?? null;
}

/** השלד כחלקים: טקסט וחורים, לתצוגה עם שדות קלט. */
export function skeletonParts(template: Template): SkeletonPart[] {
  return template.skeleton
    .split(/(\{\w+\})/)
    .filter((p) => p !== '')
    .map((p) => (/^\{\w+\}$/.test(p) ? { param: p.slice(1, -1) } : p));
}

/**
 * הפרמטרים שאפשר לחלץ מהטקסט.
 * numbers: אם יש בדיוק כמה מספרים שהתבנית צריכה (בלי 5 ו-7, שהם הקלט עצמו, או עם כולם) — לפי הסדר. אחרת, כלום.
 * pairs: "5 ל-7", "במקום 7 יש 5" — מספר 5 או 7 והמספר שאחריו. גם זוג אחד נחשב (חלקי).
 */
export function extractParams(template: Template, text: string): ParamValues {
  const numbers = extractNumbers(text);
  if (template.extract === 'pairs') {
    const map: Record<number, number> = {};
    for (let i = 0; i + 1 < numbers.length; i++) {
      const from = numbers[i];
      if ((from === 5 || from === 7) && !(from in map)) {
        map[from] = numbers[i + 1];
        i++;
      }
    }
    const out: Record<string, number> = {};
    if (5 in map) out.a = map[5];
    if (7 in map) out.b = map[7];
    return out;
  }
  const others = numbers.filter((n) => n !== 5 && n !== 7);
  const n = template.params.length;
  const pick = others.length === n ? others : numbers.length === n ? numbers : null;
  if (!pick) return {};
  return Object.fromEntries(template.params.map((p, i) => [p, pick[i]]));
}

export function isComplete(template: Template, values: ParamValues): boolean {
  return template.params.every((p) => Number.isFinite(values[p]));
}

/** בונה קוד מהשלד. פרמטר חסר — null. */
export function buildCode(template: Template, values: ParamValues): string | null {
  if (!isComplete(template, values)) return null;
  return template.skeleton.replace(/\{(\w+)\}/g, (_, p: string) => String(values[p]));
}

/** אפשרות אחת ב"לזה התכוונת?": המשפחה, התבנית שלה והמספרים שחולצו מהטקסט. */
export interface WordsOption {
  readonly family: FamilyId;
  readonly template: Template;
  readonly extracted: ParamValues;
}

/**
 * מה עושים עם הסבר במילים (החלטות 47–49):
 * too-short — פחות מ-MIN_WORDS מילים; no-match — אין משפחה מתאימה, ההסבר נשמר;
 * no-template — יש כיוון, אבל אין לו תבנית, ההסבר נשמר; confirm — מציגים "לזה התכוונת?".
 */
export type WordsPlan =
  | { readonly kind: 'too-short' }
  | { readonly kind: 'no-match' }
  | { readonly kind: 'no-template' }
  | { readonly kind: 'confirm'; readonly options: readonly WordsOption[] };

export function planWords(text: string): WordsPlan {
  if (tokenize(text).length < MIN_WORDS) return { kind: 'too-short' };
  const candidates = matchWords(text);
  if (candidates.length === 0) return { kind: 'no-match' };
  const options = candidates.flatMap((family): WordsOption[] => {
    const template = templateFor(family);
    return template ? [{ family, template, extracted: extractParams(template, text) }] : [];
  });
  return options.length === 0 ? { kind: 'no-template' } : { kind: 'confirm', options };
}
