// הסיווג בשלוש שכבות (החלטה 9): עץ תחביר ← מילות מפתח ← פורץ דרך.
// לפני הסיווג העץ מנורמל (החלטה 57), והכלים נספרים רק במסלול של x (החלטה 56).
import { declaredNames, type Program } from './ast';
import type { FamilyId, LevelId } from './families';
import { extractFeatures, type Features } from './features';
import { analyzeFlow, type Flow } from './flow';
import { keywordFamilies } from './keywords';
import { detectLevel } from './levels';
import { normalize } from './normalize';

/** שכבה 1: כל המשפחות שהכלים שלהן נמצאו, מהספציפי לכללי (החלטה 32). */
export function structuralFamilies(f: Features): FamilyId[] {
  const found: FamilyId[] = [];
  if (f.binaryFlip) found.push('binary-digit-flip');
  if ((f.digitSplit && f.digitSummation) || (f.modTen && f.divTen)) found.push('digit-sum');
  if (f.mapping) found.push('mapping');
  if (f.complement) found.push('complement');
  if (f.arrayIndex) found.push('array-index');
  if (f.mathFunction) found.push('math-functions');
  if (f.bitwiseOps > 0) found.push('xor-bits');
  if (f.modulo) found.push('modulo');
  if (f.reciprocal) found.push('constant-product');
  if (f.additive) found.push('constant-sum');
  return found;
}

/** כלי שהוא חלק מהטכניקה של המשפחה הראשית, ולכן אינו "כלי שני" (החלטה 61). */
const SUBSUMED: Partial<Record<FamilyId, readonly FamilyId[]>> = {
  'digit-sum': ['modulo', 'constant-product'],
  'binary-digit-flip': ['xor-bits'],
};

/**
 * החלטה 61: כלי שני משמעותי במסלול של x. חיבור/חיסור לא נחשב — הוא הדבק של כמעט כל פתרון.
 */
export function secondaryOf(families: readonly FamilyId[]): FamilyId | null {
  const [primary, ...rest] = families;
  if (!primary) return null;
  const subsumed = SUBSUMED[primary] ?? [];
  return rest.find((f) => f !== 'constant-sum' && !subsumed.includes(f)) ?? null;
}

export interface Classification {
  readonly family: FamilyId;
  readonly level: LevelId;
  readonly layer: 1 | 2 | 3;
  /** כלי שני משמעותי במסלול של x (החלטה 61) */
  readonly secondaryFamily: FamilyId | null;
  /** החלטה 60: כמה משפחות מתחרות בחוזק דומה — הספק לטובת המשתמש, ולכן אין "דומה מדי" */
  readonly ambiguous: boolean;
}

/** העץ המנורמל וניתוח הזרימה, אם כבר חושבו בבדיקה הסטטית (`inspect` ב-rules.ts). */
export interface Prepared {
  readonly normalized: Program;
  readonly flow: Flow;
}

export function classify(program: Program, source: string, prepared?: Prepared): Classification {
  const normalized = prepared?.normalized ?? normalize(program);
  const features = extractFeatures(normalized, prepared?.flow ?? analyzeFlow(normalized));
  const structural = structuralFamilies(features);
  if (structural.length > 0) {
    const family = structural[0];
    return {
      family, level: detectLevel(family, features), layer: 1,
      secondaryFamily: secondaryOf(structural), ambiguous: false,
    };
  }
  const keywords = keywordFamilies(source, new Set(declaredNames(program)));
  if (keywords.length > 0) {
    const family = keywords[0];
    return {
      family, level: detectLevel(family, features), layer: 2,
      secondaryFamily: null, ambiguous: keywords.length > 1,
    };
  }
  return { family: 'breakthrough', level: detectLevel('breakthrough', features), layer: 3, secondaryFamily: null, ambiguous: false };
}
