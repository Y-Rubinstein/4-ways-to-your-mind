import { executeSync, syncExecutor, MAX_DEPTH } from './execute';
import { FINGERPRINT_INPUTS, toFingerprint } from './fingerprint';

const at = (code: string, x: number) => executeSync(code, [x]).values[0];

describe('execute — צורות הכתיבה (החלטה 24)', () => {
  test.each([
    'const swap = (x) => 12 - x;',
    'let swap = x => 12 - x',
    'var swap = function (x) { return 12 - x; };',
    'function swap(x) { return 12 - x; }',
    'x => 12 - x',
    '(x) => { return 12 - x; }',
    '12 - x',
    '12 - x;',
    '// הערה\n12 - x // עוד הערה',
  ])('%s', (code) => {
    expect(at(code, 5)).toEqual({ t: 'num', v: 7 });
    expect(at(code, 7)).toEqual({ t: 'num', v: 5 });
  });

  test('swap גובר על הפונקציה האחרונה', () => {
    expect(at('function swap(x) { return 12 - x; } function other(x) { return x; }', 5))
      .toEqual({ t: 'num', v: 7 });
  });

  test('בלי swap — הפונקציה האחרונה', () => {
    expect(at('function a(x) { return x; } const b = x => 12 - x;', 5)).toEqual({ t: 'num', v: 7 });
  });

  test('אובייקט בלי סוגריים מתפרש כביטוי', () => {
    expect(at('{5: 7, 7: 5}[x]', 5)).toEqual({ t: 'num', v: 7 });
  });
});

describe('execute — ערכים ושגיאות', () => {
  test('מחרוזת נשמרת כמחרוזת', () => {
    expect(at('x => String(12 - x)', 5)).toEqual({ t: 'str', v: '7' });
  });

  test('ערך אחר מתואר כטקסט', () => {
    expect(at('x => [x]', 5)).toEqual({ t: 'other', v: '[5]' });
    expect(at('x => undefined', 5)).toEqual({ t: 'other', v: 'undefined' });
  });

  test('שגיאה בזמן ריצה היא ERR', () => {
    expect(at('x => { throw new Error("boom"); }', 5)).toBe('ERR');
    expect(at('x => x.foo.bar', 5)).toBe('ERR');
  });

  test('רקורסיה עמוקה נעצרת ב-RangeError ונתפסת', () => {
    expect(at('const swap = x => swap(x);', 5)).toBe('ERR');
    expect(MAX_DEPTH).toBeGreaterThan(0);
  });

  test('רקורסיה רדודה עובדת', () => {
    expect(at('const swap = (x, n = 3) => [() => 12 - x, () => swap(x, n - 1)][Math.sign(n)]()', 5))
      .toEqual({ t: 'num', v: 7 });
  });

  test('לולאה אינסופית נעצרת', () => {
    expect(at('x => { for (;;) {} }', 5)).toBe('ERR');
    expect(at('x => { while (true); }', 5)).toBe('ERR');
  });

  test('קוד בלי פונקציה או ביטוי — שגיאה כללית', () => {
    const r = executeSync('let y = 5;', [5, 7]);
    expect(r.error).toBe('no-function');
    expect(r.values).toEqual(['ERR', 'ERR']);
  });

  test('שגיאת תחביר — שגיאה כללית', () => {
    expect(executeSync('x =>', [5]).error).toBe('syntax');
  });

  test('syncExecutor עוטף את executeSync', async () => {
    await expect(syncExecutor('x => 12 - x', [5, 7])).resolves.toEqual(executeSync('x => 12 - x', [5, 7]));
  });
});

describe('fingerprint — החלטה 8', () => {
  test('קלטים 0 עד 20', () => {
    expect(FINGERPRINT_INPUTS).toEqual(Array.from({ length: 21 }, (_, i) => i));
  });

  test('מספרים ומחרוזות מספריות נשמרים, השאר null', () => {
    const run = executeSync('"1234765"[x - 1]', FINGERPRINT_INPUTS);
    const fp = toFingerprint(run);
    expect(fp).toHaveLength(21);
    expect(fp[5]).toBe(7);
    expect(fp[7]).toBe(5);
    expect(fp[0]).toBeNull();
    expect(fp[20]).toBeNull();
  });
});
