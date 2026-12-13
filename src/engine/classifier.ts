// הסיווג בשלוש שכבות (החלטה 9): עץ תחביר ← מילות מפתח ← פורץ דרך.
import type { Program } from './ast';
import type { FamilyId, LevelId } from './families';
import { extractFeatures, type Features } from './features';
import { classifyByKeywords } from './keywords';
import { detectLevel } from './levels';

/** שכבה 1: הסדר מהספציפי לכללי. null אם לא זוהה דבר. */
export function classifyByStructure(f: Features): FamilyId | null {
  if (f.binaryFlip) return 'binary-digit-flip';
  if ((f.digitSplit && f.digitSummation) || (f.modTen && f.divTen)) return 'digit-sum';
  if (f.mapping) return 'mapping';
  if (f.complement) return 'complement';
  if (f.arrayIndex) return 'array-index';
  if (f.mathFunction) return 'math-functions';
  if (f.bitwiseOps > 0) return 'xor-bits';
  if (f.modulo) return 'modulo';
  if (f.reciprocal) return 'constant-product';
  if (f.additive) return 'constant-sum';
  return null;
}

export interface Classification {
  readonly family: FamilyId;
  readonly level: LevelId;
  readonly layer: 1 | 2 | 3;
}

export function classify(program: Program, code: string): Classification {
  const features = extractFeatures(program);
  const structural = classifyByStructure(features);
  const keyword = structural ? null : classifyByKeywords(code);
  const family = structural ?? keyword ?? 'breakthrough';
  const layer = structural ? 1 : keyword ? 2 : 3;
  return { family, level: detectLevel(family, features), layer };
}
