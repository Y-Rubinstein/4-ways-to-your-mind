import { checkRules } from './rules';

describe('rules — סדר הממצאים (spec engine.md: תחביר ← בטיחות ← if/switch/השוואה ← מוסווה)', () => {
  test('קוד נקי — אין ממצא', () => {
    expect(checkRules('x => 12 - x')).toBeNull();
  });

  test('בטיחות לפני if', () => {
    expect(checkRules('x => { if (x) fetch(""); }')?.kind).toBe('unsafe');
  });

  test('if לפני טרנרי', () => {
    expect(checkRules('x => { if (x) return x ? 1 : 2; }')).toMatchObject({ kind: 'banned', what: 'if' });
  });

  test('תחביר לפני הכול', () => {
    expect(checkRules('if (')?.kind).toBe('syntax');
  });

  test('רווחים בלבד — תחביר', () => {
    expect(checkRules('   \n ')?.kind).toBe('syntax');
  });
});

describe('rules — החלטה 2: אופרטורים שאינם השוואה', () => {
  test.each(['x ^ (1 << 1)', 'x ^ (4 >> 1)', 'x ^ (8 >>> 2)', '(x << 1) - (x << 1) + 12 - x', 'x => { let a = 1; a <<= 1; return x ^ a; }'])(
    '%s מותר',
    (code) => {
      expect(checkRules(code)).toBeNull();
    },
  );

  test.each(['==', '===', '!=', '!==', '<', '>', '<=', '>='])('%s אסור', (op) => {
    expect(checkRules(`x => [x ${op} 5][0]`)).toMatchObject({ kind: 'banned', what: op });
  });
});

describe('rules — החלטה 25: חסימות', () => {
  test.each([
    'eval', 'Function', 'fetch', 'XMLHttpRequest', 'importScripts', 'postMessage', 'self',
    'globalThis', 'window', 'document', 'WebSocket', 'require', 'process', 'Worker',
    // החלטה 43
    'Reflect', 'Proxy', 'setTimeout', 'setInterval', 'queueMicrotask',
  ])('%s', (name) => {
    expect(checkRules(`x => (${name}, 12 - x)`)?.kind).toBe('unsafe');
  });

  test('שם מאפיין זהה למזהה חסום — מותר', () => {
    expect(checkRules('x => ({ window: 12 }).window - x')).toBeNull();
    expect(checkRules('x => ({ fetch: 12 })["fetch"] - x')).toBeNull();
  });

  test('constructor של מחלקה — מותר', () => {
    expect(checkRules('class A { constructor() { this.v = 12; } }\nconst swap = x => new A().v - x;')).toBeNull();
  });

  test('גישה למשתנה השמירה הפנימי — חסומה', () => {
    expect(checkRules('x => __fw')?.kind).toBe('unsafe');
  });
});

describe('rules — החלטות 2, 3: תנאי מוסווה', () => {
  test.each([
    ['x => x ? 1 : 2', '?:'],
    ['x => x && 1', '&&'],
    ['x => x || 1', '||'],
    ['x => x ?? 1', '??'],
    ['x => { let a; a &&= x; return a; }', '&&='],
    ['x => { let a; a ??= x; return a; }', '??='],
    ['x => { while (x) return 1; }', 'while'],
    ['x => { while (1) return 1; }', 'while'],
    ['x => { do {} while (false); return 1; }', 'do-while'],
    ['x => { for (let i = 0; i - 3; i++) {} return 1; }', 'for'],
    ['x => Object.is(x, 5)', 'Object.is'],
    ['x => Object["is"](x, 5)', 'Object.is'],
    ['x => +(x === 5)', 'boolean-arithmetic'],
  ])('%s', (code, what) => {
    expect(checkRules(code)).toMatchObject({ kind: 'disguised', what });
  });

  test('הודעה בטון משועשע, בלי אימוג\'י (החלטות 3, 72)', () => {
    const message = checkRules('x => x ? 1 : 2')?.message ?? '';
    expect(message).toContain('בתחפושת');
    expect(message).not.toMatch(/\p{Extended_Pictographic}/u);
  });
});
