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

/** אינדקס הפתרון הקודם הראשון ממשפחה אחרת שמתנהג כמו הפתרון הזה, או null. */
export function findEquivalent(
  family: FamilyId,
  fingerprint: Fingerprint,
  previous: readonly Previous[],
): number | null {
  const index = previous.findIndex(
    (p) => p.family !== family && countSharedOutputs(fingerprint, p.fingerprint) >= EQUIVALENCE_THRESHOLD,
  );
  return index === -1 ? null : index;
}
