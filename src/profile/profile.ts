// הפרופיל: מדדים מתוך המסלול המלא של האתגר (החלטות 12, 13, 34, 42–48, 50).
// פונקציה טהורה — בלי React. הטקסטים נבנים מהתוצאה ב-texts.ts.
import { SLOT_COUNT, type AcceptedSolution, type Attempt, type ChallengeResult } from '../challenge/state';
import type { HintId } from '../challenge/hints';
import { FAMILIES, getFamily, getGroup, getLevel, type FamilyId, type GroupId, type LevelId } from '../engine/families';
import { IDEA_OF, type IdeaId } from './ideas';

/** conductor — "המנצח": כל הפתרונות הגיעו בעבודה משותפת עם AI (החלטה 50). */
export type ArchetypeId = 'mathematician' | 'logician' | 'architect' | 'pathfinder' | 'explorer' | 'conductor';
export type BadgeId = 'breakthrough' | 'brave' | 'ai' | 'independent' | 'persistent' | 'transfer';
/** jumper — קפץ בין קבוצות; digger — התעקש בתוך קבוצה; mixed — גם וגם; single — אין מספיק צעדים. */
export type TransitionStyle = 'jumper' | 'digger' | 'mixed' | 'single';
export type PaceKind = 'quick' | 'steady' | 'struggle';
/**
 * רמה במשבצת: רמת חשיבה, 'words' לפתרון במילים (החלטה 48), 'ai' לפתרון בעבודה עם AI (החלטה 50) —
 * שניהם לא נמדדים ברמה — או null אם לא נפתרה.
 */
export type SlotLevel = LevelId | 'words' | 'ai' | null;

/** פתרון מהיר: בניסיון הראשון ותוך דקה. פתרון במאבק: 2 ניסיונות פסולים ומעלה לפניו, או 3 דקות ומעלה (החלטה 42). */
export const QUICK_MS = 60_000;
export const STRUGGLE_MS = 180_000;
export const STRUGGLE_FAILURES = 2;
/** "לא מוותר": משבצת שנפתרה אחרי 3 ניסיונות פסולים ומעלה (החלטה 43). */
export const PERSISTENT_FAILURES = 3;

export interface SolutionInsight {
  readonly slot: number;
  readonly code: string;
  readonly family: FamilyId;
  /** משפחה משנית מהמנוע, אם קיימת ב-Verdict. */
  readonly secondaryFamily: FamilyId | null;
  readonly group: GroupId;
  readonly idea: IdeaId;
  readonly level: LevelId;
  readonly isNewGroup: boolean;
  readonly stringNote: boolean;
  readonly equivalentTo: number | null;
  readonly msFromSlotStart: number;
  /** ניסיונות פסולים במשבצת לפני הפתרון (בלי ניסיונות שהוחלפו). */
  readonly failuresBefore: number;
  readonly hintsBefore: readonly HintId[];
  /** נמצא אחרי שנחשף רמז במשבצת. */
  readonly aided: boolean;
  /** אחד הרמזים שנחשפו כיוון בדיוק לקבוצה של הפתרון. */
  readonly followedHint: boolean;
  readonly pace: PaceKind;
  /** משקל בעצמאות: 2 לפתרון יצירתי או מכליל, 1 לאחר (החלטה 34). */
  readonly weight: number;
  /** פתרון במילים (החלטה 48). */
  readonly viaWords: boolean;
  readonly words: string | null;
  /** described — כל המספרים הגיעו מהטקסט; skeleton — המשתמש השלים מספרים בשלד (החלטה 49). */
  readonly wordsMode: 'described' | 'skeleton' | null;
  /** פתרון בעבודה משותפת עם AI (החלטה 50). */
  readonly aiDeclared: boolean;
}

export interface GaveUp {
  /** כמה פתרונות היו לפני הוויתור. */
  readonly afterSolutions: number;
  /** המשבצת שבה עצר (0–3). */
  readonly slot: number;
  readonly attemptsInSlot: number;
  readonly hintsInSlot: number;
  readonly msInSlot: number;
}

export interface IdeaTransfer {
  readonly idea: IdeaId;
  /** הכלים השונים שבהם הופיע הרעיון, לפי הסדר. */
  readonly families: readonly FamilyId[];
}

export interface Profile {
  readonly nickname: string;
  readonly durationMs: number;
  readonly archetype: ArchetypeId;
  readonly instinct: { readonly family: FamilyId; readonly group: GroupId; readonly level: LevelId } | null;
  /** קבוצות ליבה בסדר הופעתן, בלי פורץ דרך. */
  readonly breadth: { readonly count: number; readonly groups: readonly GroupId[] };
  /** רוחב הכלים: משפחות שונות, בלי פורץ דרך (החלטה 46). */
  readonly toolBreadth: { readonly count: number; readonly families: readonly FamilyId[] };
  /** רוחב הרעיונות: רעיונות שונים, בלי פורץ דרך (החלטה 46). */
  readonly ideaBreadth: { readonly count: number; readonly ideas: readonly IdeaId[] };
  /** רעיון אחד בשני כלים ומעלה — סימן להכללה (החלטה 46). */
  readonly ideaTransfers: readonly IdeaTransfer[];
  readonly persistence: {
    /** בלי ניסיונות שהוחלפו ("אני רוצה להחליף פתרון" — בלי קנס, החלטה 50). */
    readonly attempts: number;
    readonly similar: number;
    /** ניסיונות שנפסלו: לא עובד, תחביר, אסור, תנאי מוסווה, חסום (בלי "דומה מדי"). */
    readonly rejected: number;
    readonly disguised: number;
    /** ניסיונות שהמשתמש בחר להחליף אחרי שאלת ההדבקה. */
    readonly withdrawn: number;
    readonly hints: number;
    readonly gaveUp: GaveUp | null;
  };
  /** רק פתרונות בקוד, בלי עבודה עם AI (החלטות 48, 50). */
  readonly peakLevel: LevelId | null;
  /** לכל אחת מ-4 המשבצות. */
  readonly levelPath: readonly SlotLevel[];
  /** רק פתרונות בקוד, בלי עבודה עם AI (החלטות 48, 50). */
  readonly independence: {
    readonly alone: number;
    readonly total: number;
    readonly creativeAlone: number;
    /** 0–1, משוקלל לפי רמה. null כשאין פתרונות בקוד. */
    readonly score: number | null;
  };
  readonly transitions: {
    readonly style: TransitionStyle;
    readonly switches: number;
    readonly stays: number;
    /** הקבוצות של הפתרונות, בלי חזרות רצופות. */
    readonly groupPath: readonly GroupId[];
  };
  readonly pace: { readonly quick: number; readonly steady: number; readonly struggle: number };
  /** נדירות ביחס לאחרים — יחושב בשלב 4 (החלטה 13). */
  readonly originality: null;
  readonly badges: readonly BadgeId[];
  readonly solutions: readonly SolutionInsight[];
  /** כמה משבצות מולאו במילים (החלטה 48). */
  readonly wordsCount: number;
  /** עבודה עם AI (החלטה 50): משבצות שמולאו כך, וניסיונות שהמשתמש הצהיר עליהם "כתבתי בעצמי". */
  readonly ai: { readonly solutions: number; readonly declaredAttempts: number; readonly selfDeclared: number };
  /** ניסיונות במילים שהכיוון שלהם זוהה אבל המספרים לא עבדו (החלטה 49). */
  readonly wordsWrongParams: number;
  /** "רעיונות שלא הגיעו לקוד": הסברים שלא הפכו לפתרון (החלטות 47, 48). */
  readonly explanations: readonly { readonly slot: number; readonly text: string }[];
  /** משפחות ליבה שלא הופיעו אצל המשתמש (גם לא כמשפחה משנית). */
  readonly unusedFamilies: readonly FamilyId[];
}

const ARCHETYPE_BY_GROUP: Readonly<Record<GroupId, ArchetypeId>> = {
  math: 'mathematician',
  bool: 'logician',
  struct: 'architect',
  break: 'pathfinder',
};

const REJECTED_KINDS = new Set(['broken', 'syntax', 'banned', 'disguised', 'unsafe']);

/** תומך בשדה `secondaryFamily` של ה-Verdict כשהמנוע יוסיף אותו, ולא נשבר כשהוא חסר. */
function secondaryOf(attempt: Attempt | undefined): FamilyId | null {
  if (!attempt || attempt.verdict.kind !== 'accepted') return null;
  const value = (attempt.verdict as { secondaryFamily?: unknown }).secondaryFamily;
  return typeof value === 'string' && FAMILIES.some((f) => f.id === value) ? (value as FamilyId) : null;
}

function hintGroup(id: HintId): GroupId {
  return id.split('-')[0] as GroupId;
}

function isWithdrawn(a: Attempt): boolean {
  return a.verdict.kind === 'withdrawn';
}

function paceOf(ms: number, failures: number): PaceKind {
  if (failures >= STRUGGLE_FAILURES || ms >= STRUGGLE_MS) return 'struggle';
  if (failures === 0 && ms <= QUICK_MS) return 'quick';
  return 'steady';
}

function insight(sol: AcceptedSolution, history: readonly Attempt[]): SolutionInsight {
  const inSlot = history.filter((a) => a.slot === sol.slot);
  const acceptedAttempt = inSlot.find((a) => a.verdict.kind === 'accepted');
  const failuresBefore = inSlot.filter((a) => a.verdict.kind !== 'accepted' && !isWithdrawn(a)).length;
  const levelRank = getLevel(sol.level).rank;
  return {
    slot: sol.slot,
    code: sol.code,
    family: sol.family,
    secondaryFamily: secondaryOf(acceptedAttempt),
    group: sol.group,
    idea: IDEA_OF[sol.family],
    level: sol.level,
    isNewGroup: sol.isNewGroup,
    stringNote: sol.stringNote,
    equivalentTo: sol.equivalentTo,
    msFromSlotStart: sol.msFromSlotStart,
    failuresBefore,
    hintsBefore: sol.hintsBefore,
    aided: sol.hintsBefore.length > 0,
    followedHint: sol.hintsBefore.some((h) => hintGroup(h) === sol.group),
    pace: paceOf(sol.msFromSlotStart, failuresBefore),
    weight: levelRank >= getLevel('creative').rank ? 2 : 1,
    viaWords: sol.viaWords === true,
    words: sol.words ?? null,
    wordsMode: !sol.viaWords ? null : Object.keys(sol.wordsParams?.filled ?? {}).length > 0 ? 'skeleton' : 'described',
    aiDeclared: sol.aiDeclared === true,
  };
}

/** סגנון המעבר לפי סדר הניסיונות שיש להם משפחה (פתרונות ו"דומה מדי"). */
function transitionsOf(history: readonly Attempt[], solutions: readonly SolutionInsight[]): Profile['transitions'] {
  const sequence: GroupId[] = [];
  for (const a of history) {
    if (a.verdict.kind === 'accepted' || a.verdict.kind === 'similar') sequence.push(getFamily(a.verdict.family).group);
  }
  let switches = 0;
  for (let i = 1; i < sequence.length; i++) if (sequence[i] !== sequence[i - 1]) switches++;
  const pairs = Math.max(0, sequence.length - 1);
  const stays = pairs - switches;
  const ratio = pairs === 0 ? 0 : switches / pairs;
  const style: TransitionStyle =
    pairs === 0 ? 'single' : ratio >= 2 / 3 ? 'jumper' : ratio <= 1 / 3 ? 'digger' : 'mixed';

  const groupPath: GroupId[] = [];
  for (const s of solutions) if (groupPath.at(-1) !== s.group) groupPath.push(s.group);
  return { style, switches, stays, groupPath };
}

function gaveUpOf(result: ChallengeResult): GaveUp | null {
  const solved = result.solutions.length;
  if (solved >= SLOT_COUNT) return null;
  const slot = solved;
  const inSlot = result.history.filter((a) => a.slot === slot && !isWithdrawn(a));
  // המשבצת נפתחה ברגע שהקודמת התקבלה.
  const opened = slot === 0
    ? 0
    : (result.history.find((a) => a.slot === slot - 1 && a.verdict.kind === 'accepted')?.msFromStart ?? 0);
  return {
    afterSolutions: solved,
    slot,
    attemptsInSlot: inSlot.length,
    hintsInSlot: result.hintsBySlot[slot]?.length ?? 0,
    msInSlot: Math.max(0, result.durationMs - opened),
  };
}

function ideaTransfersOf(solutions: readonly SolutionInsight[]): IdeaTransfer[] {
  const byIdea = new Map<IdeaId, FamilyId[]>();
  for (const s of solutions) {
    if (s.idea === 'breakthrough') continue;
    const families = byIdea.get(s.idea) ?? [];
    if (!families.includes(s.family)) families.push(s.family);
    byIdea.set(s.idea, families);
  }
  return [...byIdea].filter(([, f]) => f.length >= 2).map(([idea, families]) => ({ idea, families }));
}

function distinct<T>(items: readonly T[]): T[] {
  return [...new Set(items)];
}

export function buildProfile(result: ChallengeResult): Profile {
  const solutions = result.solutions.map((s) => insight(s, result.history));
  // "בקוד" = נכתב בקוד על ידי המשתמש: בלי פתרונות במילים ובלי עבודה עם AI (החלטות 48, 50).
  const coded = solutions.filter((s) => !s.viaWords && !s.aiDeclared);
  // הארכיטיפ והאינסטינקט מספרים על החשיבה של המשתמש — בלי פתרונות שהוצהרו כ-AI.
  const own = solutions.filter((s) => !s.aiDeclared);
  const history = result.history;
  const count = (kind: string) => history.filter((a) => a.verdict.kind === kind).length;

  const first = own[0];
  const firstCore = own.find((s) => getGroup(s.group).isCore);
  const archetype: ArchetypeId = firstCore
    ? ARCHETYPE_BY_GROUP[firstCore.group]
    : first
      ? 'pathfinder'
      : solutions.length > 0
        ? 'conductor'
        : 'explorer';

  const coreGroups = distinct(solutions.filter((s) => getGroup(s.group).isCore).map((s) => s.group));
  const families = distinct(solutions.filter((s) => s.family !== 'breakthrough').map((s) => s.family));
  const ideas = distinct(solutions.filter((s) => s.idea !== 'breakthrough').map((s) => s.idea));
  const ideaTransfers = ideaTransfersOf(solutions);

  const hints = result.hintsBySlot.reduce((sum, h) => sum + h.length, 0);
  const aiDeclaredAttempts = history.filter((a) => a.aiDeclared).length;
  const disguised = count('disguised');

  const peak = coded.reduce<LevelId | null>(
    (best, s) => (best === null || getLevel(s.level).rank > getLevel(best).rank ? s.level : best),
    null,
  );
  const levelPath = Array.from({ length: SLOT_COUNT }, (_, i): SlotLevel => {
    const s = solutions.find((x) => x.slot === i);
    return s ? (s.aiDeclared ? 'ai' : s.viaWords ? 'words' : s.level) : null;
  });

  const alone = coded.filter((s) => !s.aided);
  const totalWeight = coded.reduce((sum, s) => sum + s.weight, 0);
  const aloneWeight = alone.reduce((sum, s) => sum + s.weight, 0);

  const used = new Set<FamilyId>();
  for (const s of solutions) {
    used.add(s.family);
    if (s.secondaryFamily) used.add(s.secondaryFamily);
  }
  const unusedFamilies = FAMILIES.filter((f) => !f.isBreakthrough && !used.has(f.id)).map((f) => f.id);

  const badges: BadgeId[] = [];
  if (solutions.some((s) => s.group === 'break')) badges.push('breakthrough');
  if (disguised > 0) badges.push('brave');
  // "עבודה עם AI": רק למי שבחר "כן, השתמשתי ב-AI" (החלטה 50).
  if (aiDeclaredAttempts > 0) badges.push('ai');
  if (coded.length >= 2 && hints === 0 && own.length === solutions.length) badges.push('independent');
  if (solutions.some((s) => s.failuresBefore >= PERSISTENT_FAILURES)) badges.push('persistent');
  if (ideaTransfers.length > 0) badges.push('transfer');

  return {
    nickname: result.nickname,
    durationMs: result.durationMs,
    archetype,
    instinct: first ? { family: first.family, group: first.group, level: first.level } : null,
    breadth: { count: coreGroups.length, groups: coreGroups },
    toolBreadth: { count: families.length, families },
    ideaBreadth: { count: ideas.length, ideas },
    ideaTransfers,
    persistence: {
      attempts: history.filter((a) => !isWithdrawn(a)).length,
      similar: count('similar'),
      rejected: history.filter((a) => REJECTED_KINDS.has(a.verdict.kind)).length,
      disguised,
      withdrawn: count('withdrawn'),
      hints,
      gaveUp: gaveUpOf(result),
    },
    peakLevel: peak,
    levelPath,
    independence: {
      alone: alone.length,
      total: coded.length,
      creativeAlone: alone.filter((s) => s.weight > 1).length,
      score: totalWeight === 0 ? null : aloneWeight / totalWeight,
    },
    transitions: transitionsOf(history, solutions),
    pace: {
      quick: solutions.filter((s) => s.pace === 'quick').length,
      steady: solutions.filter((s) => s.pace === 'steady').length,
      struggle: solutions.filter((s) => s.pace === 'struggle').length,
    },
    originality: null,
    badges,
    solutions,
    wordsCount: solutions.filter((s) => s.viaWords).length,
    ai: {
      solutions: solutions.filter((s) => s.aiDeclared).length,
      declaredAttempts: aiDeclaredAttempts,
      selfDeclared: history.filter((a) => a.selfDeclared).length,
    },
    wordsWrongParams: history.filter((a) => a.wordsOutcome === 'wrong-params').length,
    explanations: (result.explanations ?? []).map(({ slot, text }) => ({ slot, text })),
    unusedFamilies,
  };
}
