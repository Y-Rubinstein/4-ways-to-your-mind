// זיהוי רמת החשיבה (החלטות 11, 27).
import { getFamily, type FamilyId, type LevelId } from './families';
import type { Features } from './features';

/** המשפחות שיש להן תא "מכלילה" בטבלה של החלטה 11. */
export const GENERALIZING_FAMILIES: ReadonlySet<FamilyId> = new Set<FamilyId>([
  'constant-sum', 'constant-product', 'xor-bits', 'complement',
]);

export function detectLevel(family: FamilyId, features: Features): LevelId {
  const fixed = getFamily(family).fixedLevel;
  if (fixed) return fixed;
  if (GENERALIZING_FAMILIES.has(family) && features.usesFiveAndSeven) return 'generalizing';

  switch (family) {
    case 'constant-sum':
      return features.arithmeticOps <= 1 ? 'direct' : 'deep';
    case 'constant-product':
      return features.power ? 'creative' : 'deep';
    case 'modulo':
      return 'deep';
    case 'xor-bits':
      return features.bitwiseOps <= 1 ? 'deep' : 'creative';
    case 'mapping':
      return 'direct';
    case 'array-index':
      return 'deep';
    case 'complement':
    case 'digit-sum':
    case 'math-functions':
    case 'binary-digit-flip':
    case 'breakthrough':
      return 'creative';
  }
}
