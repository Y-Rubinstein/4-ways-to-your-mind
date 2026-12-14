import { memberName, parseSolution, walk, type AnyNode, type Program } from './ast';
import { classify } from './classifier';
import { analyzeFlow } from './flow';
import { detectForm } from './form';
import { keywordFamilies } from './keywords';
import { constValue, normalize, NOT_CONST } from './normalize';
import { checkRules } from './rules';
import { isSaturated } from './similarity';
import { FINGERPRINT_INPUTS } from './fingerprint';
import { executeSync } from './execute';

function program(code: string): Program {
  const parsed = parseSolution(code);
  if (!parsed.ok) throw new Error(parsed.error);
  return parsed.program;
}

function expr(code: string): AnyNode {
  const body = program(code).body[0];
  if (body.type !== 'ExpressionStatement') throw new Error('not an expression');
  return body.expression;
}

function nodes(root: AnyNode, type: string): AnyNode[] {
  const out: AnyNode[] = [];
  walk(root, (n) => {
    if (n.type === type) out.push(n);
  });
  return out;
}

const classOf = (code: string) => {
  const parsed = parseSolution(code);
  if (!parsed.ok) throw new Error(parsed.error);
  return classify(parsed.program, parsed.source);
};

describe('normalize — החלטה 57: חישוב קבועים', () => {
  test.each([
    ['5 + 7', 12],
    ['"constr" + "uctor"', 'constructor'],
    ['`constr${"uct"}or`', 'constructor'],
    ['"rotcurtsnoc".split("").reverse().join("")', 'constructor'],
    ['Math.sqrt(144)', 12],
    ['parseInt("1100", 2)', 12],
    ['String.fromCharCode(97, 98)', 'ab'],
    ['1 << 1', 2],
    ['!!1', true],
    ['x + 1', NOT_CONST],
    ['Math.random()', NOT_CONST],
    ['"a".repeat(1e9)', NOT_CONST],
  ])('%s', (code, value) => {
    expect(constValue(expr(code))).toBe(value);
  });
});

describe('normalize — החלטה 57: החלפות ופתיחת IIFE', () => {
  test('const FIVE = 5 מוחלף בליטרל', () => {
    const n = normalize(program('const FIVE = 5, SEVEN = 7;\nx => FIVE + SEVEN - x'));
    const literals = nodes(n, 'Literal').map((l) => (l as { value: unknown }).value);
    expect(literals.filter((v) => v === 5 || v === 7)).toHaveLength(4); // 2 בהצהרה + 2 בשימוש
  });

  test('const { abs } = Math → Math.abs', () => {
    const n = normalize(program('x => { const { abs } = Math; return abs(x - 12); }'));
    const names = nodes(n, 'MemberExpression').map((m) => memberName(m));
    expect(names).toContain('abs');
  });

  test('const abs = Math.abs → Math.abs', () => {
    const n = normalize(program('const abs = Math.abs;\nx => abs(x - 12)'));
    expect(nodes(n, 'MemberExpression').length).toBeGreaterThanOrEqual(2);
  });

  test('IIFE נפתח לביטוי שבתוכו', () => {
    const n = normalize(program('x => (n => 12 - n)(x)'));
    expect(nodes(n, 'CallExpression')).toHaveLength(0);
  });

  test('פרמטר ברירת מחדל קבוע של הפתרון מוחלף', () => {
    const n = normalize(program('(x, t = "1234765") => t[x - 1]'));
    const member = nodes(n, 'MemberExpression')[0] as { object: AnyNode };
    expect(member.object.type).toBe('Literal');
  });

  test('פרמטר שמשתנה ברקורסיה לא מוחלף', () => {
    const code = 'const swap = (x, n = 3) => [() => 12 - x, () => swap(x, n - 1)][Math.sign(n)]()';
    const n = normalize(program(code));
    const ids = nodes(n, 'Identifier').map((i) => (i as { name: string }).name);
    expect(ids.filter((name) => name === 'n').length).toBeGreaterThan(1);
  });

  test('משתנה שמשנים אותו אינו קבוע', () => {
    const n = normalize(program('x => { let s = 5; s += 7; return s - x; }'));
    const ids = nodes(n, 'Identifier').map((i) => (i as { name: string }).name);
    expect(ids).toContain('s');
  });

  test('המקור לא משתנה', () => {
    const p = program('const FIVE = 5;\nx => FIVE + 7 - x');
    normalize(p);
    expect(nodes(p, 'Identifier').map((i) => (i as { name: string }).name)).toContain('FIVE');
  });
});

describe('flow — החלטה 56: ניתוח זרימה', () => {
  const tainted = (code: string, pick: (p: Program) => AnyNode) => {
    const p = normalize(program(code));
    return analyzeFlow(p).isTainted(pick(p));
  };

  test('ביטוי עם x תלוי; קבוע אינו תלוי', () => {
    const p = normalize(program('x => (5 % 3, 12 - x)'));
    const flow = analyzeFlow(p);
    const [mod, sub] = nodes(p, 'BinaryExpression');
    expect(flow.isTainted(mod)).toBe(false);
    expect(flow.isTainted(sub)).toBe(true);
  });

  test('תלות עוברת דרך משתנה ודרך קריאה לפונקציית עזר', () => {
    expect(tainted('x => { const y = x - 1; return y; }', (p) => nodes(p, 'ReturnStatement')[0])).toBe(true);
    const flow = analyzeFlow(normalize(program('class Calc { static run(n) { return 12 - n; } }\nconst swap = x => Calc.run(x);')));
    expect(flow.names.has('n')).toBe(true);
  });

  test('callback של מתודה על ערך תלוי — הפרמטרים תלויים', () => {
    const flow = analyzeFlow(normalize(program('x => [x].reduce((_, n) => 12 - n, 0)')));
    expect(flow.names.has('n')).toBe(true);
  });

  test('callback על אוסף קבוע — הפרמטר לא תלוי', () => {
    const flow = analyzeFlow(normalize(program('x => [5, 7].filter(n => n - x)[0]')));
    expect(flow.names.has('n')).toBe(false);
  });

  test('שינוי במקום (s.delete(x)) הופך את האוסף לתלוי', () => {
    const flow = analyzeFlow(normalize(program('x => { const s = new Set([5, 7]); s.delete(x); return [...s][0]; }')));
    expect(flow.names.has('s')).toBe(true);
  });

  test.each([
    ['x => (new Map(), 12 - x)', 'constant-sum', 'direct'],
    ['class Unused {}\nconst swap = x => 12 - x;', 'constant-sum', 'direct'],
    ['x => (5 % 3, 12 - x)', 'constant-sum', 'direct'],
    ['x => [1, 2, 3][1] + 10 - x', 'constant-sum', 'direct'],
    ['x => 12 - x + 0', 'constant-sum', 'direct'],
    ['x => (12 - x) * 1', 'constant-sum', 'direct'],
    ['x => 6 + 6 - x', 'constant-sum', 'direct'],
    ['x => 6 + (6 - x)', 'constant-sum', 'deep'],
    ['x => { const m = {}; m[5] = 7; m[7] = 5; return m[x]; }', 'mapping', 'direct'],
    ['x => ({ [2 + 3]: 7, [3 + 4]: 5 })[x]', 'mapping', 'direct'],
    ['class M { 5 = 7; 7 = 5; }\nconst swap = x => new M()[x];', 'mapping', 'direct'],
    ['x => "1234765".split("")[x - 1]', 'array-index', 'deep'],
  ])('%s → %s / %s', (code, family, level) => {
    expect(classOf(code)).toMatchObject({ family, level });
  });
});

describe('classifier — החלטה 61: secondaryFamily', () => {
  test.each([
    ['x => 12 - x', null],
    ['x => Math.abs(x - 12)', null],
    ['x => (30 - x) % 10 + Math.floor((30 - x) / 10)', null],
    ['x => x ^ 0b10', null],
    ['x => ({ "101": 7, "111": 5 })[x.toString(2)]', 'mapping'],
    ['x => [7, 5][(x - 5) % 4 / 2]', 'modulo'],
  ])('%s → %s', (code, secondary) => {
    expect(classOf(code).secondaryFamily).toBe(secondary);
  });
});

describe('keywords — החלטה 60: רק הקוד עצמו', () => {
  test('הערות, מחרוזות ושמות משתנים לא נספרים', () => {
    expect(keywordFamilies('x => 1 // reduce Map Set Math.')).toEqual([]);
    expect(keywordFamilies('x => "reduce( Map"')).toEqual([]);
    expect(keywordFamilies('Map => Map', new Set(['Map']))).toEqual([]);
  });

  test('flatMap אינו Map', () => {
    expect(keywordFamilies('x => [x].flatMap(n => [n])')).toEqual([]);
  });

  test('כמה משפחות — כולן, לפי הסדר', () => {
    expect(keywordFamilies('x => new Set(new Map())')).toEqual(['mapping', 'complement']);
  });

  test('כמה משפחות בשכבה 2 — ambiguous', () => {
    // אין כלי במסלול של x, אבל יש מילות מפתח משתי משפחות
    expect(classOf('x => (new Map(), new Set(), 7)')).toMatchObject({ layer: 2, ambiguous: true });
  });
});

describe('form — החלטה 52: הצורה האחרונה ברמה העליונה', () => {
  test('ביטוי אחרי פונקציית עזר', () => {
    expect(detectForm(program('const helper = n => n;\n12 - x'))).toMatchObject({ kind: 'expression' });
    expect(detectForm(program('function twelve() { return 12; }\nx => twelve() - x'))).toMatchObject({ kind: 'function-expression' });
  });

  test('ביטוי שלא מזכיר את x (בדיקה) אינו צורה', () => {
    expect(detectForm(program('function f(x) { return 12 - x; }\nf(5);'))).toMatchObject({ kind: 'named', name: 'f' });
  });

  test('swap עדיין גובר', () => {
    expect(detectForm(program('function swap(x) { return 12 - x; }\nx => x'))).toMatchObject({ kind: 'named', name: 'swap' });
  });
});

describe('rules — החלטה 53: בטיחות לפי התנהגות', () => {
  test.each([
    'x => (() => 0)["constr" + "uctor"]',
    'x => (() => 0)[`constructor`]',
    'x => { const { constructor: F } = () => 0; return F; }',
    'x => { const k = "rotcurtsnoc".split("").reverse().join(""); return (() => 0)[k]; }',
    'x => (() => 0)[String.fromCharCode(99, 111, 110, 115, 116, 114, 117, 99, 116, 111, 114)]',
    'x => Object.getPrototypeOf([])',
    'x => ({}).__defineGetter__',
    'x => ({ __proto__: [] })',
    'x => Reflect.ownKeys(x)',
    'x => setInterval(() => 0)',
  ])('%s', (code) => {
    expect(checkRules(code)?.kind).toBe('unsafe');
  });

  test('מפתח מחושב שתלוי ב-x — מותר', () => {
    expect(checkRules('x => ({ "101": 7, "111": 5 })[x.toString(2)]')).toBeNull();
    expect(checkRules('x => { const a = [7, 5]; return a[a.length - 1 - (x - 5) / 2]; }')).toBeNull();
  });

  test('החלטה 54: executeSync לא מריץ קוד חסום', () => {
    const r = executeSync('x => (globalThis.__breakerRan = 1, 12 - x)', [5]);
    expect(r.error).toBe('unsafe');
    expect((globalThis as Record<string, unknown>).__breakerRan).toBeUndefined();
  });
});

describe('rules — החלטה 55: תנאי מוסווה', () => {
  test.each([
    ['x => 5 + 2 * !(x - 5)', '!'],
    ['x => 5 + 2 * (x in { 5: 0 })', 'in'],
    ['x => 5 + 2 * [5].includes(x)', 'includes'],
    ['x => 5 + 2 * Number.isInteger(5 / x)', 'Number.isInteger'],
    ['x => 5 + 2 * isNaN(1 / (x - 5) - Infinity)', 'isNaN'],
    ['x => [7, 5].findIndex(n => n - x) * 2 + 5', 'findIndex'],
    ['x => [5, 7].some(n => n - x)', 'some'],
    ['x => [5, 7].every(n => n - x)', 'every'],
    ['x => "-57".indexOf(x) * 2 + 3', 'indexOf'],
    ['x => ({ 5: 7 })[x]?.valueOf()', '?.'],
    ['x => 5 + 2 * new Set([5]).has(x)', 'boolean-arithmetic'],
    ['x => [5, 7][x === 5]', 'boolean-key'],
    ['const { is } = Object;\nx => is(x, 5) * 2 + 5', 'Object.is'],
  ])('%s → %s', (code, what) => {
    expect(checkRules(code)).toMatchObject({ kind: 'disguised', what });
  });

  test.each([
    'x => "-----7-5".indexOf(x)',
    'x => !!1 * (12 - x)',
    'x => 6 - Math.sign(x - 6)',
    'x => [5, 7].filter(n => n - x)[0]',
    'x => { let s = 0; for (const d of String(30 - x)) s += +d; return s; }',
    'x => { try { return 12 - x; } catch { } }',
  ])('%s — מותר', (code) => {
    expect(checkRules(code)).toBeNull();
  });
});

describe('similarity — החלטה 62: רוויה', () => {
  test('פלט קבוע ברוב הקלטים — רווי', () => {
    expect(isSaturated(FINGERPRINT_INPUTS.map((x) => (x > 6 ? 5 : 7)))).toBe(true);
    expect(isSaturated(FINGERPRINT_INPUTS.map((x) => 12 - x))).toBe(false);
  });
});
