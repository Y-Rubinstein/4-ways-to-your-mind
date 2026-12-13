import { analyze, type Verdict } from '../engine/analyze';
import { syncExecutor } from '../engine/execute';
import {
  activeSlot, createChallenge, finishChallenge, previousForEngine, recordAttempt, revealHint, triedGroups,
  aiVerdict, type ChallengeState,
} from './state';

async function attempt(state: ChallengeState, slot: number, code: string, now: number) {
  const verdict: Verdict = await analyze(code, previousForEngine(state), syncExecutor);
  return recordAttempt(state, { slot, code, verdict, paste: false, inhumanSpeed: false }, now);
}

describe('החלטה 1: משבצות נפתחות ברצף', () => {
  test('בהתחלה רק המשבצת הראשונה פעילה', () => {
    const s = createChallenge('ינשוף־כתום־42', 1000);
    expect(s.slots.map((x) => x.status)).toEqual(['active', 'locked', 'locked', 'locked']);
    expect(activeSlot(s)).toBe(0);
  });

  test('פתרון שהתקבל סוגר את המשבצת ופותח את הבאה בזמן הנוכחי', async () => {
    const s = await attempt(createChallenge('n', 0), 0, 'x => 12 - x', 5000);
    expect(s.slots[0].status).toBe('done');
    expect(s.slots[1]).toMatchObject({ status: 'active', openedAt: 5000 });
    expect(s.accepted).toHaveLength(1);
    expect(s.accepted[0]).toMatchObject({ slot: 0, family: 'constant-sum', group: 'math', level: 'direct', attempts: 1 });
  });

  test('ניסיון שלא התקבל משאיר את המשבצת פעילה', async () => {
    const s = await attempt(createChallenge('n', 0), 0, 'x => x', 100);
    expect(s.slots[0].status).toBe('active');
    expect(s.slots[0].lastVerdict?.kind).toBe('broken');
    expect(s.slots[1].status).toBe('locked');
  });

  test('ניסיון במשבצת נעולה מתעלם', () => {
    const s = createChallenge('n', 0);
    const next = recordAttempt(s, { slot: 2, code: 'x', verdict: aiVerdict(), paste: true, inhumanSpeed: false }, 10);
    expect(next).toBe(s);
  });

  test('אחרי ארבעה פתרונות אין משבצת פעילה', async () => {
    let s = createChallenge('n', 0);
    s = await attempt(s, 0, 'x => 12 - x', 1);
    s = await attempt(s, 1, 'x => x ^ 2', 2);
    s = await attempt(s, 2, 'x => ({5:7, 7:5})[x]', 3);
    s = await attempt(s, 3, 'x => 35 / x', 4);
    expect(s.accepted).toHaveLength(4);
    expect(activeSlot(s)).toBeNull();
  });
});

describe('החלטה 34: היסטוריית ניסיונות מלאה', () => {
  test('כל ניסיון נרשם עם משבצת, קוד, Verdict, זמנים, רמזים ודגלים', async () => {
    let s = createChallenge('n', 1000);
    s = revealHint(s, 0);
    s = await attempt(s, 0, 'x => x', 4000);
    s = recordAttempt(s, { slot: 0, code: 'x=>12-x', verdict: aiVerdict(), paste: true, inhumanSpeed: false }, 6000);
    s = await attempt(s, 0, 'x => 12 - x', 9000);
    s = await attempt(s, 1, 'x => 6 + (6 - x)', 12000);

    expect(s.history).toHaveLength(4);
    expect(s.history[0]).toMatchObject({
      slot: 0, code: 'x => x', msFromSlotStart: 3000, msFromStart: 3000, hintsBefore: ['math-1'],
      paste: false, inhumanSpeed: false,
    });
    expect(s.history[0].verdict.kind).toBe('broken');
    expect(s.history[1]).toMatchObject({ verdict: { kind: 'ai' }, paste: true });
    expect(s.history[2].verdict.kind).toBe('accepted');
    // משבצת 2 נפתחה ב-9000
    expect(s.history[3]).toMatchObject({ slot: 1, msFromSlotStart: 3000, msFromStart: 11000, hintsBefore: [] });
    expect(s.history[3].verdict.kind).toBe('similar');
    expect(s.accepted[0]).toMatchObject({ attempts: 3, msFromSlotStart: 8000, hintsBefore: ['math-1'] });
  });

  test('ChallengeResult: כינוי, פתרונות, היסטוריה, משך, רמזים, וסיום מוקדם', async () => {
    let s = createChallenge('צבי־ירוק־17', 0);
    s = await attempt(s, 0, 'x => 12 - x', 2000);
    s = revealHint(s, 1);
    const result = finishChallenge(s, 60000);
    expect(result).toMatchObject({
      nickname: 'צבי־ירוק־17', startedAt: 0, finishedAt: 60000, durationMs: 60000, finishedEarly: true,
    });
    expect(result.solutions).toHaveLength(1);
    expect(result.history).toHaveLength(1);
    expect(result.hintsBySlot).toEqual([[], ['bool-1'], [], []]);
  });

  test('ChallengeResult אחרי ארבעה פתרונות אינו סיום מוקדם', async () => {
    let s = createChallenge('n', 0);
    s = await attempt(s, 0, 'x => 12 - x', 1);
    s = await attempt(s, 1, 'x => x ^ 2', 2);
    s = await attempt(s, 2, 'x => ({5:7, 7:5})[x]', 3);
    s = await attempt(s, 3, 'x => 35 / x', 4);
    expect(finishChallenge(s, 5).finishedEarly).toBe(false);
  });
});

describe('סולם רמזים במצב', () => {
  test('עד שלושה רמזים למשבצת, והם נרשמים במשבצת הפעילה', () => {
    let s = createChallenge('n', 0);
    for (let i = 0; i < 5; i += 1) s = revealHint(s, 0);
    expect(s.slots[0].hints).toEqual(['math-1', 'math-2', 'math-3']);
  });

  test('רמז במשבצת נעולה לא נחשף', () => {
    const s = createChallenge('n', 0);
    expect(revealHint(s, 1)).toBe(s);
  });

  test('הרמז מכוון לקבוצה שעוד לא נוסתה — כולל ניסיון "דומה מדי"', async () => {
    let s = createChallenge('n', 0);
    s = await attempt(s, 0, 'x => x ^ 2', 1); // bool
    s = revealHint(s, 1);
    expect(s.slots[1].hints).toEqual(['math-1']);
    s = await attempt(s, 1, 'x => 12 - x', 2); // math
    s = await attempt(s, 2, 'x => x ^ 5 ^ 7', 3); // similar, bool
    expect(triedGroups(s)).toEqual(new Set(['bool', 'math']));
    s = revealHint(s, 2);
    expect(s.slots[2].hints).toEqual(['struct-1']);
  });
});
