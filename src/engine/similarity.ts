// "דומה מדי" לפי משפחה (החלטה 7) ושקילות נסתרת לפי טביעת אצבע (החלטות 8, 26).
import type { FamilyId } from './families';
import { FINGERPRINT_INPUTS, type Fingerprint } from './fingerprint';

/** כמה קלטים (מתוך 19) צריכים להחזיר אותו פלט כדי שתהיה שקילות נסתרת. */
export const EQUIVALENCE_THRESHOLD = 6;
/** 5 ו-7 תמיד זהים בכל פתרון נכון, ולכן לא נספרים. */
const EXCLUDED_INPUTS: ReadonlySet<number> = new Set([5, 7]);
const TOLERANCE = 1e-9;

interface Previous {
  readonly family: FamilyId;
  readonly fingerprint: Fingerprint;
}

/** אינדקס הפתרון הקודם מאותה משפחה, או -1. פורץ דרך אף פעם אינו דומה (החלטה 9). */
export function findSimilar(family: FamilyId, previous: readonly Pick<Previous, 'family'>[]): number {
  if (family === 'breakthrough') return -1;
  return previous.findIndex((p) => p.family === family);
}

/** מספר הקלטים (בלי 5 ו-7) שבהם שני הפתרונות מחזירים אותו מספר. */
export function countSharedOutputs(a: Fingerprint, b: Fingerprint): number {
  let shared = 0;
  for (const x of FINGERPRINT_INPUTS) {
    if (EXCLUDED_INPUTS.has(x)) continue;
    const va = a[x];
    const vb = b[x];
    if (va !== null && va !== undefined && vb !== null && vb !== undefined && Math.abs(va - vb) < TOLERANCE) {
      shared += 1;
    }
  }
  return shared;
}

/** החלטה 52: פתרון "רווי" מחזיר אותו ערך ברוב הקלטים (10 ומעלה מתוך 19). */
export const SATURATION_THRESHOLD = 10;

/** האם הפתרון מחזיר אותו מספר ברוב הקלטים (בלי 5 ו-7). חפיפה איתו היא מקרית, לא שקילות. */
export function isSaturated(fp: Fingerprint): boolean {
  const counts = new Map<number, number>();
  for (const x of FINGERPRINT_INPUTS) {
    if (EXCLUDED_INPUTS.has(x)) continue;
    const value = fp[x];
    if (value === null || value === undefined) continue;
    // ערכים בסטייה של עד TOLERANCE נחשבים זהים
    const key = [...counts.keys()].find((k) => Math.abs(k - value) < TOLERANCE) ?? value;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts.values()].some((n) => n >= SATURATION_THRESHOLD);
}

/** אינדקס הפתרון הקודם הראשון ממשפחה אחרת שמתנהג כמו הפתרון הזה, או null. */
export function findEquivalent(
  family: FamilyId,
  fingerprint: Fingerprint,
  previous: readonly Previous[],
): number | null {
  if (isSaturated(fingerprint)) return null;
  const index = previous.findIndex(
    (p) => p.family !== family && !isSaturated(p.fingerprint)
      && countSharedOutputs(fingerprint, p.fingerprint) >= EQUIVALENCE_THRESHOLD,
  );
  return index === -1 ? null : index;
}
