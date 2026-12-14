import { analyze, type Verdict } from '../engine/analyze';
import { syncExecutor } from '../engine/execute';
import { FAMILIES } from '../engine/families';
import {
  createChallenge, finishChallenge, previousForEngine, recordAttempt, withPrizeChoices, type ChallengeState,
  type PrizeChoice,
} from '../challenge/state';
import {
  PRIZE_CARDS, isOpened, keysLeft, openPrize, prizeCardsFor, prizeKeys,
} from './prizes';

async function attempt(state: ChallengeState, slot: number, code: string, now: number, extra = {}) {
  const verdict: Verdict = await analyze(code, previousForEngine(state), syncExecutor);
  return recordAttempt(state, { slot, code, verdict, paste: false, inhumanSpeed: false, ...extra }, now);
}

const card = (id: string) => PRIZE_CARDS.find((c) => c.id === id)!;

describe('החלטה 69: הכרטיסים — כל הטבלה של החלטה 11', () => {
  test('כרטיס לכל תא בטבלה, בלי פורץ דרך', () => {
    const cells = FAMILIES.filter((f) => !f.isBreakthrough).flatMap((f) => Object.keys(f.examples).map((l) => `${f.id}/${l}`));
    expect(PRIZE_CARDS.map((c) => c.id).sort()).toEqual(cells.sort());
    expect(PRIZE_CARDS).toHaveLength(17);
  });

  test.each(PRIZE_CARDS.map((c) => [c.id, c] as const))('%s: הקוד רץ ומסווג למשפחה ולרמה של הכרטיס', async (_id, c) => {
    const v = await analyze(c.code, [], syncExecutor);
    expect(v).toMatchObject({ kind: 'accepted', family: c.family, level: c.level });
  });

  test('לכל כרטיס רמז של 2–4 מילים שלא מגלה את הקוד, והסבר של משפט אחד', () => {
    for (const c of PRIZE_CARDS) {
      const words = c.hint.split(/\s+/).filter(Boolean);
      expect(words.length, c.hint).toBeGreaterThanOrEqual(2);
      expect(words.length, c.hint).toBeLessThanOrEqual(4);
      expect(c.code.replace(/^x => /, '')).not.toContain(c.hint);
      expect(c.hint).not.toMatch(/[=^%~]|replace|Math|Set/);
      expect(c.explain.trim().endsWith('.')).toBe(true);
      expect(c.idea).not.toBe('');
    }
    expect(new Set(PRIZE_CARDS.map((c) => c.hint)).size).toBe(PRIZE_CARDS.length);
  });
});

describe('החלטה 69: מפתחות', () => {
  test('מפתח לכל פתרון שהתקבל, כולל במילים ובעבודה עם AI', async () => {
    let s = createChallenge('n', 0);
    s = await attempt(s, 0, 'x => 12 - x', 1000);
    s = await attempt(s, 1, 'x => x ^ 2', 2000, { viaWords: true, words: 'xor עם 2' });
    s = await attempt(s, 2, 'x => ({5: 7, 7: 5})[x]', 3000, { paste: true, declared: 'ai' });
    const result = finishChallenge(s, 4000);
    expect(result.solutions).toHaveLength(3);
    expect(prizeKeys(result.solutions)).toBe(3);
  });

  test('בלי פתרונות — מפתח אחד', () => {
    const result = finishChallenge(createChallenge('n', 0), 1000);
    expect(prizeKeys(result.solutions)).toBe(1);
    expect(prizeCardsFor(result.solutions)).toHaveLength(17);
  });

  test('אי אפשר לפתוח יותר כרטיסים מהמפתחות, ולא את אותו כרטיס פעמיים', () => {
    let choices: readonly PrizeChoice[] = [];
    choices = openPrize(choices, card('modulo/deep'), 2, 1000);
    const same = openPrize(choices, card('modulo/deep'), 2, 1500);
    expect(same).toBe(choices);
    choices = openPrize(choices, card('mapping/direct'), 2, 2000);
    expect(keysLeft(2, choices)).toBe(0);
    const over = openPrize(choices, card('xor-bits/deep'), 2, 3000);
    expect(over).toBe(choices);
    expect(choices).toHaveLength(2);
    expect(isOpened(card('xor-bits/deep'), choices)).toBe(false);
  });

  test('כרטיסים שהמשתמש כבר מצא (משפחה ורמה) לא מוצגים', async () => {
    let s = createChallenge('n', 0);
    s = await attempt(s, 0, 'x => 12 - x', 1000);
    s = await attempt(s, 1, 'x => (~x & 7) | 5', 2000);
    const ids = prizeCardsFor(finishChallenge(s, 3000).solutions).map((c) => c.id);
    expect(ids).not.toContain('constant-sum/direct');
    expect(ids).not.toContain('xor-bits/creative');
    // אותה משפחה ברמה אחרת — עדיין כרטיס
    expect(ids).toContain('constant-sum/deep');
    expect(ids).toContain('xor-bits/deep');
    expect(ids).toHaveLength(15);
  });
});

describe('החלטות 34, 69: הבחירות נשמרות', () => {
  test('סדר, משפחה, רמה וזמן מפתיחת הפרופיל — ב-ChallengeResult.prizeChoices', async () => {
    let s = createChallenge('n', 0);
    s = await attempt(s, 0, 'x => 12 - x', 1000);
    s = await attempt(s, 1, 'x => 35 / x', 2000);
    const result = finishChallenge(s, 3000);
    expect(result.prizeChoices).toEqual([]);

    const keys = prizeKeys(result.solutions);
    let choices = openPrize(result.prizeChoices, card('binary-digit-flip/creative'), keys, 4200);
    choices = openPrize(choices, card('complement/generalizing'), keys, 9100);
    const saved = withPrizeChoices(result, choices);
    expect(saved.prizeChoices).toEqual([
      { familyId: 'binary-digit-flip', level: 'creative', order: 1, msFromProfileOpen: 4200 },
      { familyId: 'complement', level: 'generalizing', order: 2, msFromProfileOpen: 9100 },
    ]);
    // התוצאה המקורית לא השתנתה
    expect(result.prizeChoices).toEqual([]);
  });
});
