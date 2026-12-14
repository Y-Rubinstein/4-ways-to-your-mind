import type { Verdict } from '../engine/analyze';
import { getFamily, type FamilyId, type LevelId } from '../engine/families';
import type { HintId } from '../challenge/hints';
import type {
  AcceptedSolution, Attempt, AttemptVerdict, ChallengeResult, HintReveal, PrizeChoice,
} from '../challenge/state';
import {
  buildInsights, failureReaction, firstHintMs, hintTiming, pickTopInsights, relativeEditDistance, trajectoryShape,
  MIN_STRENGTH, type Insight, type InsightKind,
} from './insights';
import { INSIGHT_TEXTS } from './insights.texts';
import TEXTS_SOURCE from './insights.texts.ts?raw';
import LOGIC_SOURCE from './insights.ts?raw';

// ---- בונה ChallengeResult מדומה ----

const SEC = 1000;
const FP = Array.from({ length: 21 }, () => null);

function accepted(family: FamilyId, level: LevelId, equivalentTo: number | null = null): Verdict {
  return {
    kind: 'accepted', family, level, secondaryFamily: null, isNewGroup: true, stringNote: false,
    equivalentTo, fingerprint: FP, message: '',
  };
}
function similar(family: FamilyId, level: LevelId): Verdict {
  return { kind: 'similar', family, level, similarTo: 0, message: '' };
}
const broken: Verdict = { kind: 'broken', message: '', got5: 0, got7: 0 };
const syntax: Verdict = { kind: 'syntax', message: '' };
const disguised: Verdict = { kind: 'disguised', message: '', what: '?:' };

interface Step {
  slot: number;
  code: string;
  verdict: AttemptVerdict;
  /** אלפיות שנייה מפתיחת המשבצת. */
  ms: number;
  hints?: HintId[];
  viaWords?: boolean;
  ai?: boolean;
  paste?: boolean;
  /** נשלח מיד אחרי חזרה מהפסקה (החלטה 77). */
  afterReturn?: boolean;
}

interface BuildExtra {
  hintsBySlot?: HintId[][];
  /** רמזים עם זמן חשיפה (החלטה 79). גובר על hintsBySlot. */
  hintReveals?: HintReveal[][];
  prizeChoices?: PrizeChoice[];
}

function build(steps: Step[], extra: BuildExtra = {}): ChallengeResult {
  const opened = [0, 0, 0, 0];
  const history: Attempt[] = [];
  const solutions: AcceptedSolution[] = [];
  let end = 0;
  for (const s of steps) {
    const msFromStart = opened[s.slot] + s.ms;
    end = Math.max(end, msFromStart);
    const attempt: Attempt = {
      slot: s.slot, code: s.code, verdict: s.verdict, msFromSlotStart: s.ms, msFromStart,
      hintsBefore: s.hints ?? [], afterReturn: s.afterReturn ?? false, paste: s.paste ?? false, inhumanSpeed: false,
      aiDeclared: s.ai ?? false, selfDeclared: false, nudgeShown: false,
      viaWords: s.viaWords ?? false, words: s.viaWords ? 'הסבר במילים' : null, wordsOutcome: null, wordsParams: null,
    };
    history.push(attempt);
    const v = s.verdict;
    if (v.kind === 'accepted') {
      solutions.push({
        slot: s.slot, code: s.code, family: v.family, group: getFamily(v.family).group, level: v.level,
        fingerprint: FP, isNewGroup: v.isNewGroup, stringNote: false, equivalentTo: v.equivalentTo,
        msFromSlotStart: s.ms, msHidden: 0, hintsBefore: s.hints ?? [],
        attempts: history.filter((a) => a.slot === s.slot && a.verdict.kind !== 'withdrawn').length,
        viaWords: s.viaWords ?? false, words: attempt.words, wordsParams: null, aiDeclared: s.ai ?? false,
      });
      if (s.slot + 1 < 4) opened[s.slot + 1] = msFromStart;
    }
  }
  // בלי זמני חשיפה (msFromSlotStart: null), כמו תוצאה ישנה: התובנה נגזרת מהניסיונות.
  const hintsBySlot: HintReveal[][] = extra.hintReveals
    ?? (extra.hintsBySlot
      ?? [0, 1, 2, 3].map((slot) => history.filter((a) => a.slot === slot).at(-1)?.hintsBefore.slice() ?? []))
      .map((ids) => ids.map((id) => ({ id, msFromSlotStart: null })));
  return {
    nickname: 'ינשוף־כתום־42', startedAt: 0, finishedAt: end + SEC, durationMs: end + SEC,
    backgroundMs: 0, returns: 0, msHiddenBySlot: [0, 0, 0, 0],
    finishedEarly: solutions.length < 4, solutions, history, hintsBySlot, explanations: [], nudges: [], engineErrors: [],
    prizeChoices: extra.prizeChoices ?? [],
  };
}

/** ארבעה פתרונות נקיים, מהירים ובלי רמזים, בקבוצות ורמות נתונות. */
function fourSolutions(specs: [FamilyId, LevelId][], msEach: number[] = [20 * SEC, 25 * SEC, 30 * SEC, 22 * SEC]): Step[] {
  return specs.map(([family, level], slot) => ({ slot, code: `code-${slot}`, verdict: accepted(family, level), ms: msEach[slot] }));
}

function byKind(insights: readonly Insight[], kind: InsightKind): Insight | undefined {
  return insights.find((i) => i.kind === kind);
}

// ---- תרחישים: סוג תובנה לכל אחד ----

describe('1. כיוון המסלול', () => {
  test('מעמיק בהדרגה: ישירה, עמוקה, יצירתית, מכלילה', () => {
    const r = build(fourSolutions([
      ['constant-sum', 'direct'], ['xor-bits', 'deep'], ['complement', 'creative'], ['constant-product', 'generalizing'],
    ]));
    const t = byKind(buildInsights(r), 'trajectory')!;
    expect(t.variant).toBe('deepening');
    expect(t.strength).toBeGreaterThanOrEqual(0.6);
    expect(t.text).toContain('העמקה בהדרגה');
    expect(t.text).toContain('ישירה');
    expect(t.text).toContain('מכלילה');
    expect(t.evidence.levels).toEqual(['direct', 'deep', 'creative', 'generalizing']);
  });

  test('קופץ לעומק ואז מפשט: יצירתית, עמוקה, ישירה', () => {
    const r = build(fourSolutions([['complement', 'creative'], ['xor-bits', 'deep'], ['constant-sum', 'direct']]));
    const t = byKind(buildInsights(r), 'trajectory')!;
    expect(t.variant).toBe('dive-then-simplify');
    expect(t.strength).toBeGreaterThanOrEqual(0.6);
  });

  test('יציב: ארבעה פתרונות ברמה עמוקה', () => {
    const r = build(fourSolutions([
      ['constant-product', 'deep'], ['xor-bits', 'deep'], ['array-index', 'deep'], ['modulo', 'deep'],
    ]));
    const t = byKind(buildInsights(r), 'trajectory')!;
    expect(t.variant).toBe('steady');
    expect(t.text).toContain('כל 4 הפתרונות היו בחשיבה עמוקה');
  });

  test('זיגזג: ישירה, יצירתית, ישירה, יצירתית', () => {
    const r = build(fourSolutions([
      ['constant-sum', 'direct'], ['complement', 'creative'], ['mapping', 'direct'], ['digit-sum', 'creative'],
    ]));
    const t = byKind(buildInsights(r), 'trajectory')!;
    expect(t.variant).toBe('zigzag');
    expect(t.evidence.turns).toBe(2);
  });

  test('trajectoryShape: פחות מ-3 רמות — אין מסלול', () => {
    expect(trajectoryShape(['direct', 'creative'])).toBeNull();
    expect(trajectoryShape(['deep', 'deep', 'creative'])).toEqual({ shape: 'deepening', turns: 0 });
  });
});

describe('2. תגובה לכישלון', () => {
  test('גמיש: אחרי כל פסילה עבר לקבוצה או לרעיון אחר', () => {
    const r = build([
      { slot: 0, code: 'x => 12 - x', verdict: accepted('constant-sum', 'direct'), ms: 20 * SEC },
      { slot: 1, code: 'x => 6 + (6 - x)', verdict: similar('constant-sum', 'deep'), ms: 30 * SEC },
      { slot: 1, code: 'x => x ^ 2', verdict: accepted('xor-bits', 'deep'), ms: 60 * SEC },
      { slot: 2, code: 'x => Math.max(x, 7) - 2', verdict: broken, ms: 30 * SEC },
      { slot: 2, code: 'x => ({5:7, 7:5})[x]', verdict: accepted('mapping', 'direct'), ms: 70 * SEC },
      { slot: 3, code: 'x => x === 5 ? 7 : 5', verdict: disguised, ms: 10 * SEC },
      { slot: 3, code: 'x => "57".replace(x, "")', verdict: accepted('complement', 'creative'), ms: 50 * SEC },
    ]);
    const f = byKind(buildInsights(r), 'failure-response')!;
    expect(f.variant).toBe('pivot');
    expect(f.evidence).toMatchObject({ pivots: 3, refines: 0 });
    expect(f.strength).toBeGreaterThanOrEqual(0.6);
    expect(f.text).toContain('גמישות');
  });

  test('מתעקש לשפר: נשאר באותה משפחה, או תיקן תו או שניים', () => {
    const r = build([
      { slot: 0, code: 'x => 13 - x', verdict: broken, ms: 15 * SEC },
      { slot: 0, code: 'x => 12 - x', verdict: accepted('constant-sum', 'direct'), ms: 30 * SEC },
      { slot: 1, code: 'x => 5 + 7 - x', verdict: similar('constant-sum', 'generalizing'), ms: 20 * SEC },
      { slot: 1, code: 'x => 6 + (6 - x)', verdict: similar('constant-sum', 'deep'), ms: 40 * SEC },
      { slot: 1, code: 'x => 35 / x', verdict: accepted('constant-product', 'deep'), ms: 90 * SEC },
      { slot: 2, code: 'x => x ^ 3', verdict: broken, ms: 20 * SEC },
      { slot: 2, code: 'x => x ^ 2', verdict: accepted('xor-bits', 'deep'), ms: 35 * SEC },
    ]);
    const f = byKind(buildInsights(r), 'failure-response')!;
    // 13-x > 12-x: תיקון. 5+7-x > 6+(6-x): אותה משפחה. 6+(6-x) > 35/x: אותו רעיון, מרחק בינוני. x^3 > x^2: תיקון.
    expect(f.variant).toBe('refine');
    expect(f.evidence.refines).toBe(3);
    expect(f.text).toContain('התעקשות לשפר');
  });

  test('failureReaction: משפחה אם יש, ואחרת מרחק עריכה', () => {
    const mk = (code: string, verdict: Verdict) => build([{ slot: 0, code, verdict, ms: 1 }]).history[0];
    expect(failureReaction(mk('x => 12 - x', similar('constant-sum', 'direct')), mk('x => x ^ 2', accepted('xor-bits', 'deep')))).toBe('pivot');
    expect(failureReaction(mk('x => 13 - x', broken), mk('x => 12 - x', accepted('constant-sum', 'direct')))).toBe('refine');
    expect(relativeEditDistance('abc', 'abc')).toBe(0);
    expect(relativeEditDistance('', '')).toBe(0);
    expect(relativeEditDistance('abcd', 'wxyz')).toBe(1);
  });

  test('ניסיון שהוחלף מדולג, ופסילה אחרונה בלי ניסיון אחריה לא נספרת', () => {
    const r = build([
      { slot: 0, code: 'x => 12 - x', verdict: accepted('constant-sum', 'direct'), ms: 20 * SEC },
      { slot: 1, code: 'x => x ^ 3', verdict: broken, ms: 20 * SEC },
      { slot: 1, code: 'pasted', verdict: { kind: 'withdrawn', message: '' }, ms: 25 * SEC },
      { slot: 1, code: 'x => x ^ 2', verdict: accepted('xor-bits', 'deep'), ms: 35 * SEC },
      { slot: 2, code: 'x => 1', verdict: broken, ms: 20 * SEC },
    ]);
    const f = byKind(buildInsights(r), 'failure-response')!;
    expect(f.evidence).toMatchObject({ pivots: 0, refines: 1 });
    // מקרה אחד בלבד הוא אות חלש — לא מוצג.
    expect(f.strength).toBeLessThan(MIN_STRENGTH);
    expect(byKind(pickTopInsights(buildInsights(r)), 'failure-response')).toBeUndefined();
  });
});

describe('3. עיתוי בקשת רמז', () => {
  test('מיד: רמז לפני הניסיון הראשון בשתי משבצות', () => {
    const r = build([
      { slot: 0, code: 'x => 12 - x', verdict: accepted('constant-sum', 'direct'), ms: 40 * SEC, hints: ['math-1'] },
      { slot: 1, code: 'x => x ^ 2', verdict: accepted('xor-bits', 'deep'), ms: 50 * SEC, hints: ['bool-1', 'bool-2'] },
      { slot: 2, code: 'x => ({5:7, 7:5})[x]', verdict: accepted('mapping', 'direct'), ms: 30 * SEC },
    ]);
    const h = byKind(buildInsights(r), 'hint-timing')!;
    expect(h.variant).toBe('early');
    expect(h.evidence).toMatchObject({ early: 2, struggle: 0 });
    expect(h.text).toContain('ב-2 משבצות');
  });

  test('אחרי מאבק: 2 כישלונות, או יותר מ-2 דקות', () => {
    const r = build([
      { slot: 0, code: 'x => 12 - x', verdict: accepted('constant-sum', 'direct'), ms: 20 * SEC },
      { slot: 1, code: 'x => 6 + (6 - x)', verdict: similar('constant-sum', 'deep'), ms: 30 * SEC },
      { slot: 1, code: 'x => 5 + 7 - x', verdict: similar('constant-sum', 'generalizing'), ms: 60 * SEC },
      { slot: 1, code: 'x => x ^ 2', verdict: accepted('xor-bits', 'deep'), ms: 150 * SEC, hints: ['bool-1'] },
      { slot: 2, code: 'x => x + 1', verdict: broken, ms: 150 * SEC },
      { slot: 2, code: 'x => ({5:7, 7:5})[x]', verdict: accepted('mapping', 'direct'), ms: 200 * SEC, hints: ['struct-1'] },
    ]);
    const h = byKind(buildInsights(r), 'hint-timing')!;
    expect(h.variant).toBe('struggle');
    expect(h.evidence).toMatchObject({ early: 0, struggle: 2 });
    expect(h.text).toContain('מאבק לפני עזרה');
  });

  test('החלטה 79: עם זמן חשיפה, התובנה משתמשת בו ולא בגזירה מהניסיונות', () => {
    // בכל משבצת: ניסיון כושל מהיר, רמז אחרי 8 שניות, ופתרון רק אחרי 40 שניות.
    const steps: Step[] = [
      { slot: 0, code: 'x => x + 1', verdict: broken, ms: 3 * SEC },
      { slot: 0, code: 'x => 12 - x', verdict: accepted('constant-sum', 'direct'), ms: 40 * SEC, hints: ['math-1'] },
      { slot: 1, code: 'x => x + 2', verdict: broken, ms: 3 * SEC },
      { slot: 1, code: 'x => x ^ 2', verdict: accepted('xor-bits', 'deep'), ms: 40 * SEC, hints: ['bool-1'] },
    ];
    // בלי זמנים: הפתרון אחרי הרמז הגיע אחרי 30 שניות, אז "לא ברור" בשתי המשבצות — אין תובנה.
    expect(byKind(buildInsights(build(steps)), 'hint-timing')).toBeUndefined();

    const timed = build(steps, {
      hintReveals: [[{ id: 'math-1', msFromSlotStart: 8 * SEC }], [{ id: 'bool-1', msFromSlotStart: 8 * SEC }], [], []],
    });
    const h = byKind(buildInsights(timed), 'hint-timing')!;
    expect(h.variant).toBe('early');
    expect(h.evidence).toMatchObject({ early: 2, struggle: 0, middle: 0 });
  });

  test('סעיף א: משבצת שהפתרון שלה הוצהר כ-AI לא נכנסת לתובנה', () => {
    const r = build([
      { slot: 0, code: 'x => 12 - x', verdict: accepted('constant-sum', 'direct'), ms: 40 * SEC, hints: ['math-1'], ai: true },
      { slot: 1, code: 'x => x ^ 2', verdict: accepted('xor-bits', 'deep'), ms: 50 * SEC, hints: ['bool-1'], ai: true },
      { slot: 2, code: 'x => ({5:7, 7:5})[x]', verdict: accepted('mapping', 'direct'), ms: 30 * SEC },
    ]);
    expect(byKind(buildInsights(r), 'hint-timing')).toBeUndefined();
  });

  test('סעיף א: ניסיונות AI שנפסלו לפני הרמז לא נספרים כמאבק', () => {
    const steps: Step[] = [0, 1].flatMap((slot): Step[] => [
      { slot, code: 'x => x', verdict: broken, ms: 2 * SEC, ai: true },
      { slot, code: 'x => x + 1', verdict: broken, ms: 4 * SEC, ai: true },
      { slot, code: slot === 0 ? 'x => 12 - x' : 'x => x ^ 2',
        verdict: slot === 0 ? accepted('constant-sum', 'direct') : accepted('xor-bits', 'deep'),
        ms: 20 * SEC, hints: [slot === 0 ? 'math-1' : 'bool-1'] },
    ]);
    const h = byKind(buildInsights(build(steps)), 'hint-timing')!;
    expect(h.variant).toBe('early');
    expect(h.evidence).toMatchObject({ early: 2, struggle: 0 });
  });

  test('hintTiming עם זמן חשיפה: מיד, אחרי מאבק, ובאמצע', () => {
    const [fail] = build([{ slot: 0, code: 'x', verdict: broken, ms: 10 * SEC }]).history;
    // הגזירה הישנה: "לא ברור". הזמן האמיתי: 20 שניות — מיד.
    expect(hintTiming([fail])).toBe('middle');
    expect(hintTiming([fail], 20 * SEC)).toBe('early');
    // רמז לפני כל ניסיון, אבל אחרי יותר מ-2 דקות — מאבק, גם בלי ניסיונות.
    expect(hintTiming([], 150 * SEC)).toBe('struggle');
    expect(hintTiming([fail], 60 * SEC)).toBe('middle');
  });

  test('firstHintMs: סובלני לצורה הישנה (מזהה בלבד)', () => {
    expect(firstHintMs([{ id: 'math-1', msFromSlotStart: 5000 }])).toBe(5000);
    expect(firstHintMs([{ id: 'math-1', msFromSlotStart: null }])).toBeNull();
    expect(firstHintMs(['math-1'])).toBeNull();
    expect(firstHintMs([])).toBeNull();
    expect(firstHintMs(undefined)).toBeNull();
  });

  test('hintTiming: רמז בלי ניסיון אחריו, אחרי ניסיון אחד מהיר — לא ברור', () => {
    const [a] = build([{ slot: 0, code: 'x', verdict: broken, ms: 10 * SEC }]).history;
    expect(hintTiming([a])).toBe('middle');
    expect(hintTiming([])).toBe('early');
  });
});

describe('4. ניצול רמז', () => {
  test('סלל דרך משלו: הרמז כיוון לחשבון, והפתרון בוליאני', () => {
    const r = build([
      { slot: 0, code: 'x => ({5:7, 7:5})[x]', verdict: accepted('mapping', 'direct'), ms: 30 * SEC },
      { slot: 1, code: 'x => x ^ 2', verdict: accepted('xor-bits', 'deep'), ms: 90 * SEC, hints: ['math-1'] },
      { slot: 2, code: 'x => "57".replace(x, "")', verdict: accepted('complement', 'creative'), ms: 90 * SEC, hints: ['math-1', 'math-2'] },
    ]);
    const h = byKind(buildInsights(r), 'hint-use')!;
    expect(h.variant).toBe('own-path');
    expect(h.evidence).toMatchObject({ followed: 0, ownPath: 2, hintGroups: ['math', 'math'], solutionGroups: ['bool', 'struct'] });
    expect(h.text).toContain('דרך משלך');
  });

  test('קיבל הכוונה: שני פתרונות בדיוק בכיוון הרמז', () => {
    const r = build([
      { slot: 0, code: 'x => 12 - x', verdict: accepted('constant-sum', 'direct'), ms: 30 * SEC },
      { slot: 1, code: 'x => x ^ 2', verdict: accepted('xor-bits', 'deep'), ms: 90 * SEC, hints: ['bool-1'] },
      { slot: 2, code: 'x => ({5:7, 7:5})[x]', verdict: accepted('mapping', 'direct'), ms: 90 * SEC, hints: ['struct-1'] },
    ]);
    const h = byKind(buildInsights(r), 'hint-use')!;
    expect(h.variant).toBe('guided');
    expect(h.evidence).toMatchObject({ followed: 2, ownPath: 0 });
  });
});

describe('5. כרטיסי פרס', () => {
  const base = fourSolutions([['constant-sum', 'direct'], ['xor-bits', 'deep'], ['mapping', 'direct']]);

  test('חקירה + החלטיות: שני כרטיסים מרעיונות זרים, הראשון אחרי 8 שניות', () => {
    const prizeChoices: PrizeChoice[] = [
      { familyId: 'modulo', level: 'deep', order: 1, msFromProfileOpen: 8 * SEC },
      { familyId: 'digit-sum', level: 'creative', order: 2, msFromProfileOpen: 20 * SEC },
    ];
    const insights = buildInsights(build(base), { prizeChoices });
    const d = byKind(insights, 'prize-direction')!;
    expect(d.variant).toBe('explore');
    expect(d.evidence).toMatchObject({ near: 0, far: 2, firstIsNear: false });
    const p = byKind(insights, 'prize-pace')!;
    expect(p.variant).toBe('quick');
    expect(p.text).toContain('8 שניות');
  });

  test('העמקה + שיקול: כרטיסים מאותה משפחה או מאותו רעיון, אחרי 5 דקות', () => {
    // constant-product הוא אותו רעיון כמו constant-sum ו-xor-bits; array-index אותו רעיון כמו mapping.
    const prizeChoices: PrizeChoice[] = [
      { familyId: 'constant-sum', level: 'generalizing', order: 1, msFromProfileOpen: 300 * SEC },
      { familyId: 'constant-product', level: 'deep', order: 2, msFromProfileOpen: 320 * SEC },
      { familyId: 'array-index', level: 'deep', order: 3, msFromProfileOpen: 330 * SEC },
    ];
    const insights = buildInsights(build(base, { prizeChoices }));
    expect(byKind(insights, 'prize-direction')).toMatchObject({ variant: 'deepen', evidence: { near: 3, far: 0 } });
    expect(byKind(insights, 'prize-pace')).toMatchObject({ variant: 'deliberate' });
    expect(byKind(insights, 'prize-pace')!.text).toContain('כ-5 דקות');
  });

  test('opts.prizeChoices גובר על result.prizeChoices', () => {
    const stored: PrizeChoice[] = [{ familyId: 'modulo', level: 'deep', order: 1, msFromProfileOpen: 60 * SEC }];
    const fresh: PrizeChoice[] = [{ familyId: 'constant-product', level: 'deep', order: 1, msFromProfileOpen: 60 * SEC }];
    const insights = buildInsights(build(base, { prizeChoices: stored }), { prizeChoices: fresh });
    expect(byKind(insights, 'prize-direction')!.variant).toBe('deepen');
  });
});

describe('6. אותות נוספים', () => {
  test('מרחק בין פתרונות: ארבעה פתרונות מתמטיים — צעדים קטנים', () => {
    const r = build(fourSolutions([
      ['constant-sum', 'direct'], ['constant-product', 'deep'], ['modulo', 'deep'], ['digit-sum', 'creative'],
    ]));
    const s = byKind(buildInsights(r), 'step-distance')!;
    expect(s.variant).toBe('near');
    expect(s.evidence.distances).toEqual([0, 0, 0]);
    expect(s.strength).toBeGreaterThanOrEqual(0.6);
  });

  test('מרחק בין פתרונות: קבוצה אחרת ורעיון אחר בכל צעד — קפיצות רחוקות', () => {
    const r = build(fourSolutions([
      ['constant-sum', 'direct'], ['mapping', 'direct'], ['binary-digit-flip', 'creative'], ['modulo', 'deep'],
    ]));
    const s = byKind(buildInsights(r), 'step-distance')!;
    expect(s.variant).toBe('far');
    expect(s.evidence.distances).toEqual([2, 2, 2]);
  });

  test('שקילות נסתרת: שני פתרונות שקולים בסתר', () => {
    const r = build([
      { slot: 0, code: 'x => 12 - x', verdict: accepted('constant-sum', 'direct'), ms: 20 * SEC },
      { slot: 1, code: 'digits(30 - x)', verdict: accepted('digit-sum', 'creative', 0), ms: 60 * SEC },
      { slot: 2, code: 'x => x ^ 2', verdict: accepted('xor-bits', 'deep'), ms: 30 * SEC },
      { slot: 3, code: 'flip', verdict: accepted('binary-digit-flip', 'creative', 2), ms: 80 * SEC },
    ]);
    const e = byKind(buildInsights(r), 'hidden-equivalence')!;
    expect(e.variant).toBe('multiple');
    expect(e.evidence).toEqual({ count: 2, slots: [2, 4] });
    expect(e.text).toContain('2 מהפתרונות שלך שקולים בסתר');
  });

  test('בדיקה מוקדמת: ניסיון ראשון לא עובד בתוך שניות, בשתי משבצות', () => {
    const r = build([
      { slot: 0, code: 'x => x', verdict: broken, ms: 4 * SEC },
      { slot: 0, code: 'x => 12 - x', verdict: accepted('constant-sum', 'direct'), ms: 40 * SEC },
      { slot: 1, code: 'x =>', verdict: syntax, ms: 6 * SEC },
      { slot: 1, code: 'x => x ^ 2', verdict: accepted('xor-bits', 'deep'), ms: 50 * SEC },
      { slot: 2, code: 'x => ({5:7, 7:5})[x]', verdict: accepted('mapping', 'direct'), ms: 30 * SEC },
    ]);
    const p = byKind(buildInsights(r), 'early-probe')!;
    expect(p.evidence).toEqual({ slots: [1, 2], withinMs: 15 * SEC });
    expect(p.strength).toBeGreaterThanOrEqual(0.6);
    expect(p.text).toContain('בדיקה מהירה');
  });

  test('מגמת קצב: כל פתרון לקח יותר זמן', () => {
    const r = build(fourSolutions(
      [['constant-sum', 'direct'], ['xor-bits', 'deep'], ['mapping', 'direct'], ['complement', 'creative']],
      [20 * SEC, 60 * SEC, 200 * SEC, 400 * SEC],
    ));
    const p = byKind(buildInsights(r), 'pace-trend')!;
    expect(p.variant).toBe('slowing');
    expect(p.text).toContain('20 שניות');
    expect(p.text).toContain('כ-7 דקות');
  });

  test('מגמת קצב: מתקצר', () => {
    const r = build(fourSolutions(
      [['constant-sum', 'direct'], ['xor-bits', 'deep'], ['mapping', 'direct'], ['complement', 'creative']],
      [300 * SEC, 120 * SEC, 60 * SEC, 30 * SEC],
    ));
    expect(byKind(buildInsights(r), 'pace-trend')!.variant).toBe('speeding');
  });
});

// ---- 7. תובנות קצב (החלטה 86) ----

describe('7א. הבשלה ברקע (החלטה 86)', () => {
  const TEXT = 'לפחות פתרון אחד הגיע מיד אחרי הפסקה. נראה שהרעיון המשיך להתבשל גם כשהמסך לא היה מולך.';
  const base = (): Step[] => [
    { slot: 0, code: 'x => 12 - x', verdict: accepted('constant-sum', 'direct'), ms: 90 * SEC },
    { slot: 1, code: 'x => x ^ 2', verdict: accepted('xor-bits', 'deep'), ms: 200 * SEC },
  ];

  test('פתרון בקוד שנשלח עם afterReturn: התובנה מוצגת בנוסח של ההחלטה', () => {
    const steps = base();
    steps[1] = { ...steps[1], afterReturn: true };
    const all = buildInsights(build(steps));
    const i = byKind(all, 'background-ripening')!;
    expect(i.id).toBe('background-ripening:after-return');
    expect(i.text).toBe(TEXT);
    expect(i.strength).toBeGreaterThanOrEqual(MIN_STRENGTH);
    expect(i.evidence.slots).toEqual([2]);
    expect(pickTopInsights(all).map((x) => x.kind)).toContain('background-ripening');
  });

  test('בלי afterReturn: אין תובנה', () => {
    expect(byKind(buildInsights(build(base())), 'background-ripening')).toBeUndefined();
  });

  test('afterReturn רק בניסיון שנפסל: אין תובנה', () => {
    const steps: Step[] = [{ slot: 0, code: 'x => x', verdict: broken, ms: 30 * SEC, afterReturn: true }, ...base()];
    expect(byKind(buildInsights(build(steps)), 'background-ripening')).toBeUndefined();
  });

  test('פתרון עם AI או במילים שנשלח עם afterReturn: אין תובנה', () => {
    const ai = base();
    ai[1] = { ...ai[1], afterReturn: true, ai: true, paste: true };
    expect(byKind(buildInsights(build(ai)), 'background-ripening')).toBeUndefined();
    const words = base();
    words[1] = { ...words[1], afterReturn: true, viaWords: true };
    expect(byKind(buildInsights(build(words)), 'background-ripening')).toBeUndefined();
  });
});

describe('7ב. פיצוח מיידי (החלטה 86)', () => {
  const TEXT = 'הכיוון הראשון היה מוכן כבר בכניסה. האינסטינקט הוביל.';
  const second: Step = { slot: 1, code: 'x => x ^ 2', verdict: accepted('xor-bits', 'deep'), ms: 200 * SEC };

  test('הפתרון הראשון בקוד, בניסיון הראשון, תוך פחות מדקה: התובנה מוצגת', () => {
    const all = buildInsights(build([
      { slot: 0, code: 'x => 12 - x', verdict: accepted('constant-sum', 'direct'), ms: 40 * SEC },
      second,
    ]));
    const i = byKind(all, 'instant-crack')!;
    expect(i.id).toBe('instant-crack:first-try');
    expect(i.text).toBe(TEXT);
    expect(i.strength).toBeGreaterThanOrEqual(MIN_STRENGTH);
    expect(pickTopInsights(all).map((x) => x.kind)).toContain('instant-crack');
  });

  test('דקה פעילה ומעלה: אין תובנה', () => {
    const r = build([{ slot: 0, code: 'x => 12 - x', verdict: accepted('constant-sum', 'direct'), ms: 60 * SEC }, second]);
    expect(byKind(buildInsights(r), 'instant-crack')).toBeUndefined();
  });

  test('לא בניסיון הראשון במשבצת: אין תובנה', () => {
    const r = build([
      { slot: 0, code: 'x => x', verdict: broken, ms: 10 * SEC },
      { slot: 0, code: 'x => 12 - x', verdict: accepted('constant-sum', 'direct'), ms: 40 * SEC },
      second,
    ]);
    expect(byKind(buildInsights(r), 'instant-crack')).toBeUndefined();
  });

  test('ניסיון שהוחלף (withdrawn) לא נספר כניסיון ראשון (החלטה 50)', () => {
    const r = build([
      { slot: 0, code: 'pasted', verdict: { kind: 'withdrawn', message: '' }, ms: 5 * SEC },
      { slot: 0, code: 'x => 12 - x', verdict: accepted('constant-sum', 'direct'), ms: 40 * SEC },
      second,
    ]);
    expect(byKind(buildInsights(r), 'instant-crack')).toBeDefined();
  });

  test('פתרון ראשון עם AI או במילים: הפתרון הבא בקוד הוא הראשון, ואם הוא איטי אין תובנה', () => {
    const third: Step = { slot: 2, code: 'x => 35 / x', verdict: accepted('constant-product', 'deep'), ms: 300 * SEC };
    const ai = build([
      { slot: 0, code: 'x => 12 - x', verdict: accepted('constant-sum', 'direct'), ms: 20 * SEC, ai: true, paste: true },
      second, third,
    ]);
    expect(byKind(buildInsights(ai), 'instant-crack')).toBeUndefined();
    const words = build([
      { slot: 0, code: 'x => 12 - x', verdict: accepted('constant-sum', 'direct'), ms: 20 * SEC, viaWords: true },
      second, third,
    ]);
    expect(byKind(buildInsights(words), 'instant-crack')).toBeUndefined();
  });

  test('לא דוחקת תובנה חזקה יותר: עוצמה נמוכה מתובנת מסלול ברורה', () => {
    const r = build(fourSolutions([
      ['constant-sum', 'direct'], ['xor-bits', 'deep'], ['complement', 'creative'], ['constant-product', 'generalizing'],
    ]));
    const all = buildInsights(r);
    expect(byKind(all, 'instant-crack')!.strength).toBeLessThan(byKind(all, 'trajectory')!.strength);
    expect(byKind(all, 'instant-crack')!.strength).toBeLessThan(0.6);
  });
});

// ---- בחירה ----

describe('pickTopInsights', () => {
  const insight = (kind: InsightKind, variant: string, strength: number): Insight =>
    ({ id: `${kind}:${variant}`, kind, variant, strength, text: '', evidence: {} });

  test('ממיינת לפי עוצמה, אחת מכל סוג, מסננת חלשות ומגבילה', () => {
    const list = [
      insight('trajectory', 'steady', 0.5),
      insight('trajectory', 'zigzag', 0.7),
      insight('hint-use', 'guided', 0.9),
      insight('pace-trend', 'slowing', 0.2),
      insight('step-distance', 'near', 0.6),
    ];
    expect(pickTopInsights(list).map((i) => i.id)).toEqual(['hint-use:guided', 'trajectory:zigzag', 'step-distance:near']);
    expect(pickTopInsights(list, 2)).toHaveLength(2);
  });

  test('ברירת המחדל: עד 5', () => {
    const r = build([
      { slot: 0, code: 'x => x', verdict: broken, ms: 4 * SEC },
      { slot: 0, code: 'x => 12 - x', verdict: accepted('constant-sum', 'direct'), ms: 40 * SEC },
      { slot: 1, code: 'x =>', verdict: syntax, ms: 6 * SEC, hints: [] },
      { slot: 1, code: 'x => 35 / x', verdict: accepted('constant-product', 'deep', 0), ms: 90 * SEC, hints: ['bool-1'] },
      { slot: 2, code: 'x => (x + 2) % 4 + 4', verdict: accepted('modulo', 'deep'), ms: 200 * SEC, hints: ['bool-1'] },
      { slot: 3, code: 'digits', verdict: accepted('digit-sum', 'creative', 0), ms: 400 * SEC },
    ], { prizeChoices: [{ familyId: 'mapping', level: 'direct', order: 1, msFromProfileOpen: 5 * SEC }] });
    const all = buildInsights(r);
    expect(all.length).toBeGreaterThan(5);
    const top = pickTopInsights(all);
    expect(top).toHaveLength(5);
    expect(new Set(top.map((i) => i.kind)).size).toBe(5);
  });
});

// ---- מקרי קצה ----

describe('מקרי קצה: לא ממציאים אות שאין', () => {
  test('אין פתרונות ואין ניסיונות', () => {
    const r = build([]);
    expect(buildInsights(r)).toEqual([]);
    expect(pickTopInsights(buildInsights(r))).toEqual([]);
  });

  test('פתרון אחד: אין תובנות מסלול', () => {
    const r = build([{ slot: 0, code: 'x => 12 - x', verdict: accepted('constant-sum', 'deep', null), ms: 20 * SEC }]);
    expect(buildInsights(r)).toEqual([]);
  });

  test('פתרון אחד אחרי מאבק: רק סימני תהליך', () => {
    const r = build([
      { slot: 0, code: 'x => 6 + (6 - x)', verdict: broken, ms: 30 * SEC },
      { slot: 0, code: 'x => 6 + (6 - x) + 0', verdict: broken, ms: 60 * SEC },
      { slot: 0, code: 'x => 12 - x', verdict: accepted('constant-sum', 'direct'), ms: 90 * SEC },
      { slot: 1, code: 'x => x', verdict: broken, ms: 300 * SEC },
    ]);
    const kinds = buildInsights(r).map((i) => i.kind);
    for (const k of kinds) expect(['failure-response', 'hint-timing', 'early-probe']).toContain(k);
  });

  test('כל הפתרונות במילים: אין מסלול רמות ואין מגמת קצב', () => {
    const steps = fourSolutions([['constant-sum', 'direct'], ['xor-bits', 'deep'], ['mapping', 'direct'], ['complement', 'creative']])
      .map((s) => ({ ...s, viaWords: true }));
    const kinds = buildInsights(build(steps)).map((i) => i.kind);
    expect(kinds).not.toContain('trajectory');
    expect(kinds).not.toContain('pace-trend');
  });

  test('כל הפתרונות עם AI: אין שום תובנה על המסלול', () => {
    const steps = fourSolutions([['constant-sum', 'direct'], ['xor-bits', 'deep'], ['mapping', 'direct'], ['complement', 'creative']])
      .map((s) => ({ ...s, ai: true, paste: true }));
    const prizeChoices: PrizeChoice[] = [{ familyId: 'modulo', level: 'deep', order: 1, msFromProfileOpen: 5 * SEC }];
    expect(buildInsights(build(steps), { prizeChoices })).toEqual([]);
  });

  test('prizeChoices חסר בתוצאה ישנה: אין תובנות פרס, ואין קריסה', () => {
    const r = build(fourSolutions([['constant-sum', 'direct'], ['xor-bits', 'deep'], ['mapping', 'direct']]));
    const legacy = { ...r, prizeChoices: undefined } as unknown as ChallengeResult;
    const kinds = buildInsights(legacy).map((i) => i.kind);
    expect(kinds).not.toContain('prize-direction');
    expect(kinds).not.toContain('prize-pace');
  });

  test('עוצמה תמיד בין 0 ל-1', () => {
    const r = build([
      { slot: 0, code: 'a', verdict: broken, ms: 1 },
      { slot: 0, code: 'b', verdict: accepted('constant-sum', 'direct'), ms: 2 },
      { slot: 1, code: 'c', verdict: accepted('xor-bits', 'generalizing', 0), ms: 900 * SEC },
      { slot: 2, code: 'd', verdict: accepted('mapping', 'direct', 1), ms: 1 },
      { slot: 3, code: 'e', verdict: accepted('complement', 'generalizing', 2), ms: 9000 * SEC },
    ]);
    for (const i of buildInsights(r)) {
      expect(i.strength).toBeGreaterThanOrEqual(0);
      expect(i.strength).toBeLessThanOrEqual(1);
    }
  });
});

// ---- פרטיות ונוסח ----

describe('פרטיות ונוסח', () => {
  const r = build([
    { slot: 0, code: 'x => SECRET_A - x', verdict: broken, ms: 4 * SEC },
    { slot: 0, code: 'x => 12 - x', verdict: accepted('constant-sum', 'direct'), ms: 40 * SEC },
    { slot: 1, code: 'x => SECRET_B ^ x', verdict: similar('constant-sum', 'deep'), ms: 10 * SEC, hints: ['bool-1'] },
    { slot: 1, code: 'x => x ^ 2', verdict: accepted('xor-bits', 'deep', 0), ms: 90 * SEC, hints: ['bool-1'] },
    { slot: 2, code: 'x => ({5:7, 7:5})[x]', verdict: accepted('mapping', 'direct'), ms: 200 * SEC, viaWords: true },
  ]);

  test('אין קוד ואין טקסט חופשי של המשתמש בתובנות', () => {
    const json = JSON.stringify(buildInsights(r));
    expect(json).not.toContain('SECRET');
    expect(json).not.toContain('=>');
    expect(json).not.toContain('הסבר במילים');
  });

  const PICTOGRAPHIC = /\p{Extended_Pictographic}/u;

  test('אין תו Extended_Pictographic בנוסח ובקבצי המקור', () => {
    expect(TEXTS_SOURCE).not.toMatch(PICTOGRAPHIC);
    expect(LOGIC_SOURCE).not.toMatch(PICTOGRAPHIC);
    for (const i of buildInsights(r)) expect(i.text).not.toMatch(PICTOGRAPHIC);
  });

  test('כל וריאציה בנוסח: בלי אימוג\'י, בלי מקף ארוך, ומסתיימת בנקודה', () => {
    const levels: LevelId[] = ['direct', 'generalizing'];
    const all: string[] = [];
    const walk = (node: unknown): void => {
      if (typeof node === 'function') all.push((node as (...a: unknown[]) => string)(...levels, 3, 4));
      else if (node && typeof node === 'object') Object.values(node).forEach(walk);
    };
    walk(INSIGHT_TEXTS);
    expect(all.length).toBeGreaterThanOrEqual(30);
    for (const text of all) {
      expect(text).not.toMatch(PICTOGRAPHIC);
      expect(text).not.toContain('—');
      expect(text.trim().endsWith('.')).toBe(true);
    }
  });

  test('לכל סוג תובנה יש לפחות שתי וריאציות (חוץ מתובנות הקצב, שלהן נוסח אחד בהחלטה 86)', () => {
    const singleWording = new Set(['backgroundRipening', 'instantCrack']);
    for (const [key, group] of Object.entries(INSIGHT_TEXTS)) {
      if (singleWording.has(key)) continue;
      const count = (node: unknown): number =>
        typeof node === 'function' ? 1 : Object.values(node as object).reduce((s: number, n) => s + count(n), 0);
      expect(count(group)).toBeGreaterThanOrEqual(2);
    }
  });
});
