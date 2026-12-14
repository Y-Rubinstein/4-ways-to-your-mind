// מה נשמר ב-Supabase (החלטה 64): ה-ChallengeResult המלא, ולידו עמודות מסוכמות לשאילתות.
// פונקציות טהורות — בלי רשת ובלי React.
import type { ChallengeResult } from '../challenge/state';
import type { FamilyId, LevelId } from '../engine/families';
import { IDEA_OF, type IdeaId } from '../profile/ideas';
import { buildProfile, type ArchetypeId } from '../profile/profile';

/** העמודות המסוכמות של הטבלה `results` (בשמות של SQL). */
export interface ResultSummary {
  readonly archetype: ArchetypeId;
  /** קבוצות ליבה שונות, 0–3 (רוחב, החלטה 42). */
  readonly groups_count: number;
  /** רעיונות שונים, בלי פורץ דרך (החלטה 46). */
  readonly ideas_count: number;
  /** רמת השיא — רק פתרונות בקוד (החלטות 48, 50). */
  readonly peak_level: LevelId | null;
  /** כל המשפחות של הפתרונות, כולל פורץ דרך, ממוינות ובלי כפילויות. */
  readonly families: FamilyId[];
  /** כל הרעיונות של הפתרונות, כולל פורץ דרך, ממוינים ובלי כפילויות. */
  readonly ideas: IdeaId[];
  readonly has_breakthrough: boolean;
  /** ניסיונות שהמשתמש הצהיר עליהם "כן, השתמשתי ב-AI" (החלטה 50). */
  readonly ai_declared_count: number;
  /** משבצות שמולאו במילים (החלטה 48). */
  readonly words_count: number;
  readonly finished_early: boolean;
  readonly total_ms: number;
}

/** שורה מלאה להכנסה לטבלה `results`. */
export interface ResultRow extends ResultSummary {
  readonly id: string;
  /** סוד שנוצר בדפדפן; מאפשר לעדכן את prizeChoices בשורה הזו בלבד. anon לא יכול לקרוא אותו. */
  readonly edit_token: string;
  readonly nickname: string;
  readonly result: unknown;
}

function distinctSorted<T extends string>(items: readonly T[]): T[] {
  return [...new Set(items)].sort();
}

export function summarize(result: ChallengeResult): ResultSummary {
  const profile = buildProfile(result);
  const families = distinctSorted(result.solutions.map((s) => s.family));
  return {
    archetype: profile.archetype,
    groups_count: profile.breadth.count,
    ideas_count: profile.ideaBreadth.count,
    peak_level: profile.peakLevel,
    families,
    ideas: distinctSorted(families.map((f) => IDEA_OF[f])),
    has_breakthrough: families.includes('breakthrough'),
    ai_declared_count: profile.ai.declaredAttempts,
    words_count: profile.wordsCount,
    finished_early: result.finishedEarly,
    total_ms: Math.max(0, Math.round(result.durationMs)),
  };
}

/**
 * ערך שאפשר לשלוח כ-jsonb: בלי undefined ובלי פונקציות. כל השדות של ChallengeResult,
 * כולל prizeChoices, עוברים כמו שהם.
 */
export function toJson(value: unknown): unknown {
  if (value === undefined) return null;
  return JSON.parse(JSON.stringify(value));
}

export function buildRow(result: ChallengeResult, id: string, editToken: string): ResultRow {
  return {
    id,
    edit_token: editToken,
    nickname: result.nickname,
    result: toJson(result),
    ...summarize(result),
  };
}
