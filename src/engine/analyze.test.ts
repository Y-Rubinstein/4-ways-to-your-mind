import { analyze, type Accepted, type Verdict } from './analyze';
import { syncExecutor } from './execute';
import { FINGERPRINT_INPUTS, type Fingerprint } from './fingerprint';
import { countSharedOutputs, EQUIVALENCE_THRESHOLD } from './similarity';

async function accept(code: string, previous: Accepted[] = []): Promise<Accepted> {
  const v = await analyze(code, previous, syncExecutor);
  if (v.kind !== 'accepted') throw new Error(`expected accepted for ${code}, got ${v.kind}`);
  return { code, family: v.family, level: v.level, fingerprint: v.fingerprint };
}

function expectKind<K extends Verdict['kind']>(v: Verdict, kind: K): Extract<Verdict, { kind: K }> {
  expect(v.kind).toBe(kind);
  return v as Extract<Verdict, { kind: K }>;
}

describe('analyze — החלטה 7: דומה מדי לפי משפחה', () => {
  test('אותה משפחה בתחפושת אחרת — similar עם מספר הדרך', async () => {
    const first = await accept('x => 12 - x');
    const second = await accept('x => (x + 2) % 4 + 4', [first]);
    const v = expectKind(await analyze('x => 6 + (6 - x)', [first, second], syncExecutor), 'similar');
    expect(v.family).toBe('constant-sum');
    expect(v.level).toBe('deep');
    expect(v.similarTo).toBe(0);
    expect(v.message).toMatch(/^דומה מדי לדרך 1/);
  });

  test('similarTo מצביע על הפתרון מאותה משפחה', async () => {
    const a = await accept('x => 12 - x');
    const b = await accept('x => x ^ 2', [a]);
    const v = expectKind(await analyze('x => x ^ 5 ^ 7', [a, b], syncExecutor), 'similar');
    expect(v.similarTo).toBe(1);
    expect(v.message).toMatch(/^דומה מדי לדרך 2/);
  });

  test('פורץ דרך אף פעם אינו similar (החלטה 9)', async () => {
    const a = await accept('x => "-----7-5".indexOf(x)');
    const v = expectKind(await analyze('x => [...Array(12)].slice(x).length', [a], syncExecutor), 'accepted');
    expect(v.family).toBe('breakthrough');
    expect(v.message).toBe('וואו, לא חשבנו על זה!');
  });

  test('הודעת קבלה רגילה', async () => {
    const v = expectKind(await analyze('x => 12 - x', [], syncExecutor), 'accepted');
    expect(v.message).toBe('כיוון חדש!');
  });
});

describe('analyze — isNewGroup', () => {
  test('קבוצה חדשה מול קבוצה שכבר הופיעה', async () => {
    const a = await accept('x => 12 - x');
    const sameGroup = expectKind(await analyze('x => 35 / x', [a], syncExecutor), 'accepted');
    expect(sameGroup.isNewGroup).toBe(false);
    const newGroup = expectKind(await analyze('x => x ^ 2', [a], syncExecutor), 'accepted');
    expect(newGroup.isNewGroup).toBe(true);
  });
});

describe('analyze — החלטות 7, 26: שקילות נסתרת', () => {
  test('12 - x מול סכום הספרות של 30 - x', async () => {
    const a = await accept('x => 12 - x');
    const v = expectKind(
      await analyze('x => [...String(30 - x)].reduce((s, d) => s + Number(d), 0)', [a], syncExecutor),
      'accepted',
    );
    expect(v.family).toBe('digit-sum');
    expect(v.equivalentTo).toBe(0);
  });

  test('x ^ 2 מול הפיכת ספרה בינארית', async () => {
    const a = await accept('x => x ^ 2');
    const v = expectKind(
      await analyze('x => parseInt(x.toString(2).replace(/.(?=.$)/, d => 1 - d), 2)', [a], syncExecutor),
      'accepted',
    );
    expect(v.family).toBe('binary-digit-flip');
    expect(v.equivalentTo).toBe(0);
  });

  test('בלי חפיפה — null', async () => {
    const a = await accept('x => 12 - x');
    const v = expectKind(await analyze('x => ({ 5: 7, 7: 5 })[x]', [a], syncExecutor), 'accepted');
    expect(v.equivalentTo).toBeNull();
  });

  test('הסף: 6 מתוך 19 קלטים', () => {
    expect(EQUIVALENCE_THRESHOLD).toBe(6);
    const base: Fingerprint = FINGERPRINT_INPUTS.map((x) => x);
    const other: Fingerprint = FINGERPRINT_INPUTS.map((x) => (x < 6 ? x : -1));
    // 0,1,2,3,4 משותפים (5 מוחרג) — חמישה בלבד
    expect(countSharedOutputs(base, other)).toBe(5);
  });

  test('ערכים לא מספריים (undefined) אינם נספרים כחפיפה', () => {
    const a: Fingerprint = FINGERPRINT_INPUTS.map(() => null);
    expect(countSharedOutputs(a, a)).toBe(0);
  });
});

describe('analyze — פסקי דין שאינם קבלה', () => {
  test('broken מחזיר את מה שהתקבל', async () => {
    const v = expectKind(await analyze('x => x', [], syncExecutor), 'broken');
    expect(v.got5).toBe(5);
    expect(v.got7).toBe(7);
  });

  test('הרצה לא נקראת כשהקוד מפר כללים', async () => {
    let calls = 0;
    const spy: typeof syncExecutor = async (code, inputs) => {
      calls += 1;
      return syncExecutor(code, inputs);
    };
    await analyze('x => x ? 7 : 5', [], spy);
    expect(calls).toBe(0);
  });

  test('timeout מהמריץ — broken עם הודעה מתאימה', async () => {
    const timeoutExec: typeof syncExecutor = async (_code, inputs) => ({
      values: inputs.map(() => 'ERR' as const),
      error: 'timeout',
    });
    const v = expectKind(await analyze('x => 12 - x', [], timeoutExec), 'broken');
    expect(v.message).toContain('יותר מדי זמן');
  });

  test('ההודעה למשתמש בעברית, בלי אימוג\'י (החלטה 72)', async () => {
    const v = await analyze('x => x ? 7 : 5', [], syncExecutor);
    expect(v.message).toBe('טרנרי הוא if בתחפושת. יפה שניסיתם.');
  });
});
