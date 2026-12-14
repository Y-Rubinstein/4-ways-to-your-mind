import { analyze, type Verdict } from '../engine/analyze';
import { syncExecutor } from '../engine/execute';
import {
  NUDGE_MS, activeSlot, checkNudge, createChallenge, dismissNudge, finishChallenge, selfWrittenCode, previousForEngine,
  recordAttempt, recordReturn, revealHint, triedGroups, withdrawnVerdict, type ChallengeState,
  AFTER_RETURN_MS, LONG_ABSENCE_MS, recordEngineError, isRepeatedEngineError,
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
    const next = recordAttempt(s, { slot: 2, code: 'x', verdict: withdrawnVerdict(), paste: true, inhumanSpeed: false }, 10);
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
    s = recordAttempt(s, { slot: 0, code: 'x=>12-x', verdict: withdrawnVerdict(), paste: true, inhumanSpeed: false }, 6000);
    s = await attempt(s, 0, 'x => 12 - x', 9000);
    s = await attempt(s, 1, 'x => 6 + (6 - x)', 12000);

    expect(s.history).toHaveLength(4);
    expect(s.history[0]).toMatchObject({
      slot: 0, code: 'x => x', msFromSlotStart: 3000, msFromStart: 3000, hintsBefore: ['math-1'],
      paste: false, inhumanSpeed: false,
    });
    expect(s.history[0].verdict.kind).toBe('broken');
    expect(s.history[1]).toMatchObject({ verdict: { kind: 'withdrawn' }, paste: true });
    expect(s.history[2].verdict.kind).toBe('accepted');
    // משבצת 2 נפתחה ב-9000
    expect(s.history[3]).toMatchObject({ slot: 1, msFromSlotStart: 3000, msFromStart: 11000, hintsBefore: [] });
    expect(s.history[3].verdict.kind).toBe('similar');
    // החלטה 50: ניסיון שהוחלף לא נספר בניסיונות (בלי קנס).
    expect(s.accepted[0]).toMatchObject({ attempts: 2, msFromSlotStart: 8000, hintsBefore: ['math-1'] });
  });

  test('ChallengeResult: כינוי, פתרונות, היסטוריה, משך, רמזים, וסיום מוקדם', async () => {
    let s = createChallenge('צבי־ירוק־17', 0);
    s = await attempt(s, 0, 'x => 12 - x', 2000);
    s = revealHint(s, 1, 30000); // משבצת 2 נפתחה ב-2000
    const result = finishChallenge(s, 60000);
    expect(result).toMatchObject({
      nickname: 'צבי־ירוק־17', startedAt: 0, finishedAt: 60000, durationMs: 60000, finishedEarly: true,
    });
    expect(result.solutions).toHaveLength(1);
    expect(result.history).toHaveLength(1);
    // החלטה 79: לכל רמז גם זמן החשיפה, בזמן פעיל מפתיחת המשבצת.
    expect(result.hintsBySlot).toEqual([[], [{ id: 'bool-1', msFromSlotStart: 28000 }], [], []]);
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

describe('החלטה 50: התשובה לשאלת ההדבקה נשמרת בניסיון', () => {
  test('"כן, השתמשתי ב-AI" — aiDeclared בניסיון ובפתרון', async () => {
    const s0 = createChallenge('n', 0);
    const verdict = await analyze('x => 12 - x', [], syncExecutor);
    const s = recordAttempt(s0, { slot: 0, code: 'x => 12 - x', verdict, paste: true, inhumanSpeed: false, declared: 'ai' }, 10);
    expect(s.history[0]).toMatchObject({ aiDeclared: true, selfDeclared: false, paste: true });
    expect(s.accepted[0].aiDeclared).toBe(true);
  });

  test('"לא, כתבתי בעצמי" — selfDeclared, עם הדגלים שזוהו', async () => {
    const verdict = await analyze('x => 12 - x', [], syncExecutor);
    const s = recordAttempt(
      createChallenge('n', 0),
      { slot: 0, code: 'x => 12 - x', verdict, paste: false, inhumanSpeed: true, declared: 'self' },
      10,
    );
    expect(s.history[0]).toMatchObject({ aiDeclared: false, selfDeclared: true, inhumanSpeed: true });
    expect(s.accepted[0].aiDeclared).toBe(false);
  });

  test('selfWrittenCode: בלי ניסיונות שהוחלפו ובלי קוד שהוצהר כ-AI (סקירה, ממצא 1)', async () => {
    let s = createChallenge('n', 0);
    s = recordAttempt(s, { slot: 0, code: 'PASTED', verdict: withdrawnVerdict(), paste: true, inhumanSpeed: false }, 1);
    const broken = await analyze('x => x', [], syncExecutor);
    s = recordAttempt(s, { slot: 0, code: 'FROM_AI', verdict: broken, paste: true, inhumanSpeed: false, declared: 'ai' }, 2);
    s = recordAttempt(s, { slot: 0, code: 'MINE', verdict: broken, paste: true, inhumanSpeed: false, declared: 'self' }, 3);
    expect(selfWrittenCode(s)).toBe('MINE');
  });
});

describe('סקירה, ממצא 4: הרמזים נלקחים ברגע הלחיצה', () => {
  test('hintsBefore מהקלט גובר על הרמזים שנחשפו בינתיים', async () => {
    let s = createChallenge('n', 0);
    const verdict = await analyze('x => 12 - x', [], syncExecutor);
    s = revealHint(s, 0); // נחשף אחרי הלחיצה, בזמן הבדיקה
    s = recordAttempt(s, { slot: 0, code: 'x => 12 - x', verdict, paste: false, inhumanSpeed: false, hintsBefore: [] }, 10);
    expect(s.history[0].hintsBefore).toEqual([]);
    expect(s.accepted[0].hintsBefore).toEqual([]);
  });
});

describe('החלטה 51: ההצעה למי שנתקע', () => {
  test('אחרי 3 ניסיונות כושלים — פעם אחת, ונרשמת', async () => {
    let s = createChallenge('n', 0);
    s = await attempt(s, 0, 'x => x', 1000);
    s = await attempt(s, 0, 'x => x + 1', 2000);
    expect(checkNudge(s, 2000)).toBe(s);
    s = await attempt(s, 0, 'x => x + 2', 3000);
    s = checkNudge(s, 3000);
    expect(s.slots[0].nudge).toBe('shown');
    expect(s.nudges).toEqual([{ slot: 0, reason: 'failures', msFromSlotStart: 3000, msFromStart: 3000, dismissed: false }]);
    s = await attempt(s, 0, 'x => x + 3', 4000);
    expect(s.history[3].nudgeShown).toBe(true);
    expect(s.history[0].nudgeShown).toBe(false);
    expect(checkNudge(s, 5000).nudges).toHaveLength(1);
  });

  test('ניסיון שהוחלף לא נספר ככישלון', () => {
    let s = createChallenge('n', 0);
    for (let i = 0; i < 3; i += 1) {
      s = recordAttempt(s, { slot: 0, code: 'c', verdict: withdrawnVerdict(), paste: true, inhumanSpeed: false }, i);
    }
    expect(checkNudge(s, 10).slots[0].nudge).toBe('none');
  });

  test('אחרי 4 דקות בלי פתרון, לפי זמן הפתיחה של המשבצת', async () => {
    let s = createChallenge('n', 0);
    s = await attempt(s, 0, 'x => 12 - x', 60_000); // משבצת 2 נפתחת בדקה הראשונה
    expect(checkNudge(s, 60_000 + NUDGE_MS - 1)).toBe(s);
    s = checkNudge(s, 60_000 + NUDGE_MS);
    expect(s.slots[1].nudge).toBe('shown');
    expect(s.nudges[0]).toMatchObject({ slot: 1, reason: 'time', msFromSlotStart: NUDGE_MS });
  });

  test('סגירה: לא חוזרת, ונרשמת ב-ChallengeResult', () => {
    let s = checkNudge(createChallenge('n', 0), NUDGE_MS);
    s = dismissNudge(s, 0);
    expect(s.slots[0].nudge).toBe('dismissed');
    expect(checkNudge(s, NUDGE_MS * 2)).toBe(s);
    expect(finishChallenge(s, NUDGE_MS * 2).nudges).toEqual([
      { slot: 0, reason: 'time', msFromSlotStart: NUDGE_MS, msFromStart: NUDGE_MS, dismissed: true },
    ]);
  });
});

describe('החלטות 76, 77: זמן ברקע ופריצה אחרי הפסקה', () => {
  test('recordReturn: הזמן ברקע נזקף למשבצת הפעילה ולסך, וסופר חזרות', () => {
    let s = createChallenge('n', 0);
    s = recordReturn(s, 10_000, 5000);
    s = recordReturn(s, 600_000, 8000);
    expect(s.slots[0].msHidden).toBe(610_000);
    expect(s.slots[1].msHidden).toBe(0);
    expect(s).toMatchObject({ backgroundMs: 610_000, returns: 2, lastLongReturnAt: 8000 });
    const result = finishChallenge(s, 20_000);
    expect(result).toMatchObject({ durationMs: 20_000, backgroundMs: 610_000, returns: 2 });
    expect(result.msHiddenBySlot).toEqual([610_000, 0, 0, 0]);
    // שעון הקיר של הסיום כולל את הזמן ברקע.
    expect(result.finishedAt).toBe(630_000);
  });

  test('היעדרות קצרה לא פותחת חלון "אחרי חזרה"', async () => {
    let s = recordReturn(createChallenge('n', 0), LONG_ABSENCE_MS, 5000);
    expect(s.lastLongReturnAt).toBeNull();
    s = await attempt(s, 0, 'x => x', 6000);
    expect(s.history[0].afterReturn).toBe(false);
  });

  test('afterReturn: תוך 60 שניות פעילות מחזרה אחרי יותר מ-2 דקות, ולא אחר כך', async () => {
    let s = recordReturn(createChallenge('n', 0), LONG_ABSENCE_MS + 1, 10_000);
    s = await attempt(s, 0, 'x => x', 10_000 + AFTER_RETURN_MS);
    s = await attempt(s, 0, 'x => x + 1', 10_000 + AFTER_RETURN_MS + 1);
    expect(s.history.map((a) => a.afterReturn)).toEqual([true, false]);
  });

  test('ניסיון בלי חזרה כלל — afterReturn false', async () => {
    const s = await attempt(createChallenge('n', 0), 0, 'x => x', 1000);
    expect(s.history[0].afterReturn).toBe(false);
  });

  test('פתרון שהתקבל נושא את הזמן ברקע של המשבצת שלו', async () => {
    let s = recordReturn(createChallenge('n', 0), 30_000, 1000);
    s = await attempt(s, 0, 'x => 12 - x', 2000);
    expect(s.accepted[0].msHidden).toBe(30_000);
    expect(s.slots[1].msHidden).toBe(0);
  });

  test('createChallenge: שעון קיר נפרד מהזמן הפעיל', async () => {
    let s = createChallenge('n', 0, 1_700_000_000_000);
    expect(s).toMatchObject({ startedAt: 1_700_000_000_000, activeStart: 0 });
    s = await attempt(s, 0, 'x => x', 4000);
    expect(s.history[0]).toMatchObject({ msFromSlotStart: 4000, msFromStart: 4000 });
    expect(finishChallenge(s, 9000, 1_700_000_500_000)).toMatchObject({
      startedAt: 1_700_000_000_000, finishedAt: 1_700_000_500_000, durationMs: 9000,
    });
  });
});

describe('החלטה 79: זמן חשיפת רמז', () => {
  test('revealHint שומר מזהה וזמן מפתיחת המשבצת; בלי זמן — null', () => {
    let s = createChallenge('n', 1000);
    s = revealHint(s, 0, 13_000);
    s = revealHint(s, 0);
    expect(s.slots[0].hints).toEqual(['math-1', 'math-2']);
    expect(s.slots[0].hintReveals).toEqual([
      { id: 'math-1', msFromSlotStart: 12_000 },
      { id: 'math-2', msFromSlotStart: null },
    ]);
  });
});

describe('החלטה 80: תקלה פנימית במנוע', () => {
  test('נרשמת ב-engineErrors, לא בהיסטוריה, והמשבצת נשארת פעילה', () => {
    const s = recordEngineError(createChallenge('n', 0), { slot: 0, code: 'x => 12 - x', message: 'boom' });
    expect(s.history).toEqual([]);
    expect(s.slots[0].status).toBe('active');
    expect(s.slots[0].lastVerdict).toBeNull();
    expect(s.engineErrors).toEqual([{ slot: 0, code: 'x => 12 - x', message: 'boom' }]);
  });

  test('תקלה במשבצת שאינה פעילה לא נרשמת', () => {
    const s = createChallenge('n', 0);
    expect(recordEngineError(s, { slot: 2, code: 'x', message: 'boom' })).toBe(s);
  });

  test('אותו קוד (אחרי trim) באותה משבצת — חוזרת; קוד אחר או משבצת אחרת — לא', () => {
    const s = recordEngineError(createChallenge('n', 0), { slot: 0, code: 'x => 12 - x', message: 'boom' });
    expect(isRepeatedEngineError(s, 0, '  x => 12 - x\n')).toBe(true);
    expect(isRepeatedEngineError(s, 0, 'x => 35 / x')).toBe(false);
    expect(isRepeatedEngineError(s, 1, 'x => 12 - x')).toBe(false);
    expect(isRepeatedEngineError(createChallenge('n', 0), 0, 'x => 12 - x')).toBe(false);
  });

  test('finishChallenge מעביר את engineErrors לתוצאה', () => {
    const s = recordEngineError(createChallenge('n', 0), { slot: 0, code: 'x', message: 'boom' });
    expect(finishChallenge(s, 1000).engineErrors).toEqual([{ slot: 0, code: 'x', message: 'boom' }]);
    expect(finishChallenge(createChallenge('n', 0), 1000).engineErrors).toEqual([]);
  });
});
