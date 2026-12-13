// שכבה 2 (החלטה 9): מילות מפתח בטקסט הקוד — גיבוי כשהניתוח המבני לא זיהה דבר.
import type { FamilyId } from './families';

/** לפי אותו סדר של שכבה 1: מהספציפי לכללי. */
export const KEYWORD_RULES: readonly (readonly [FamilyId, RegExp])[] = [
  ['binary-digit-flip', /toString\(\s*2\s*\)|parseInt\([^)]*,\s*2\s*\)|\b0[bB][01]/],
  ['digit-sum', /\.reduce\(|\bdigits?\b/i],
  ['mapping', /Map\b|\bclass\b|\bfromEntries\b|\bReflect\.get\b/],
  ['complement', /\bSet\b|\bdelete\b|\.split\([^)]*\)\s*\.join\(/],
  ['array-index', /\.(at|charAt)\(/],
  ['math-functions', /\bMath\./],
];

export function classifyByKeywords(code: string): FamilyId | null {
  for (const [family, pattern] of KEYWORD_RULES) {
    if (pattern.test(code)) return family;
  }
  return null;
}
