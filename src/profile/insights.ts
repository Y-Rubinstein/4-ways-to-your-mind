// תובנות אבחוניות: סימנים לסגנון החשיבה מתוך המסלול המלא (החלטה 34, specs/stage-5/insights.md).
// פונקציות טהורות, בלי React. מחשבות רק מנתונים שכבר נשמרים ב-ChallengeResult,
// ומחזירות סיכומים בלבד: בלי קוד, בלי טקסט חופשי של המשתמש ובלי רצף הקשות.
import { isWithdrawn, type Attempt, type ChallengeResult, type PrizeChoice } from '../challenge/state';
import { hintGroup } from '../challenge/hints';
import { getFamily, getLevel, type FamilyId, type LevelId } from '../engine/families';
import { IDEA_OF, type IdeaId } from './ideas';
import { buildProfile, isCoded, type Profile, type SolutionSummary } from './profile';
import { INSIGHT_TEXTS as T, STRONG_TEXT } from './insights.texts';

export type InsightKind =
  | 'trajectory'
  | 'failure-response'
  | 'hint-timing'
  | 'hint-use'
  | 'prize-direction'
  | 'prize-pace'
  | 'step-distance'
  | 'hidden-equivalence'
  | 'early-probe'
  | 'pace-trend'
  | 'background-ripening'
  | 'instant-crack';

type EvidenceValue = number | string | boolean | null | readonly (number | string)[];

export interface Insight {
  /** `${kind}:${variant}`, למשל "failure-response:pivot". */
  readonly id: string;
  readonly kind: InsightKind;
  readonly variant: string;
  /** 0–1: עד כמה האות חזק וחריג. */
  readonly strength: number;
  readonly text: string;
  /** הנתונים שעליהם התובנה נשענת. סיכומים בלבד. */
  readonly evidence: Readonly<Record<string, EvidenceValue>>;
}

// ---- ספים (החלטה 75, specs/stage-5/insights.md) ----

/** pickTopInsights לא מציגה תובנה חלשה מזה. */
export const MIN_STRENGTH = 0.35;
/** כמה פתרונות בקוד צריך כדי לדבר על כיוון מסלול. */
export const TRAJECTORY_MIN = 3;
/**
 * "נפסל" לעניין התגובה לכישלון: ניסיון שאפשר לתקן או לעזוב, כולל "דומה מדי".
 * שונה בכוונה מ"נפסלו" במדד ההתמדה (profile.ts), שלא סופר "דומה מדי" וכן סופר תחביר וחסום.
 */
export const FAILURE_RESPONSE_KINDS: ReadonlySet<string> = new Set(['similar', 'broken', 'disguised', 'banned']);
/** מרחק עריכה יחסי: עד כאן "תיקון קטן", ומכאן ומעלה "כיוון אחר". ביניהם — לא נספר. */
export const REFINE_MAX_DISTANCE = 0.4;
export const PIVOT_MIN_DISTANCE = 0.6;
/** רמז "מיד": לפני הניסיון הראשון במשבצת, או בתוך פחות מ-30 שניות. */
export const EARLY_HINT_MS = 30_000;
/** רמז "אחרי מאבק": 2 ניסיונות כושלים לפחות לפניו, או יותר מ-2 דקות. */
export const STRUGGLE_HINT_FAILURES = 2;
export const STRUGGLE_HINT_MS = 120_000;
/** החלטיות בכרטיסי הפרס: הבחירה הראשונה. */
export const PRIZE_QUICK_MS = 30_000;
export const PRIZE_VERY_QUICK_MS = 15_000;
export const PRIZE_SLOW_MS = 120_000;
export const PRIZE_VERY_SLOW_MS = 240_000;
/** "בדיקה" מוקדמת: ניסיון ראשון במשבצת, broken או syntax, בתוך 15 שניות. */
export const PROBE_MS = 15_000;
/** מגמת קצב: היחס בין הפתרון האחרון לראשון. */
export const PACE_TREND_RATIO = 1.67;
/** תבנית "שולטת" כשהיא לפחות שני שלישים מהמקרים. */
export const DOMINANT_RATIO = 2 / 3;
/** מרחק העריכה משווה עד כמה תווים מכל צד (אחרי כיווץ רווחים). */
export const EDIT_DISTANCE_MAX_CHARS = 400;
/** "בדיקה" מוקדמת: עוצמה של משבצת אחת (מתחת לסף ההצגה), ושל כמה משבצות: בסיס ועוד תוספת לכל משבצת. */
export const PROBE_SINGLE_STRENGTH = 0.3;
export const PROBE_BASE_STRENGTH = 0.4;
export const PROBE_STRENGTH_PER_SLOT = 0.1;
/**
 * תובנות הקצב של החלטה 86. אירוע אחד מספיק (הוא חד־משמעי), אבל העוצמה נמוכה,
 * כדי שתבנית ברורה מהמסלול (0.6 ומעלה) תקדים אותן במגבלה של 5.
 */
export const RIPENING_BASE_STRENGTH = 0.4;
export const RIPENING_STRENGTH_PER_SOLUTION = 0.05;
export const RIPENING_MAX_STRENGTH = 0.5;
export const INSTANT_CRACK_STRENGTH = 0.4;
/** "פיצוח מיידי": הפתרון הראשון בקוד, בניסיון הראשון במשבצת, תוך פחות מדקה פעילה (החלטות 76, 86). */
export const INSTANT_CRACK_MS = 60_000;

// ---- עזרים ----

function clamp01(n: number): number {
  return Math.max(0, Math.min(1, n));
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * עוצמה של תבנית שולטת: `major` מתוך `total` מקרים.
 * מקרה אחד בלבד הוא סימן חלש (0.3, מתחת לסף ההצגה). אחרת: כמה התבנית חד־משמעית, כפול כמה מקרים יש.
 */
function dominance(major: number, total: number): number {
  if (total <= 0) return 0;
  if (total === 1) return 0.3;
  const base = (major / total - 0.5) * 2;
  const support = Math.min(1, 0.5 + total / 8);
  return clamp01(0.3 + 0.6 * base * support);
}

function pickText<A extends unknown[]>(strength: number, mild: () => string, strong: (...args: A) => string, ...args: A): string {
  return strength >= STRONG_TEXT ? strong(...args) : mild();
}

function make(kind: InsightKind, variant: string, strength: number, text: string, evidence: Insight['evidence']): Insight {
  return { id: `${kind}:${variant}`, kind, variant, strength: round2(clamp01(strength)), text, evidence };
}

function familyOf(a: Attempt): FamilyId | null {
  const v = a.verdict;
  return v.kind === 'accepted' || v.kind === 'similar' ? v.family : null;
}

/** מרחק עריכה (Levenshtein) חלקי האורך הגדול. רווחים מכווצים; עד EDIT_DISTANCE_MAX_CHARS תווים לכל צד. */
export function relativeEditDistance(a: string, b: string): number {
  const norm = (s: string) => s.replace(/\s+/g, ' ').trim().slice(0, EDIT_DISTANCE_MAX_CHARS);
  const x = norm(a);
  const y = norm(b);
  const longest = Math.max(x.length, y.length);
  if (longest === 0) return 0;
  let prev = Array.from({ length: y.length + 1 }, (_, j) => j);
  for (let i = 1; i <= x.length; i++) {
    const cur = [i];
    for (let j = 1; j <= y.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[y.length] / longest;
}

function rank(level: LevelId): number {
  return getLevel(level).rank;
}

// ---- 1. כיוון המסלול ----

export type TrajectoryShape = 'deepening' | 'dive-then-simplify' | 'steady' | 'zigzag';

export function trajectoryShape(levels: readonly LevelId[]): { shape: TrajectoryShape; turns: number } | null {
  if (levels.length < TRAJECTORY_MIN) return null;
  const ranks = levels.map(rank);
  const steps = ranks.slice(1).map((r, i) => Math.sign(r - ranks[i])).filter((d) => d !== 0);
  let turns = 0;
  for (let i = 1; i < steps.length; i++) if (steps[i] !== steps[i - 1]) turns++;
  if (steps.length === 0) return { shape: 'steady', turns };
  if (turns > 0) return { shape: 'zigzag', turns };
  return { shape: steps[0] > 0 ? 'deepening' : 'dive-then-simplify', turns };
}

function trajectory(coded: readonly SolutionSummary[]): Insight | null {
  const levels = coded.map((s) => s.level);
  const found = trajectoryShape(levels);
  if (!found) return null;
  const ranks = levels.map(rank);
  const first = levels[0];
  const last = levels[levels.length - 1];
  const span = Math.max(...ranks) - Math.min(...ranks);
  const extra = levels.length - TRAJECTORY_MIN;
  const evidence = { levels, turns: found.turns, span };
  switch (found.shape) {
    case 'steady': {
      const strength = 0.45 + 0.15 * extra;
      return make('trajectory', 'steady', strength,
        pickText(strength, T.trajectory.steady.mild, T.trajectory.steady.strong, levels.length, first), evidence);
    }
    case 'deepening': {
      const strength = 0.35 + 0.15 * (rank(last) - rank(first)) + 0.05 * extra;
      return make('trajectory', 'deepening', strength,
        pickText(strength, T.trajectory.deepening.mild, T.trajectory.deepening.strong, first, last), evidence);
    }
    case 'dive-then-simplify': {
      const strength = 0.4 + 0.15 * (rank(first) - rank(last)) + 0.05 * extra;
      return make('trajectory', 'dive-then-simplify', strength,
        pickText(strength, T.trajectory.diveThenSimplify.mild, T.trajectory.diveThenSimplify.strong, first, last), evidence);
    }
    case 'zigzag': {
      const strength = 0.3 + 0.15 * found.turns + 0.05 * span;
      return make('trajectory', 'zigzag', strength,
        pickText(strength, T.trajectory.zigzag.mild, T.trajectory.zigzag.strong, found.turns), evidence);
    }
  }
}

// ---- 2. תגובה לכישלון ----

export type FailureReaction = 'pivot' | 'refine' | 'unclear';

/** מה עשה המשתמש בניסיון הבא אחרי ניסיון שנפסל. */
export function failureReaction(failed: Attempt, next: Attempt): FailureReaction {
  const a = familyOf(failed);
  const b = familyOf(next);
  if (a && b) {
    if (a === b) return 'refine';
    if (getFamily(a).group !== getFamily(b).group || IDEA_OF[a] !== IDEA_OF[b]) return 'pivot';
  }
  const distance = relativeEditDistance(failed.code, next.code);
  if (distance <= REFINE_MAX_DISTANCE) return 'refine';
  if (distance >= PIVOT_MIN_DISTANCE) return 'pivot';
  return 'unclear';
}

/** ניסיון שנכתב בקוד על ידי המשתמש: לא הוחלף, לא במילים ולא בעבודה עם AI. */
function isSelfWrittenAttempt(a: Attempt): boolean {
  return !isWithdrawn(a) && !a.viaWords && !a.aiDeclared;
}

function failureResponse(history: readonly Attempt[]): Insight | null {
  let pivots = 0;
  let refines = 0;
  let unclear = 0;
  history.forEach((failed, i) => {
    if (!FAILURE_RESPONSE_KINDS.has(failed.verdict.kind) || !isSelfWrittenAttempt(failed)) return;
    const next = history.find((a, j) => j > i && a.slot === failed.slot && !isWithdrawn(a));
    if (!next || !isSelfWrittenAttempt(next)) return;
    const reaction = failureReaction(failed, next);
    if (reaction === 'pivot') pivots++;
    else if (reaction === 'refine') refines++;
    else unclear++;
  });
  const total = pivots + refines;
  if (total === 0) return null;
  const major = Math.max(pivots, refines);
  if (total >= 2 && major / total < DOMINANT_RATIO) return null;
  const strength = dominance(major, total);
  const evidence = { pivots, refines, unclear };
  return pivots >= refines
    ? make('failure-response', 'pivot', strength,
      pickText(strength, T.failureResponse.pivot.mild, T.failureResponse.pivot.strong, pivots, total), evidence)
    : make('failure-response', 'refine', strength,
      pickText(strength, T.failureResponse.refine.mild, T.failureResponse.refine.strong, refines, total), evidence);
}

// ---- 3. עיתוי בקשת רמז ----

export type HintTiming = 'early' | 'struggle' | 'middle';

/**
 * מתי נחשף הרמז הראשון במשבצת.
 * @param revealedMs זמן החשיפה מ-`hintsBySlot` (החלטה 79), בזמן פעיל. כשהוא חסר (תוצאה ישנה),
 * הזמן נגזר מהניסיונות: הרמז נחשף אחרי הניסיון האחרון שלא ראה רמז, ולפני הראשון שראה.
 */
export function hintTiming(slotAttempts: readonly Attempt[], revealedMs: number | null = null): HintTiming {
  const before = slotAttempts.filter((a) => a.hintsBefore.length === 0);
  const after = slotAttempts.find((a) => a.hintsBefore.length > 0);
  const failuresBefore = before.filter((a) => a.verdict.kind !== 'accepted').length;
  if (revealedMs !== null) {
    if (failuresBefore >= STRUGGLE_HINT_FAILURES || revealedMs > STRUGGLE_HINT_MS) return 'struggle';
    if (before.length === 0 || revealedMs < EARLY_HINT_MS) return 'early';
    return 'middle';
  }
  const atLeastMs = before.length > 0 ? before[before.length - 1].msFromSlotStart : 0;
  if (failuresBefore >= STRUGGLE_HINT_FAILURES || atLeastMs > STRUGGLE_HINT_MS) return 'struggle';
  if (before.length === 0 && (after !== undefined || slotAttempts.length === 0)) return 'early';
  if (after && after.msFromSlotStart < EARLY_HINT_MS) return 'early';
  return 'middle';
}

/**
 * זמן החשיפה של הרמז הראשון במשבצת, או null. תוצאה ישנה שומרת מזהה בלבד (מחרוזת),
 * ולכן הקריאה סובלנית לשתי הצורות.
 */
export function firstHintMs(slotHints: readonly unknown[] | undefined): number | null {
  const first = slotHints?.[0];
  if (typeof first !== 'object' || first === null) return null;
  const ms = (first as { msFromSlotStart?: unknown }).msFromSlotStart;
  return typeof ms === 'number' && Number.isFinite(ms) ? ms : null;
}

function hintTimingInsight(result: ChallengeResult): Insight | null {
  let early = 0;
  let struggle = 0;
  let middle = 0;
  const slots = Math.max(result.hintsBySlot.length, ...result.history.map((a) => a.slot + 1));
  for (let slot = 0; slot < slots; slot++) {
    // "שלו" = בלי AI (spec, סעיף א): משבצת שהפתרון שלה הוצהר כ-AI לא נספרת, וניסיונות AI לא נספרים ככישלונות.
    if (result.solutions.some((s) => s.slot === slot && s.aiDeclared)) continue;
    const inSlot = result.history.filter((a) => a.slot === slot && !isWithdrawn(a) && !a.aiDeclared);
    const hinted = (result.hintsBySlot[slot]?.length ?? 0) > 0 || inSlot.some((a) => a.hintsBefore.length > 0);
    if (!hinted) continue;
    const timing = hintTiming(inSlot, firstHintMs(result.hintsBySlot[slot]));
    if (timing === 'early') early++;
    else if (timing === 'struggle') struggle++;
    else middle++;
  }
  const total = early + struggle;
  if (total === 0) return null;
  const major = Math.max(early, struggle);
  if (total >= 2 && major / total < DOMINANT_RATIO) return null;
  const strength = dominance(major, total + middle);
  const evidence = { early, struggle, middle };
  return early >= struggle
    ? make('hint-timing', 'early', strength,
      pickText(strength, T.hintTiming.early.mild, T.hintTiming.early.strong, early, EARLY_HINT_MS), evidence)
    : make('hint-timing', 'struggle', strength,
      pickText(strength, T.hintTiming.struggle.mild, T.hintTiming.struggle.strong, struggle, STRUGGLE_HINT_FAILURES, STRUGGLE_HINT_MS), evidence);
}

// ---- 4. ניצול רמז ----

function hintUse(withoutAi: readonly SolutionSummary[]): Insight | null {
  const aided = withoutAi.filter((s) => s.aided);
  if (aided.length === 0) return null;
  // followedHint: אחד הרמזים שנחשפו במשבצת כיוון לקבוצה של הפתרון (profile.ts).
  const followed = aided.filter((s) => s.followedHint).length;
  const ownPath = aided.length - followed;
  const total = aided.length;
  const evidence = {
    followed,
    ownPath,
    hintGroups: aided.map((s) => [...new Set(s.hintsBefore.map(hintGroup))].join('+')),
    solutionGroups: aided.map((s) => s.group),
  };
  if (ownPath > followed) {
    // פתרון מכיוון אחר מזה שהרמז הציע הוא חריג יותר, ולכן גם מקרה אחד מוצג (בעדינות).
    const strength = total === 1 ? 0.4 : dominance(ownPath, total) + 0.05;
    return make('hint-use', 'own-path', strength,
      pickText(strength, T.hintUse.ownPath.mild, T.hintUse.ownPath.strong, ownPath, total), evidence);
  }
  if (total >= 2 && followed / total < DOMINANT_RATIO) return null;
  const strength = dominance(followed, total);
  return make('hint-use', 'guided', strength,
    pickText(strength, T.hintUse.guided.mild, T.hintUse.guided.strong, followed, total), evidence);
}

// ---- 5. כרטיסי פרס ----

function prizeDirection(choices: readonly PrizeChoice[], withoutAi: readonly SolutionSummary[]): Insight | null {
  if (choices.length === 0 || withoutAi.length === 0) return null;
  const families = new Set<FamilyId>(withoutAi.map((s) => s.family));
  const ideas = new Set<IdeaId>(withoutAi.map((s) => s.idea).filter((i) => i !== 'breakthrough'));
  const near = choices.filter((c) => families.has(c.familyId) || ideas.has(IDEA_OF[c.familyId])).length;
  const far = choices.length - near;
  const total = choices.length;
  const major = Math.max(near, far);
  if (total >= 2 && major / total < DOMINANT_RATIO) return null;
  const strength = dominance(major, total);
  const evidence = { near, far, firstIsNear: families.has(choices[0].familyId) || ideas.has(IDEA_OF[choices[0].familyId]) };
  return near >= far
    ? make('prize-direction', 'deepen', strength,
      pickText(strength, T.prizeDirection.deepen.mild, T.prizeDirection.deepen.strong, near, total), evidence)
    : make('prize-direction', 'explore', strength,
      pickText(strength, T.prizeDirection.explore.mild, T.prizeDirection.explore.strong, far, total), evidence);
}

function prizePace(choices: readonly PrizeChoice[]): Insight | null {
  const first = [...choices].sort((a, b) => a.order - b.order)[0];
  if (!first) return null;
  const ms = first.msFromProfileOpen;
  const evidence = { firstChoiceMs: ms, choices: choices.length };
  if (ms <= PRIZE_QUICK_MS) {
    const strength = ms <= PRIZE_VERY_QUICK_MS ? 0.6 : 0.4;
    return make('prize-pace', 'quick', strength,
      pickText(strength, T.prizePace.quick.mild, T.prizePace.quick.strong, ms), evidence);
  }
  if (ms >= PRIZE_SLOW_MS) {
    const strength = ms >= PRIZE_VERY_SLOW_MS ? 0.6 : 0.4;
    return make('prize-pace', 'deliberate', strength,
      pickText(strength, T.prizePace.deliberate.mild, T.prizePace.deliberate.strong, ms), evidence);
  }
  return null;
}

// ---- 6. אותות נוספים ----

/** 0 = אותה קבוצה, 1 = קבוצה אחרת באותו רעיון, 2 = קבוצה אחרת ורעיון אחר. */
export function stepDistance(a: SolutionSummary, b: SolutionSummary): 0 | 1 | 2 {
  if (a.group === b.group) return 0;
  if (a.idea === b.idea && a.idea !== 'breakthrough') return 1;
  return 2;
}

function stepDistanceInsight(withoutAi: readonly SolutionSummary[]): Insight | null {
  if (withoutAi.length < 3) return null;
  const distances = withoutAi.slice(1).map((s, i) => stepDistance(withoutAi[i], s));
  const pairs = distances.length;
  const near = distances.filter((d) => d === 0).length;
  const far = distances.filter((d) => d === 2).length;
  const evidence = { distances, near, far };
  if (near / pairs >= DOMINANT_RATIO) {
    const strength = dominance(near, pairs);
    return make('step-distance', 'near', strength,
      pickText(strength, T.stepDistance.near.mild, T.stepDistance.near.strong, near, pairs), evidence);
  }
  if (far / pairs >= DOMINANT_RATIO) {
    // קפיצה רחוקה היא הדרך הנפוצה במשימה (כל קבוצה חדשה היא רעיון חדש), ולכן היא שווה מעט פחות.
    const strength = dominance(far, pairs) - 0.1;
    return make('step-distance', 'far', strength,
      pickText(strength, T.stepDistance.far.mild, T.stepDistance.far.strong, far, pairs), evidence);
  }
  return null;
}

function hiddenEquivalence(withoutAi: readonly SolutionSummary[]): Insight | null {
  const equivalent = withoutAi.filter((s) => s.equivalentTo !== null);
  const count = equivalent.length;
  if (count === 0) return null;
  const evidence = { count, slots: equivalent.map((s) => s.slot + 1) };
  // אחד: 0.45 (נוסח עדין). שניים ומעלה: 0.7 ומעלה (נוסח ברור).
  const strength = count === 1 ? 0.45 : 0.5 + 0.1 * count;
  return make('hidden-equivalence', count === 1 ? 'single' : 'multiple', strength,
    pickText(strength, T.hiddenEquivalence.mild, T.hiddenEquivalence.strong, count), evidence);
}

function earlyProbe(history: readonly Attempt[]): Insight | null {
  const slots = new Set<number>();
  for (const a of history) {
    if (slots.has(a.slot) || !isSelfWrittenAttempt(a)) continue;
    const firstInSlot = history.find((h) => h.slot === a.slot && !isWithdrawn(h));
    if (firstInSlot !== a) continue;
    if ((a.verdict.kind === 'broken' || a.verdict.kind === 'syntax') && a.msFromSlotStart < PROBE_MS && !a.paste) {
      slots.add(a.slot);
    }
  }
  const count = slots.size;
  if (count === 0) return null;
  const strength = count === 1 ? PROBE_SINGLE_STRENGTH : PROBE_BASE_STRENGTH + PROBE_STRENGTH_PER_SLOT * count;
  return make('early-probe', 'probe', strength,
    pickText(strength, T.earlyProbe.probe.mild, T.earlyProbe.probe.strong, count, PROBE_MS),
    { slots: [...slots].map((s) => s + 1), withinMs: PROBE_MS });
}

function paceTrend(coded: readonly SolutionSummary[]): Insight | null {
  if (coded.length < 3) return null;
  const times = coded.map((s) => Math.max(1, s.msFromSlotStart));
  const first = times[0];
  const last = times[times.length - 1];
  let up = 0;
  let down = 0;
  for (let i = 1; i < times.length; i++) {
    if (times[i] > times[i - 1]) up++;
    else if (times[i] < times[i - 1]) down++;
  }
  const steps = times.length - 1;
  const ratio = last / first;
  const evidence = { firstMs: first, lastMs: last, longer: up, shorter: down };
  // עוצמה לפי כמה פעמים השתנה הקצב (log2), ולפי כמה עקבית המגמה.
  const magnitude = (r: number) => Math.min(1, Math.log2(r) / 3);
  if (ratio >= PACE_TREND_RATIO && up / steps >= DOMINANT_RATIO) {
    const strength = 0.3 + 0.4 * magnitude(ratio) + 0.1 * (up / steps);
    return make('pace-trend', 'slowing', strength,
      pickText(strength, T.paceTrend.slowing.mild, T.paceTrend.slowing.strong, first, last), evidence);
  }
  if (1 / ratio >= PACE_TREND_RATIO && down / steps >= DOMINANT_RATIO) {
    const strength = 0.3 + 0.4 * magnitude(1 / ratio) + 0.1 * (down / steps);
    return make('pace-trend', 'speeding', strength,
      pickText(strength, T.paceTrend.speeding.mild, T.paceTrend.speeding.strong, first, last), evidence);
  }
  return null;
}

// ---- 7. תובנות קצב (החלטה 86) ----

/** הניסיון שבו התקבל הפתרון של המשבצת. */
function acceptedAttempt(history: readonly Attempt[], slot: number): Attempt | undefined {
  return history.find((a) => a.slot === slot && a.verdict.kind === 'accepted');
}

/** "הבשלה ברקע": פתרון בקוד, בלי AI, שנשלח מיד אחרי חזרה מהפסקה (`afterReturn`, החלטה 77). */
function backgroundRipening(coded: readonly SolutionSummary[], history: readonly Attempt[]): Insight | null {
  const slots = coded.filter((s) => acceptedAttempt(history, s.slot)?.afterReturn === true).map((s) => s.slot);
  if (slots.length === 0) return null;
  const strength = Math.min(RIPENING_MAX_STRENGTH,
    RIPENING_BASE_STRENGTH + RIPENING_STRENGTH_PER_SOLUTION * (slots.length - 1));
  return make('background-ripening', 'after-return', strength, T.backgroundRipening.text(),
    { count: slots.length, slots: slots.map((s) => s + 1) });
}

/** "פיצוח מיידי": הפתרון הראשון בקוד, בלי AI, התקבל בניסיון הראשון במשבצת שלו, תוך פחות מדקה פעילה. */
function instantCrack(coded: readonly SolutionSummary[], history: readonly Attempt[]): Insight | null {
  const first = coded[0];
  if (!first || first.msFromSlotStart >= INSTANT_CRACK_MS) return null;
  // ניסיון שהוחלף לא נספר כניסיון (החלטה 50).
  const firstAttempt = history.find((a) => a.slot === first.slot && !isWithdrawn(a));
  if (!firstAttempt || firstAttempt.verdict.kind !== 'accepted') return null;
  return make('instant-crack', 'first-try', INSTANT_CRACK_STRENGTH, T.instantCrack.text(),
    { slot: first.slot + 1, ms: first.msFromSlotStart });
}

// ---- API ----

/**
 * כל התובנות שיש להן נתונים, כל אחת עם עוצמה. לא ממיינת ולא מסננת: זה תפקיד pickTopInsights.
 * `opts.prizeChoices` גובר על `result.prizeChoices` (המסך מחזיק את הבחירות לפני שהן נשמרות).
 * `opts.profile` — הפרופיל של אותה תוצאה, אם כבר חושב, כדי לא לבנות אותו שוב.
 */
export function buildInsights(
  result: ChallengeResult,
  opts?: { prizeChoices?: readonly PrizeChoice[]; profile?: Profile },
): Insight[] {
  const profile = opts?.profile ?? buildProfile(result);
  // withoutAi: בלי עבודה עם AI (החלטה 50). coded: גם בלי פתרונות במילים, שאין להם רמה (החלטה 48).
  const withoutAi = profile.solutions.filter((s) => !s.aiDeclared);
  const coded = profile.solutions.filter(isCoded);
  // תוצאה ישנה בלי prizeChoices: אין תובנות פרס, ואין קריסה.
  const choices = opts?.prizeChoices ?? result.prizeChoices ?? [];

  const process = [failureResponse(result.history), hintTimingInsight(result), earlyProbe(result.history)];
  // פחות מ-2 פתרונות: אין מסלול לדבר עליו. נשארים רק סימני תהליך מתוך הניסיונות.
  const path = withoutAi.length < 2 ? [] : [
    trajectory(coded),
    hintUse(withoutAi),
    prizeDirection(choices, withoutAi),
    prizePace(choices),
    stepDistanceInsight(withoutAi),
    hiddenEquivalence(withoutAi),
    paceTrend(coded),
    // אחרונות: בשוויון עוצמה, התובנות הקודמות קודמות להן (החלטה 86).
    backgroundRipening(coded, result.history),
    instantCrack(coded, result.history),
  ];
  return [...path, ...process].filter((i): i is Insight => i !== null);
}

/** התובנות החזקות ביותר, לכל היותר אחת מכל סוג, ורק מעל MIN_STRENGTH. */
export function pickTopInsights(insights: readonly Insight[], max = 5): Insight[] {
  const seen = new Set<InsightKind>();
  const picked: Insight[] = [];
  const sorted = insights
    .map((insight, index) => ({ insight, index }))
    .sort((a, b) => b.insight.strength - a.insight.strength || a.index - b.index);
  for (const { insight } of sorted) {
    if (picked.length >= max) break;
    if (insight.strength < MIN_STRENGTH || seen.has(insight.kind)) continue;
    seen.add(insight.kind);
    picked.push(insight);
  }
  return picked;
}
