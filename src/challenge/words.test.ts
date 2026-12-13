import { analyze } from '../engine/analyze';
import { syncExecutor } from '../engine/execute';
import { describeVerdict } from './feedback';
import {
  createChallenge, finishChallenge, previousForEngine, recordAttempt, recordExplanation, wordSlotsUsed,
  type ChallengeState,
} from './state';
import { buildCode, extractParams, isComplete, skeletonParts, templateFor } from './templates';
import { UI_TEXTS } from './texts';
import { extractNumbers, matchWords, normalizeWord, tokenize, variants } from './words';

describe('החלטה 47: נרמול', () => {
  test('אותיות סופיות, ניקוד ופיסוק', () => {
    expect(normalizeWord('סכום')).toBe('סכומ');
    expect(normalizeWord('מַפְתֵּחַ,')).toBe('מפתח');
    expect(tokenize('חמש ל־7, ושבע-ל-5!')).toEqual(['חמש', 'ל', '7', 'ושבע', 'ל', '5']);
  });

  test('ו\' החיבור, ה\' הידיעה ו-ב/ל/מ בתחילת מילה', () => {
    expect(variants(normalizeWord('והמערך'))).toEqual(['והמערכ', 'המערכ', 'מערכ']);
    expect(variants(normalizeWord('בטבלה'))).toContain('טבלה');
    expect(variants('שש')).toEqual(['שש']);
  });
});

describe('החלטה 47: מועמדים', () => {
  test('מילה מזוהה — משפחה מועמדת', () => {
    expect(matchWords('12 פחות המספר')[0]).toBe('constant-sum');
    expect(matchWords('שומרים את זה בטבלה של זוגות')[0]).toBe('mapping');
    expect(matchWords('משתמשים בשארית, כלומר מודולו של החלוקה')).toEqual(['modulo', 'constant-product']);
    // בשוויון — לפי סדר families.ts
    expect(matchWords('משתמשים בשארית של החלוקה')).toEqual(['constant-product', 'modulo']);
  });

  test('עד 2 מועמדים', () => {
    expect(matchWords('חיבור כפל שארית ביטים מערך').length).toBe(2);
  });

  test('אין התאמה, או פחות משלוש מילים — אין מועמדים', () => {
    expect(matchWords('משהו עם הסדר של המספרים')).toEqual([]);
    expect(matchWords('מערך')).toEqual([]);
    expect(matchWords('')).toEqual([]);
  });
});

describe('החלטה 49: מספרים בעברית', () => {
  test('ספרות ומילים, עם ו\' החיבור ותחיליות', () => {
    expect(extractNumbers('12 פחות המספר')).toEqual([12]);
    expect(extractNumbers('שתיים־עשרה פחות x')).toEqual([12]);
    expect(extractNumbers('שלושים וחמש חלקי המספר')).toEqual([35]);
    expect(extractNumbers('אפס, שבע, מאה')).toEqual([0, 7, 100]);
    expect(extractNumbers('עשר ועוד עשרה')).toEqual([10, 10]);
    expect(extractNumbers('חמש הופך לשבע ושבע הופך לחמש')).toEqual([5, 7, 7, 5]);
    expect(extractNumbers('במקום ה-5 יש 7')).toEqual([5, 7]);
    expect(extractNumbers('שלוש עשרה ועשרים')).toEqual([13, 20]);
  });
});

describe('החלטה 49: תבניות ופרמטרים', () => {
  test('constant-sum: "12 פחות המספר" — k=12', () => {
    const t = templateFor('constant-sum')!;
    expect(extractParams(t, '12 פחות המספר')).toEqual({ k: 12 });
    expect(buildCode(t, { k: 12 })).toBe('x => 12 - x');
  });

  test('5 ו-7 הם הקלט עצמו, ולא הפרמטר', () => {
    const t = templateFor('constant-sum')!;
    expect(extractParams(t, 'מחסירים את 5 או 7 מ-12')).toEqual({ k: 12 });
    expect(extractParams(t, 'מחסירים את המספר מקבוע כלשהו')).toEqual({});
  });

  test('modulo: שלושה מספרים לפי הסדר', () => {
    expect(extractParams(templateFor('modulo')!, 'מוסיפים 2, שארית מ-4 ועוד 4')).toEqual({ a: 2, m: 4, b: 4 });
  });

  test('מיפוי ומערך: זוגות "5 ל-7"', () => {
    const t = templateFor('mapping')!;
    expect(extractParams(t, 'במקום 5 יש 7 ובמקום 7 יש 5')).toEqual({ a: 7, b: 5 });
    expect(extractParams(t, 'חמש הופך לשבע')).toEqual({ a: 7 });
    expect(isComplete(t, { a: 7 })).toBe(false);
    expect(buildCode(t, { a: 7 })).toBeNull();
  });

  test('שלד עם חורים', () => {
    expect(skeletonParts(templateFor('xor-bits')!)).toEqual(['x => x ^ ', { param: 'k' }]);
  });

  test('הפיכה בינארית ופונקציות מתמטיות — בלי שלד', () => {
    expect(templateFor('binary-digit-flip')).toBeNull();
    expect(templateFor('math-functions')).toBeNull();
  });

  test('לכל תבנית: ערכים נכונים בונים קוד שמתקבל במשפחה הצפויה', async () => {
    const right = {
      'constant-sum': { k: 12 },
      'constant-product': { k: 35 },
      modulo: { a: 2, m: 4, b: 4 },
      'digit-sum': { k: 30 },
      'xor-bits': { k: 2 },
      mapping: { a: 7, b: 5 },
      'array-index': { a: 7, b: 5 },
      complement: { s: 57 },
    } as const;
    for (const [family, values] of Object.entries(right)) {
      const code = buildCode(templateFor(family as keyof typeof right)!, values)!;
      const verdict = await analyze(code, [], syncExecutor);
      expect({ code, kind: verdict.kind, family: verdict.kind === 'accepted' ? verdict.family : null }).toEqual({
        code,
        kind: 'accepted',
        family,
      });
    }
  });
});

async function wordsAttempt(state: ChallengeState, slot: number, code: string, now: number) {
  const verdict = await analyze(code, previousForEngine(state), syncExecutor);
  return recordAttempt(state, { slot, code, verdict, paste: false, inhumanSpeed: false, viaWords: true, words: 'הסבר' }, now);
}

describe('החלטות 48, 49: ניסיון במילים בהיסטוריה', () => {
  test('"12 פחות המספר" — מתקבל ומסומן viaWords', async () => {
    const s = await wordsAttempt(createChallenge('n', 0), 0, 'x => 12 - x', 1000);
    expect(s.accepted[0]).toMatchObject({ viaWords: true, words: 'הסבר', family: 'constant-sum' });
    expect(s.history[0]).toMatchObject({ viaWords: true, wordsOutcome: 'accepted' });
  });

  test('"10 פחות המספר" — broken, נרשם כ-wrong-params', async () => {
    const s = await wordsAttempt(createChallenge('n', 0), 0, 'x => 10 - x', 1000);
    expect(s.history[0]).toMatchObject({ viaWords: true, wordsOutcome: 'wrong-params' });
    expect(s.accepted).toHaveLength(0);
  });

  test('ניסיון רגיל — בלי סימון מילים', async () => {
    const verdict = await analyze('x => 12 - x', [], syncExecutor);
    const s = recordAttempt(createChallenge('n', 0), { slot: 0, code: 'x => 12 - x', verdict, paste: false, inhumanSpeed: false }, 1);
    expect(s.history[0]).toMatchObject({ viaWords: false, words: null, wordsOutcome: null, wordsParams: null });
  });

  test('החלטה 71: אין הגבלה על משבצות במילים — גם השלישית והרביעית נרשמות', async () => {
    let s = await wordsAttempt(createChallenge('n', 0), 0, 'x => 12 - x', 1000);
    s = await wordsAttempt(s, 1, 'x => x ^ 2', 2000);
    s = await wordsAttempt(s, 2, 'x => ({5: 7, 7: 5})[x]', 3000);
    s = await wordsAttempt(s, 3, 'x => (x + 2) % 4 + 4', 4000);
    expect(wordSlotsUsed(s)).toBe(4);
    expect(s.accepted.every((a) => a.viaWords)).toBe(true);
  });

  test('הסבר שנשמר — במשבצת הפעילה, עם זמן ורמזים; ריק לא נשמר', () => {
    let s = createChallenge('n', 1000);
    s = recordExplanation(s, 0, 'רעיון בלי מילים מוכרות', 4000);
    s = recordExplanation(s, 0, '   ', 5000);
    s = recordExplanation(s, 2, 'משבצת נעולה', 6000);
    expect(s.explanations).toEqual([
      { slot: 0, text: 'רעיון בלי מילים מוכרות', msFromSlotStart: 3000, msFromStart: 3000, hintsBefore: [] },
    ]);
    expect(finishChallenge(s, 7000).explanations).toHaveLength(1);
  });
});

describe('החלטה 46: "אותו רעיון, כלי אחר" במשוב', () => {
  test('פתרון ממשפחה אחרת באותו רעיון מקבל הערה', async () => {
    const verdict = await analyze('x => 35 / x', [], syncExecutor);
    expect(describeVerdict(verdict, ['constant-sum']).notes).toContain(UI_TEXTS.sameIdea);
    expect(describeVerdict(verdict, ['mapping']).notes).not.toContain(UI_TEXTS.sameIdea);
    expect(describeVerdict(verdict).notes).not.toContain(UI_TEXTS.sameIdea);
  });
});
