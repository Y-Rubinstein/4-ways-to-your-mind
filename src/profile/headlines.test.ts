import { analyze } from '../engine/analyze';
import { syncExecutor } from '../engine/execute';
import {
  createChallenge, finishChallenge, previousForEngine, recordAttempt, revealHint, type ChallengeState,
} from '../challenge/state';
import { HEADLINE_TEMPLATES, headlineTemplate, summaryHeadline } from './headlines';
import { buildProfile } from './profile';

const SEC = 1000;

async function attempt(state: ChallengeState, slot: number, code: string, now: number, extra = {}) {
  const verdict = await analyze(code, previousForEngine(state), syncExecutor);
  return recordAttempt(state, { slot, code, verdict, paste: false, inhumanSpeed: false, ...extra }, now);
}

/** מסלולים מייצגים: לכל אחד — התבנית הצפויה. */
const PATHS: Record<string, () => Promise<ChallengeState>> = {
  // מהיר: ארבע דרכים, כל אחת בניסיון הראשון ותוך דקה, בלי העברת רעיון
  quick: async () => {
    let s = createChallenge('n', 0);
    s = await attempt(s, 0, 'x => 12 - x', 20 * SEC);
    s = await attempt(s, 1, 'x => ({5:7, 7:5})[x]', 50 * SEC);
    s = await attempt(s, 2, 'x => (x + 2) % 4 + 4', 80 * SEC);
    s = await attempt(s, 3, 'x => Math.abs(x - 12)', 110 * SEC);
    return s;
  },
  // מעביר רעיון: אותו רעיון (קבוע הזוג) בחשבון ובביטים
  transfer: async () => {
    let s = createChallenge('n', 0);
    s = await attempt(s, 0, 'x => 12 - x', 20 * SEC);
    s = await attempt(s, 1, 'x => 35 / x', 50 * SEC);
    s = await attempt(s, 2, 'x => x ^ 2', 80 * SEC);
    s = await attempt(s, 3, 'x => ({5:7, 7:5})[x]', 110 * SEC);
    return s;
  },
  // מתעקש: שלושה פסולים לפני הפתרון
  persistent: async () => {
    let s = createChallenge('n', 0);
    s = revealHint(s, 0);
    s = await attempt(s, 0, 'x => 12 - x', 20 * SEC);
    s = await attempt(s, 1, 'x => x', 30 * SEC);
    s = await attempt(s, 1, 'x => x + 1', 40 * SEC);
    s = await attempt(s, 1, 'x => x + 2', 50 * SEC);
    s = await attempt(s, 1, 'x => ({5:7, 7:5})[x]', 60 * SEC);
    s = await attempt(s, 2, 'x => (x + 2) % 4 + 4', 70 * SEC);
    s = await attempt(s, 3, 'x => Math.abs(x - 12)', 80 * SEC);
    return s;
  },
  breakthrough: async () => {
    let s = createChallenge('n', 0);
    s = await attempt(s, 0, 'x => "-----7-5".indexOf(x)', 20 * SEC);
    s = await attempt(s, 1, 'x => 12 - x', 50 * SEC);
    return s;
  },
  'some-ai': async () => {
    let s = createChallenge('n', 0);
    s = await attempt(s, 0, 'x => 12 - x', 20 * SEC);
    s = await attempt(s, 1, 'x => x ^ 2', 50 * SEC, { paste: true, declared: 'ai' });
    return s;
  },
  conductor: async () => {
    let s = createChallenge('n', 0);
    s = await attempt(s, 0, 'x => 12 - x', 20 * SEC, { paste: true, declared: 'ai' });
    return s;
  },
  'some-words': async () => {
    let s = createChallenge('n', 0);
    s = await attempt(s, 0, 'x => 12 - x', 20 * SEC);
    s = await attempt(s, 1, 'x => x ^ 2', 50 * SEC, { viaWords: true, words: 'xor עם 2' });
    return s;
  },
  'stopped-own': async () => {
    let s = createChallenge('n', 0);
    s = await attempt(s, 0, 'x => ({5:7, 7:5})[x]', 200 * SEC);
    s = await attempt(s, 1, 'x => "57".replace(x, "")', 400 * SEC);
    return s;
  },
  tried: async () => {
    let s = createChallenge('n', 0);
    s = await attempt(s, 0, 'x => x', 20 * SEC);
    s = await attempt(s, 0, 'x => x + 1', 30 * SEC);
    return s;
  },
  blank: async () => createChallenge('n', 0),
};

describe('החלטה 70: כותרת סיכום מתבניות', () => {
  test('לפחות 12 תבניות, כל אחת עם מזהה אחר', () => {
    expect(HEADLINE_TEMPLATES.length).toBeGreaterThanOrEqual(12);
    expect(new Set(HEADLINE_TEMPLATES.map((t) => t.id)).size).toBe(HEADLINE_TEMPLATES.length);
  });

  test.each(Object.keys(PATHS))('מסלול "%s" מקבל את התבנית שלו', async (id) => {
    const state = await PATHS[id]();
    const p = buildProfile(finishChallenge(state, 500 * SEC));
    expect(headlineTemplate(p).id).toBe(id);
  });

  test('מסלולים שונים, כותרות שונות; משפט אחד בלי אימוג\'י ובלי מקף ארוך', async () => {
    const lines = await Promise.all(
      Object.values(PATHS).map(async (run) => summaryHeadline(buildProfile(finishChallenge(await run(), 500 * SEC)))),
    );
    expect(new Set(lines).size).toBe(lines.length);
    for (const line of lines) {
      expect(line).not.toMatch(/\p{Extended_Pictographic}/u);
      expect(line).not.toContain('—');
      expect(line).not.toContain('undefined');
      expect(line.endsWith('.')).toBe(true);
      expect(line.split(/[.!?]\s/).length).toBe(1);
    }
  });

  test('מעביר רעיון: "חשיבה מתמטית שהתגלגלה לביטים: רעיון אחד, שלושה כלים."', async () => {
    const p = buildProfile(finishChallenge(await PATHS.transfer(), 500 * SEC));
    expect(summaryHeadline(p)).toBe('חשיבה מתמטית שהתגלגלה לביטים: רעיון אחד, שלושה כלים.');
  });

  test('עצר אחרי שתי דרכים בלי רמז: "...שתי דרכים, ושתיהן שלך לגמרי."', async () => {
    const p = buildProfile(finishChallenge(await PATHS['stopped-own'](), 500 * SEC));
    expect(summaryHeadline(p)).toBe('חשיבה מבנית שיודעת מתי לעצור: שתי דרכים, ושתיהן שלך לגמרי.');
  });

  test('הנושא לפי הפתרון הראשון שאינו AI: פורץ דרך ואחריו חשבון — "חשיבה מחוץ למפה"', async () => {
    let s = createChallenge('n', 0);
    s = await attempt(s, 0, 'x => "-----7-5".indexOf(x)', 20 * SEC);
    s = await attempt(s, 1, 'x => 12 - x', 50 * SEC);
    s = await attempt(s, 2, 'x => x ^ 2', 80 * SEC, { viaWords: true, words: 'xor עם 2' });
    const p = buildProfile(finishChallenge(s, 500 * SEC));
    expect(p.archetype).toBe('mathematician'); // הארכיטיפ נשאר לפי פתרון הליבה הראשון (החלטה 42)
    expect(summaryHeadline(p)).toBe('חשיבה מחוץ למפה שמדברת עברית: שלוש דרכים, אחת מהן במילים.');
  });

  test('הנושא מדלג על פתרון AI: AI ואחריו ביטים — "חשיבה בינארית"', async () => {
    let s = createChallenge('n', 0);
    s = await attempt(s, 0, 'x => 12 - x', 20 * SEC, { paste: true, declared: 'ai' });
    s = await attempt(s, 1, 'x => x ^ 2', 50 * SEC);
    const p = buildProfile(finishChallenge(s, 500 * SEC));
    expect(summaryHeadline(p)).toMatch(/^חשיבה בינארית /);
  });

  test('כל תבנית מייצרת משפט תקין גם על פרופיל אמיתי (בלי undefined)', async () => {
    const p = buildProfile(finishChallenge(await PATHS.transfer(), 500 * SEC));
    for (const t of HEADLINE_TEMPLATES) {
      const line = t.text(p);
      expect(line, t.id).not.toContain('undefined');
      expect(line.trim().length, t.id).toBeGreaterThan(10);
    }
  });
});
