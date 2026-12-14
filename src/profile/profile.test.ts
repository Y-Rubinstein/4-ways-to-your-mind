import { analyze, type Verdict } from '../engine/analyze';
import { syncExecutor } from '../engine/execute';
import {
  withdrawnVerdict, createChallenge, finishChallenge, previousForEngine, recordAttempt, recordExplanation, revealHint,
  type ChallengeState,
} from '../challenge/state';
import { buildProfile } from './profile';
import { describeProfile } from './texts';
import { buildInsights } from './insights';
import { makeResult } from '../community/fixtures';

async function attempt(state: ChallengeState, slot: number, code: string, now: number) {
  const verdict: Verdict = await analyze(code, previousForEngine(state), syncExecutor);
  return recordAttempt(state, { slot, code, verdict, paste: false, inhumanSpeed: false }, now);
}

const SEC = 1000;

describe('החלטות 12, 13: משתמש ישיר ומהיר', () => {
  async function run() {
    let s = createChallenge('ינשוף־כתום־42', 0);
    s = await attempt(s, 0, 'x => 12 - x', 20 * SEC);
    s = await attempt(s, 1, 'x => x ^ 2', 50 * SEC);
    s = await attempt(s, 2, 'x => ({5:7, 7:5})[x]', 80 * SEC);
    s = await attempt(s, 3, 'x => 35 / x', 110 * SEC);
    return buildProfile(finishChallenge(s, 120 * SEC));
  }

  test('ארכיטיפ, אינסטינקט, רוחב, רמת שיא ומסלול', async () => {
    const p = await run();
    expect(p.archetype).toBe('mathematician');
    expect(p.instinct).toEqual({ family: 'constant-sum', group: 'math', level: 'direct' });
    expect(p.breadth).toEqual({ count: 3, groups: ['math', 'bool', 'struct'] });
    expect(p.peakLevel).toBe('deep');
    expect(p.levelPath).toEqual(['direct', 'deep', 'direct', 'deep']);
  });

  test('עצמאות מלאה, קצב מהיר, קפיצה בין קבוצות, בלי ויתור', async () => {
    const p = await run();
    expect(p.independence).toEqual({ alone: 4, total: 4, creativeAlone: 0, score: 1 });
    expect(p.pace).toEqual({ quick: 4, steady: 0, struggle: 0 });
    expect(p.transitions.style).toBe('jumper');
    expect(p.transitions.groupPath).toEqual(['math', 'bool', 'struct', 'math']);
    expect(p.persistence.gaveUp).toBeNull();
    expect(p.badges).toEqual(['independent', 'transfer']);
  });

  test('התיאור בנוי מהמסלול', async () => {
    const text = describeProfile(await run()).join(' ');
    expect(text).toContain('התחלת בחשבון');
    expect(text).toContain('וחזרת לחשבון');
    expect(text).toContain('הפתרונות נחתו אצלך מהר');
    expect(text).toContain('כל הפתרונות שלך נמצאו בלי אף רמז');
  });
});

describe('החלטה 34: משתמש שהתעקש עם הרבה "דומה מדי"', () => {
  async function run() {
    let s = createChallenge('n', 0);
    s = await attempt(s, 0, 'x => 12 - x', 30 * SEC);
    s = await attempt(s, 1, 'x => 6 + (6 - x)', 60 * SEC);
    s = await attempt(s, 1, 'x => 5 + 7 - x', 90 * SEC);
    s = await attempt(s, 1, 'x => -x + 12', 120 * SEC);
    s = await attempt(s, 1, 'x => 35 / x', 300 * SEC);
    s = await attempt(s, 2, 'x => x ^ 2', 320 * SEC);
    return buildProfile(finishChallenge(s, 400 * SEC));
  }

  test('ספירת "דומה מדי", מאבק, ותג "לא מוותר"', async () => {
    const p = await run();
    expect(p.persistence.similar).toBe(3);
    expect(p.persistence.attempts).toBe(6);
    expect(p.solutions[1]).toMatchObject({ family: 'constant-product', failuresBefore: 3, pace: 'struggle' });
    expect(p.badges).toContain('persistent');
  });

  test('התעקשות בתוך קבוצה — לפי סדר הניסיונות', async () => {
    const p = await run();
    // math, math(similar) ×3, math, bool: מעבר אחד מתוך 5 צעדים.
    expect(p.transitions).toMatchObject({ style: 'digger', switches: 1, stays: 4 });
    expect(p.breadth.count).toBe(2);
  });

  test('התיאור מזכיר את החזרה לשביל מוכר ואת הוויתור', async () => {
    const p = await run();
    expect(p.persistence.gaveUp).toMatchObject({ afterSolutions: 3, slot: 3, attemptsInSlot: 0, msInSlot: 80 * SEC });
    const text = describeProfile(p).join(' ');
    expect(text).toContain('3 פעמים מצאת את עצמך בשביל שכבר הלכת בו');
    expect(text).toContain('חפרת עמוק');
    expect(text).toContain('עצרת אחרי 3 פתרונות');
  });
});

describe('החלטות 34, 36: משתמש עם רמזים', () => {
  test('פתרון אחרי רמז מול פתרון יצירתי שנמצא לבד', async () => {
    let s = createChallenge('n', 0);
    s = revealHint(s, 0); // math-1
    s = await attempt(s, 0, 'x => 12 - x', 40 * SEC);
    s = await attempt(s, 1, 'x => (~x & 7) | 5', 100 * SEC);
    const p = buildProfile(finishChallenge(s, 110 * SEC));

    expect(p.solutions[0]).toMatchObject({ aided: true, followedHint: true, hintsBefore: ['math-1'], weight: 1 });
    expect(p.solutions[1]).toMatchObject({ aided: false, level: 'creative', weight: 2 });
    expect(p.independence).toEqual({ alone: 1, total: 2, creativeAlone: 1, score: 2 / 3 });
    expect(p.persistence.hints).toBe(1);
    expect(p.badges).not.toContain('independent');
    expect(describeProfile(p)).toContain('את הפתרון היצירתי מצאת לבד, בלי רמז.');
  });

  test('רמז לכיוון אחד ופתרון מכיוון אחר', async () => {
    let s = createChallenge('n', 0);
    s = await attempt(s, 0, 'x => 12 - x', 10 * SEC);
    s = revealHint(s, 1); // bool-1: מתמטי כבר נוסה
    s = await attempt(s, 1, 'x => ({5:7, 7:5})[x]', 30 * SEC);
    const p = buildProfile(finishChallenge(s, 40 * SEC));
    expect(p.solutions[1]).toMatchObject({ aided: true, followedHint: false });
    expect(describeProfile(p)).toContain('ביקשת רמז, ובסוף הלכת לכיוון אחר לגמרי, משלך.');
  });

  test('רמז שנחשף בלי ניסיון אחריו נספר בהתמדה', async () => {
    let s = createChallenge('n', 0);
    s = revealHint(s, 0);
    s = revealHint(s, 0);
    const p = buildProfile(finishChallenge(s, 60 * SEC));
    expect(p.persistence.hints).toBe(2);
  });
});

describe('החלטות 9, 12: פורץ דרך', () => {
  test('רק פורץ דרך — ארכיטיפ "פורץ הדרך", רוחב 0, תג "פורץ דרך"', async () => {
    let s = createChallenge('n', 0);
    s = await attempt(s, 0, 'x => "-----7-5".indexOf(x)', 30 * SEC);
    const p = buildProfile(finishChallenge(s, 40 * SEC));
    expect(p.archetype).toBe('pathfinder');
    expect(p.breadth.count).toBe(0);
    expect(p.badges).toContain('breakthrough');
    expect(p.peakLevel).toBe('creative');
    expect(p.independence.creativeAlone).toBe(1);
  });

  test('פורץ דרך ואחריו חשבון — הארכיטיפ לפי קבוצת הליבה הראשונה', async () => {
    let s = createChallenge('n', 0);
    s = await attempt(s, 0, 'x => "-----7-5".indexOf(x)', 30 * SEC);
    s = await attempt(s, 1, 'x => 12 - x', 60 * SEC);
    const p = buildProfile(finishChallenge(s, 70 * SEC));
    expect(p.instinct?.group).toBe('break');
    expect(p.archetype).toBe('mathematician');
    expect(p.breadth).toEqual({ count: 1, groups: ['math'] });
    expect(describeProfile(p).join(' ')).toContain('התחלת בשטח שעוד לא מופה והגעת לחשבון');
  });
});

async function declared(state: ChallengeState, slot: number, code: string, now: number, choice: 'ai' | 'self') {
  const verdict = await analyze(code, previousForEngine(state), syncExecutor);
  return recordAttempt(state, { slot, code, verdict, paste: true, inhumanSpeed: false, declared: choice }, now);
}

describe('החלטה 50: שלוש התשובות לשאלת ההדבקה — וההשפעה על הפרופיל', () => {
  test('"אני רוצה להחליף פתרון" — בלי קנס: לא פסילה, לא מאבק, בלי תג "עבודה עם AI"', async () => {
    let s = createChallenge('n', 0);
    s = recordAttempt(s, { slot: 0, code: 'const swap = (x) => 12 - x;', verdict: withdrawnVerdict(), paste: true, inhumanSpeed: false }, 5 * SEC);
    s = await attempt(s, 0, 'x => 12 - x', 20 * SEC);
    const p = buildProfile(finishChallenge(s, 30 * SEC));
    expect(p.badges).not.toContain('ai');
    expect(p.persistence).toMatchObject({ attempts: 1, rejected: 0, withdrawn: 1 });
    expect(p.solutions[0]).toMatchObject({ failuresBefore: 0, pace: 'quick', aiDeclared: false });
  });

  test('"לא, כתבתי בעצמי" — נספר כרגיל, בלי תג "עבודה עם AI" ובלי הורדה', async () => {
    let s = createChallenge('n', 0);
    s = await declared(s, 0, '(x) => { return 12 - x; }', 20 * SEC, 'self');
    s = await attempt(s, 1, 'x => x ^ 2', 40 * SEC);
    const p = buildProfile(finishChallenge(s, 50 * SEC));
    expect(p.badges).not.toContain('ai');
    expect(p.badges).toContain('independent');
    expect(p.peakLevel).toBe('deep');
    expect(p.levelPath).toEqual(['direct', 'deep', null, null]);
    expect(p.independence).toMatchObject({ alone: 2, total: 2 });
    expect(p.ai).toEqual({ solutions: 0, declaredAttempts: 0, selfDeclared: 1 });
    expect(p.archetype).toBe('mathematician');
  });

  test('"כן, השתמשתי ב-AI" — נספר ברוחב, לא ברמה, במסלול ובעצמאות; תג "עבודה עם AI"', async () => {
    let s = createChallenge('n', 0);
    s = await declared(s, 0, 'x => (~x & 7) | 5', 20 * SEC, 'ai'); // יצירתי — לא אמור להעלות רמה
    s = await attempt(s, 1, 'x => 12 - x', 40 * SEC);
    s = await declared(s, 2, 'x => ({5:7, 7:5})[x]', 60 * SEC, 'ai');
    const p = buildProfile(finishChallenge(s, 70 * SEC));
    expect(p.breadth).toEqual({ count: 3, groups: ['bool', 'math', 'struct'] });
    expect(p.toolBreadth.count).toBe(3);
    expect(p.peakLevel).toBe('direct');
    expect(p.levelPath).toEqual(['ai', 'direct', 'ai', null]);
    expect(p.independence).toMatchObject({ alone: 1, total: 1, creativeAlone: 0 });
    expect(p.archetype).toBe('mathematician'); // לפי הפתרון הראשון שלו, לא של ה-AI
    expect(p.instinct).toMatchObject({ family: 'constant-sum' });
    expect(p.badges).toContain('ai');
    expect(p.ai).toMatchObject({ solutions: 2, declaredAttempts: 2 });
    expect(p.solutions[0]).toMatchObject({ aiDeclared: true });
    const text = describeProfile(p).join(' ');
    expect(text).toContain('2 מ-3 הדרכים הגיעו בעבודה משותפת עם AI, וזה סגנון בפני עצמו');
    expect(text).toContain('הפתרון שלך ברמה');
  });

  test('כל הפתרונות בעבודה עם AI — "המנצח"', async () => {
    let s = createChallenge('n', 0);
    s = await declared(s, 0, 'x => 12 - x', 20 * SEC, 'ai');
    s = await declared(s, 1, 'x => x ^ 2', 40 * SEC, 'ai');
    const p = buildProfile(finishChallenge(s, 50 * SEC));
    expect(p.archetype).toBe('conductor');
    expect(p.peakLevel).toBeNull();
    expect(p.independence.score).toBeNull();
    expect(p.badges).not.toContain('independent');
    expect(p.breadth.count).toBe(2);
    const text = describeProfile(p).join(' ');
    expect(text).toContain('ניצחת על התזמורת');
    expect(text).toContain('כל 2 הדרכים שלך הגיעו בעבודה משותפת עם AI');
  });
});

describe('החלטה 82: ניסיון פסול לתג "לא מוותר" ולקצב "במאבק" — בלי ניסיונות AI', () => {
  test('שלושה ניסיונות AI שנפסלו לפני פתרון שלו: לא "לא מוותר" ולא "במאבק"', async () => {
    let s = createChallenge('n', 0);
    s = await declared(s, 0, 'x => x', 5 * SEC, 'ai');
    s = await declared(s, 0, 'x => x + 1', 10 * SEC, 'ai');
    s = await declared(s, 0, 'x => x + 2', 15 * SEC, 'ai');
    s = await attempt(s, 0, 'x => 12 - x', 20 * SEC);
    const p = buildProfile(finishChallenge(s, 30 * SEC));
    expect(p.solutions[0]).toMatchObject({ failuresBefore: 0, pace: 'quick' });
    expect(p.badges).not.toContain('persistent');
    expect(p.pace.struggle).toBe(0);
  });

  test('ניסיונות AI ופסילה של המשתמש: רק הפסילה שלו נספרת', async () => {
    let s = createChallenge('n', 0);
    s = await declared(s, 0, 'x => x', 5 * SEC, 'ai');
    s = await declared(s, 0, 'x => x + 1', 10 * SEC, 'ai');
    s = await attempt(s, 0, 'x => x + 2', 15 * SEC);
    s = await attempt(s, 0, 'x => 12 - x', 20 * SEC);
    const p = buildProfile(finishChallenge(s, 30 * SEC));
    expect(p.solutions[0]).toMatchObject({ failuresBefore: 1, pace: 'steady' });
  });
});

describe('החלטה 3: תנאי מוסווה', () => {
  test('תנאי מוסווה — תג "אומץ ותעוזה" ונספר בפסילות', async () => {
    let s = createChallenge('n', 0);
    s = await attempt(s, 0, 'x => x - 5 ? 5 : 7', 10 * SEC);
    const p = buildProfile(finishChallenge(s, 20 * SEC));
    expect(p.badges).toEqual(['brave']);
    expect(p.persistence).toMatchObject({ disguised: 1, rejected: 1 });
  });
});

describe('החלטה 39: ויתור', () => {
  test('ויתור אחרי פתרון אחד — מתי ואיפה', async () => {
    let s = createChallenge('n', 0);
    s = await attempt(s, 0, 'x => 12 - x', 10 * SEC);
    s = await attempt(s, 1, 'x => x', 20 * SEC);
    s = await attempt(s, 1, 'x => x + 1', 30 * SEC);
    const p = buildProfile(finishChallenge(s, 50 * SEC));
    expect(p.persistence.gaveUp).toEqual({ afterSolutions: 1, slot: 1, attemptsInSlot: 2, hintsInSlot: 0, msInSlot: 40 * SEC });
    expect(p.persistence.rejected).toBe(2);
    expect(p.levelPath).toEqual(['direct', null, null, null]);
    expect(p.transitions.style).toBe('single');
    expect(p.badges).toEqual([]);
    expect(describeProfile(p).join(' ')).toContain('עצרת אחרי פתרון אחד (אחרי 2 ניסיונות בדרך 2)');
  });

  test('בלי אף פתרון — "הסייר", בלי מדדים ריקים שנשברים', () => {
    const p = buildProfile(finishChallenge(createChallenge('n', 0), 5 * SEC));
    expect(p.archetype).toBe('explorer');
    expect(p.instinct).toBeNull();
    expect(p.peakLevel).toBeNull();
    expect(p.independence.score).toBeNull();
    expect(p.persistence.gaveUp).toMatchObject({ afterSolutions: 0, slot: 0 });
    expect(describeProfile(p).join(' ')).toContain('עצרת לפני הפתרון הראשון');
  });
});

describe('משפחה משנית (secondaryFamily) — כשהמנוע יוסיף אותה', () => {
  test('נקראת מה-Verdict ומוצאת מהגלריה', async () => {
    let s = createChallenge('n', 0);
    const base = await analyze('x => x ^ 2', [], syncExecutor);
    const verdict = Object.assign({}, base, { secondaryFamily: 'binary-digit-flip' }) as Verdict;
    s = recordAttempt(s, { slot: 0, code: 'x => x ^ 2', verdict, paste: false, inhumanSpeed: false }, 10 * SEC);
    const p = buildProfile(finishChallenge(s, 20 * SEC));
    expect(p.solutions[0].secondaryFamily).toBe('binary-digit-flip');
  });

  test('כשהשדה חסר — null', async () => {
    const s = await attempt(createChallenge('n', 0), 0, 'x => x ^ 2', 10 * SEC);
    expect(buildProfile(finishChallenge(s, 20 * SEC)).solutions[0].secondaryFamily).toBeNull();
  });
});

describe('החלטה 46: שכבת רעיון — רוחב כלים, רוחב רעיונות והעברת רעיון', () => {
  test('שלושה כלים מאותו רעיון ועוד רעיון אחד', async () => {
    let s = createChallenge('n', 0);
    s = await attempt(s, 0, 'x => 12 - x', 10 * SEC);
    s = await attempt(s, 1, 'x => 35 / x', 20 * SEC);
    s = await attempt(s, 2, 'x => x ^ 2', 30 * SEC);
    s = await attempt(s, 3, 'x => ({5:7, 7:5})[x]', 40 * SEC);
    const p = buildProfile(finishChallenge(s, 50 * SEC));
    expect(p.toolBreadth.count).toBe(4);
    expect(p.ideaBreadth).toEqual({ count: 2, ideas: ['pair-constant', 'lookup'] });
    expect(p.ideaTransfers).toEqual([
      { idea: 'pair-constant', families: ['constant-sum', 'constant-product', 'xor-bits'] },
    ]);
    expect(p.badges).toContain('transfer');
    expect(describeProfile(p).join(' ')).toContain('לקחת רעיון אחד, להוציא את x מתוך קבוע שבנוי משני המספרים, והלבשת אותו על שלושה כלים שונים');
  });

  test('בלי העברה כשכל פתרון מרעיון אחר', async () => {
    let s = createChallenge('n', 0);
    s = await attempt(s, 0, 'x => 12 - x', 10 * SEC);
    s = await attempt(s, 1, 'x => ({5:7, 7:5})[x]', 20 * SEC);
    const p = buildProfile(finishChallenge(s, 30 * SEC));
    expect(p.ideaTransfers).toEqual([]);
    expect(p.badges).not.toContain('transfer');
    expect(p.ideaBreadth.count).toBe(2);
  });
});

describe('החלטות 47–49: פתרונות במילים והסברים', () => {
  async function wordsAttempt(state: ChallengeState, slot: number, code: string, now: number, filled = {}) {
    const verdict = await analyze(code, previousForEngine(state), syncExecutor);
    return recordAttempt(
      state,
      { slot, code, verdict, paste: false, inhumanSpeed: false, viaWords: true, words: 'הסבר', wordsParams: { extracted: {}, filled } },
      now,
    );
  }

  test('פתרון במילים נספר ברוחב, לא ברמה ולא בעצמאות', async () => {
    let s = createChallenge('n', 0);
    s = await wordsAttempt(s, 0, 'x => [0, 1, 2, 3, 4, 7, 6, 5][x]', 30 * SEC, { a: 7, b: 5 });
    s = await attempt(s, 1, 'x => 12 - x', 60 * SEC);
    const p = buildProfile(finishChallenge(s, 70 * SEC));
    expect(p.breadth.count).toBe(2);
    expect(p.toolBreadth.count).toBe(2);
    expect(p.levelPath).toEqual(['words', 'direct', null, null]);
    expect(p.peakLevel).toBe('direct');
    expect(p.independence).toMatchObject({ alone: 1, total: 1 });
    expect(p.wordsCount).toBe(1);
    expect(p.solutions[0]).toMatchObject({ viaWords: true, wordsMode: 'skeleton' });
    expect(describeProfile(p).join(' ')).toContain('רעיון אחד שלך הגיע במילים ולא בקוד (את המספרים השלמת בעצמך בשלד)');
  });

  test('כיוון נכון ומספרים שגויים — wrong-params, ומשפט מכבד', async () => {
    let s = createChallenge('n', 0);
    s = await wordsAttempt(s, 0, 'x => 10 - x', 30 * SEC);
    const p = buildProfile(finishChallenge(s, 40 * SEC));
    expect(p.wordsWrongParams).toBe(1);
    expect(p.wordsCount).toBe(0);
    expect(describeProfile(p).join(' ')).toContain('הכיוון היה נכון והמספרים עוד לא');
  });

  test('הסבר שלא הפך לפתרון מופיע ב"רעיונות שלא הגיעו לקוד"', () => {
    let s = createChallenge('n', 0);
    s = recordExplanation(s, 0, '  משהו עם הסדר של המספרים  ', 10 * SEC);
    const p = buildProfile(finishChallenge(s, 20 * SEC));
    expect(p.explanations).toEqual([{ slot: 0, text: 'משהו עם הסדר של המספרים' }]);
  });
});

describe('החלטה 80: תקלה פנימית במנוע אינה ניסיון', () => {
  test('engineErrors לא משנה את הפרופיל ואת התובנות', () => {
    const clean = makeResult();
    const withErrors = makeResult({
      engineErrors: [{ slot: 0, code: 'x => 12 - x', message: 'boom' }, { slot: 3, code: 'x => 1', message: 'boom' }],
    });
    expect(buildProfile(withErrors)).toEqual(buildProfile(clean));
    expect(buildInsights(withErrors)).toEqual(buildInsights(clean));
  });
});
