// נרמול לפני בדיקה וסיווג (החלטה 47): חישוב קבועים, החלפת משתני עזר קבועים בערכים שלהם,
// פירוק של Math/Object וכו' לשמות המלאים, ופתיחה של IIFE.
// לא מריץ שום קוד של המשתמש: מחשב רק ערכים פרימיטיביים מתוך ליטרלים.
import {
  cloneNode, isNode, isPropertyKey, memberName, patternNames, unwrapParens, walk,
  type AnyNode, type Program,
} from './ast';
import { detectForm, rootFunction } from './form';

export const NOT_CONST: unique symbol = Symbol('not-const');
type Primitive = number | string | boolean | null | undefined;
export type ConstValue = Primitive | readonly Primitive[];
type Result = ConstValue | typeof NOT_CONST;

/** אורך מרבי של מחרוזת או מערך מחושבים — מונע ניפוח (`"a".repeat(1e9)`). */
const MAX_LENGTH = 10_000;

/** פונקציות Math טהורות שמותר לחשב מראש. */
const PURE_MATH = new Set([
  'abs', 'acos', 'acosh', 'asin', 'asinh', 'atan', 'atan2', 'atanh', 'cbrt', 'ceil', 'cos', 'cosh', 'exp',
  'expm1', 'floor', 'fround', 'hypot', 'log', 'log10', 'log1p', 'log2', 'max', 'min', 'pow', 'round', 'sign',
  'sin', 'sinh', 'sqrt', 'tan', 'tanh', 'trunc', 'clz32', 'imul',
]);
const MATH_CONSTANTS = new Set(['PI', 'E', 'LN2', 'LN10', 'LOG2E', 'LOG10E', 'SQRT1_2', 'SQRT2']);

/** אובייקטים גלובליים שפירוק שלהם (`const { abs } = Math`) מוחלף בשמות המלאים. */
export const GLOBAL_NAMESPACES: ReadonlySet<string> = new Set(['Math', 'Object', 'Number', 'String', 'Array', 'JSON']);

function isPrimitive(value: unknown): value is Primitive {
  return value === null || ['number', 'string', 'boolean', 'undefined'].includes(typeof value);
}

function tooBig(value: ConstValue): boolean {
  return (typeof value === 'string' || Array.isArray(value)) && value.length > MAX_LENGTH;
}

function guard(value: unknown): Result {
  if (isPrimitive(value)) return tooBig(value) ? NOT_CONST : value;
  if (Array.isArray(value) && value.every(isPrimitive)) return tooBig(value) ? NOT_CONST : value;
  return NOT_CONST;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
function binary(op: string, a: any, b: any): Result {
  if (Array.isArray(a) || Array.isArray(b)) return NOT_CONST;
  switch (op) {
    case '+': return guard(a + b);
    case '-': return a - b;
    case '*': return a * b;
    case '/': return a / b;
    case '%': return a % b;
    case '**': return a ** b;
    case '&': return a & b;
    case '|': return a | b;
    case '^': return a ^ b;
    case '<<': return a << b;
    case '>>': return a >> b;
    case '>>>': return a >>> b;
    case '==': return a == b;
    case '!=': return a != b;
    case '===': return a === b;
    case '!==': return a !== b;
    case '<': return a < b;
    case '>': return a > b;
    case '<=': return a <= b;
    case '>=': return a >= b;
    default: return NOT_CONST;
  }
}

function unary(op: string, a: any): Result {
  if (Array.isArray(a) && op !== '!' && op !== 'void') return NOT_CONST;
  switch (op) {
    case '-': return -a;
    case '+': return +a;
    case '~': return ~a;
    case '!': return !a;
    case 'void': return undefined;
    case 'typeof': return Array.isArray(a) ? 'object' : typeof a;
    default: return NOT_CONST;
  }
}

const STRING_METHODS = new Set([
  'slice', 'substring', 'substr', 'toUpperCase', 'toLowerCase', 'trim', 'trimStart', 'trimEnd', 'concat',
  'charAt', 'at', 'replace', 'replaceAll', 'split', 'padStart', 'padEnd', 'repeat', 'toString', 'indexOf',
  'lastIndexOf',
]);
const ARRAY_METHODS = new Set(['reverse', 'join', 'slice', 'concat', 'at', 'indexOf', 'lastIndexOf', 'toString']);

function callMethod(receiver: ConstValue, method: string, args: ConstValue[]): Result {
  if (!args.every(isPrimitive)) return NOT_CONST;
  const a = args as any[];
  if (method === 'repeat' || method === 'padStart' || method === 'padEnd') {
    if (typeof a[0] !== 'number' || a[0] > MAX_LENGTH) return NOT_CONST;
  }
  try {
    if (typeof receiver === 'string' && STRING_METHODS.has(method)) {
      return guard((receiver as any)[method](...a));
    }
    if (typeof receiver === 'number' && method === 'toString') return guard(receiver.toString(...a));
    if (Array.isArray(receiver) && ARRAY_METHODS.has(method)) {
      const copy = [...receiver] as any;
      return guard(copy[method](...a));
    }
  } catch {
    return NOT_CONST;
  }
  return NOT_CONST;
}

function globalCall(name: string, args: ConstValue[]): Result {
  if (!args.every(isPrimitive)) return NOT_CONST;
  const a = args as any[];
  switch (name) {
    case 'parseInt': return parseInt(a[0], a[1]);
    case 'parseFloat': return parseFloat(a[0]);
    case 'Number': return a.length === 0 ? 0 : Number(a[0]);
    case 'String': return a.length === 0 ? '' : guard(String(a[0]));
    case 'Boolean': return Boolean(a[0]);
    default: return NOT_CONST;
  }
}
/* eslint-enable @typescript-eslint/no-explicit-any */

export type Env = ReadonlyMap<string, ConstValue>;
const EMPTY_ENV: Env = new Map();

/**
 * הערך הקבוע של ביטוי, או NOT_CONST. מחשב רק פרימיטיביים ומערכים של פרימיטיביים,
 * בלי להריץ קוד: ליטרלים, אופרטורים, template, פונקציות Math טהורות ומתודות מחרוזת.
 */
export function constValue(node: AnyNode | null | undefined, env: Env = EMPTY_ENV): Result {
  if (!node) return NOT_CONST;
  try {
    return evaluate(node, env);
  } catch {
    return NOT_CONST;
  }
}

function evaluate(node: AnyNode, env: Env): Result {
  switch (node.type) {
    case 'ParenthesizedExpression':
      return evaluate(node.expression, env);
    case 'Literal':
      if ('regex' in node && node.regex) return NOT_CONST;
      if (typeof node.value === 'bigint') return NOT_CONST;
      return node.value as Primitive;
    case 'Identifier':
      if (env.has(node.name)) return env.get(node.name) as ConstValue;
      if (node.name === 'undefined') return undefined;
      if (node.name === 'NaN') return NaN;
      if (node.name === 'Infinity') return Infinity;
      return NOT_CONST;
    case 'TemplateLiteral': {
      let out = node.quasis[0].value.cooked ?? '';
      for (let i = 0; i < node.expressions.length; i += 1) {
        const value = evaluate(node.expressions[i], env);
        if (value === NOT_CONST) return NOT_CONST;
        out += String(value) + (node.quasis[i + 1].value.cooked ?? '');
      }
      return guard(out);
    }
    case 'UnaryExpression': {
      if (node.operator === 'delete') return NOT_CONST;
      const value = evaluate(node.argument, env);
      return value === NOT_CONST ? NOT_CONST : unary(node.operator, value);
    }
    case 'BinaryExpression': {
      if (node.left.type === 'PrivateIdentifier') return NOT_CONST;
      const left = evaluate(node.left, env);
      if (left === NOT_CONST) return NOT_CONST;
      const right = evaluate(node.right, env);
      return right === NOT_CONST ? NOT_CONST : binary(node.operator, left, right);
    }
    case 'LogicalExpression': {
      const left = evaluate(node.left, env);
      const right = evaluate(node.right, env);
      if (left === NOT_CONST || right === NOT_CONST) return NOT_CONST;
      if (node.operator === '&&') return left && right;
      if (node.operator === '||') return left || right;
      return left ?? right;
    }
    case 'ConditionalExpression': {
      const test = evaluate(node.test, env);
      if (test === NOT_CONST) return NOT_CONST;
      return evaluate(test ? node.consequent : node.alternate, env);
    }
    case 'SequenceExpression': {
      let last: Result = NOT_CONST;
      for (const expression of node.expressions) {
        last = evaluate(expression, env);
        if (last === NOT_CONST) return NOT_CONST;
      }
      return last;
    }
    case 'ArrayExpression': {
      const out: Primitive[] = [];
      for (const element of node.elements) {
        if (element === null) {
          out.push(undefined);
        } else if (element.type === 'SpreadElement') {
          const spread = evaluate(element.argument, env);
          if (typeof spread === 'string') out.push(...spread);
          else if (Array.isArray(spread)) out.push(...spread);
          else return NOT_CONST;
        } else {
          const value = evaluate(element, env);
          if (value === NOT_CONST || Array.isArray(value)) return NOT_CONST;
          out.push(value as Primitive);
        }
      }
      return guard(out);
    }
    case 'MemberExpression': {
      if (node.object.type === 'Identifier' && node.object.name === 'Math' && !node.computed) {
        const name = memberName(node);
        return name !== null && MATH_CONSTANTS.has(name) ? (Math as unknown as Record<string, number>)[name] : NOT_CONST;
      }
      if (node.object.type === 'Super') return NOT_CONST;
      const object = evaluate(node.object, env);
      if (object === NOT_CONST || object === null || object === undefined) return NOT_CONST;
      const key = node.computed ? evaluate(node.property, env) : memberName(node);
      if (key === NOT_CONST || key === null) return NOT_CONST;
      if (typeof object !== 'string' && !Array.isArray(object)) return NOT_CONST;
      if (key === 'length') return object.length;
      if (typeof key === 'number' || (typeof key === 'string' && /^\d+$/.test(key))) {
        return (object as readonly Primitive[] | string)[Number(key)];
      }
      return NOT_CONST;
    }
    case 'CallExpression': {
      if (node.optional) return NOT_CONST;
      const args: ConstValue[] = [];
      for (const arg of node.arguments) {
        if (arg.type === 'SpreadElement') return NOT_CONST;
        const value = evaluate(arg, env);
        if (value === NOT_CONST) return NOT_CONST;
        args.push(value);
      }
      const callee = node.callee;
      if (callee.type === 'Identifier') return globalCall(callee.name, args);
      if (callee.type !== 'MemberExpression') return NOT_CONST;
      const method = memberName(callee);
      if (method === null) return NOT_CONST;
      if (callee.object.type === 'Identifier' && !env.has(callee.object.name)) {
        const owner = callee.object.name;
        if (owner === 'Math') {
          if (!PURE_MATH.has(method) || !args.every((a) => typeof a === 'number')) return NOT_CONST;
          return (Math as unknown as Record<string, (...n: number[]) => number>)[method](...(args as number[]));
        }
        if (owner === 'Number' && (method === 'parseInt' || method === 'parseFloat')) return globalCall(method, args);
        if (owner === 'String' && method === 'fromCharCode') {
          if (!args.every((a) => typeof a === 'number')) return NOT_CONST;
          return guard(String.fromCharCode(...(args as number[])));
        }
        return NOT_CONST;
      }
      const receiver = evaluate(callee.object, env);
      if (receiver === NOT_CONST) return NOT_CONST;
      return callMethod(receiver, method, args);
    }
    default:
      return NOT_CONST;
  }
}

export function isConst(node: AnyNode | null | undefined): boolean {
  return constValue(node) !== NOT_CONST;
}

// ── נרמול ──

type Fn = Extract<AnyNode, { type: 'FunctionDeclaration' | 'FunctionExpression' | 'ArrowFunctionExpression' }>;

function isFn(node: AnyNode): node is Fn {
  return node.type === 'FunctionDeclaration' || node.type === 'FunctionExpression' || node.type === 'ArrowFunctionExpression';
}

/** מספר ההצהרות של כל שם, ושמות שמשנים אותם אחרי ההצהרה. */
function bindingInfo(program: AnyNode): { counts: Map<string, number>; reassigned: Set<string> } {
  const counts = new Map<string, number>();
  const reassigned = new Set<string>();
  const declare = (names: string[]) => {
    for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1);
  };
  walk(program, (node) => {
    switch (node.type) {
      case 'VariableDeclarator':
        declare(patternNames(node.id));
        break;
      case 'FunctionDeclaration':
      case 'FunctionExpression':
      case 'ArrowFunctionExpression':
        if (node.type !== 'ArrowFunctionExpression' && node.id) declare([node.id.name]);
        for (const param of node.params) declare(patternNames(param));
        break;
      case 'ClassDeclaration':
      case 'ClassExpression':
        if (node.id) declare([node.id.name]);
        break;
      case 'CatchClause':
        declare(patternNames(node.param));
        break;
      case 'AssignmentExpression':
        if (node.left.type !== 'MemberExpression') for (const name of patternNames(node.left)) reassigned.add(name);
        break;
      case 'UpdateExpression':
        if (node.argument.type === 'Identifier') reassigned.add(node.argument.name);
        break;
      case 'ForInStatement':
      case 'ForOfStatement':
        if (node.left.type !== 'VariableDeclaration' && node.left.type !== 'MemberExpression') {
          for (const name of patternNames(node.left)) reassigned.add(name);
        }
        break;
      default:
        break;
    }
  });
  return { counts, reassigned };
}

interface Bindings {
  readonly constants: Map<string, ConstValue>;
  /** `const { abs } = Math` → abs ↦ [Math, abs] */
  readonly aliases: Map<string, readonly [string, string]>;
}

/** שם הפונקציה, אם היא מוצהרת בשם (`function f`, `const f = ...`). */
function functionNames(program: AnyNode): Map<AnyNode, string> {
  const names = new Map<AnyNode, string>();
  walk(program, (node) => {
    if (node.type === 'FunctionDeclaration' && node.id) names.set(node, node.id.name);
    if (node.type === 'VariableDeclarator' && node.id.type === 'Identifier' && node.init) {
      const init = unwrapParens(node.init);
      if (isFn(init)) names.set(init, node.id.name);
    }
  });
  return names;
}

/** הגדול ביותר בין מספרי הארגומנטים שבהם קוראים לשם הזה. */
function maxCallArity(program: AnyNode, name: string): number {
  let max = -1;
  walk(program, (node) => {
    if ((node.type === 'CallExpression' || node.type === 'NewExpression') && node.callee.type === 'Identifier'
      && node.callee.name === name) {
      const spread = node.arguments.some((a) => a.type === 'SpreadElement');
      max = Math.max(max, spread ? Infinity : node.arguments.length);
    }
  });
  return max;
}

function collectBindings(program: Program): Bindings {
  const { counts, reassigned } = bindingInfo(program);
  const stable = (name: string) => counts.get(name) === 1 && !reassigned.has(name);
  const constants = new Map<string, ConstValue>();
  const aliases = new Map<string, readonly [string, string]>();

  // פרמטרי ברירת מחדל של הפתרון: `(x, t = "1234765") => t[x - 1]`
  const form = detectForm(program);
  const root = form ? rootFunction(program, form) : null;
  const defaults: [string, AnyNode][] = [];
  if (root && isFn(root)) {
    const name = functionNames(program).get(root);
    const arity = name ? maxCallArity(program, name) : -1;
    root.params.forEach((param, index) => {
      if (index === 0 || index < arity) return;
      if (param.type === 'AssignmentPattern' && param.left.type === 'Identifier' && stable(param.left.name)) {
        defaults.push([param.left.name, param.right]);
      }
    });
  }

  let changed = true;
  for (let round = 0; changed && round < 20; round += 1) {
    changed = false;
    const add = (name: string, init: AnyNode | null | undefined) => {
      if (!init || constants.has(name) || !stable(name)) return;
      const value = constValue(init, constants);
      if (value === NOT_CONST) return;
      constants.set(name, value);
      changed = true;
    };
    for (const [name, init] of defaults) add(name, init);
    walk(program, (node) => {
      if (node.type !== 'VariableDeclarator') return;
      const id = node.id;
      if (id.type === 'Identifier') {
        add(id.name, node.init);
        const init = node.init ? unwrapParens(node.init) : null;
        // const abs = Math.abs
        if (init && init.type === 'MemberExpression' && !init.computed && init.object.type === 'Identifier'
          && GLOBAL_NAMESPACES.has(init.object.name) && stable(id.name) && !aliases.has(id.name)) {
          const prop = memberName(init);
          if (prop !== null) {
            aliases.set(id.name, [init.object.name, prop]);
            changed = true;
          }
        }
      } else if (id.type === 'ArrayPattern' && node.init) {
        // const [a, b] = [5, 7]
        const init = unwrapParens(node.init);
        if (init.type !== 'ArrayExpression') return;
        id.elements.forEach((element, index) => {
          const value = init.elements[index];
          if (element?.type === 'Identifier' && value && value.type !== 'SpreadElement') add(element.name, value);
        });
      } else if (id.type === 'ObjectPattern' && node.init) {
        // const { abs, PI: pi } = Math
        const init = unwrapParens(node.init);
        if (init.type !== 'Identifier' || !GLOBAL_NAMESPACES.has(init.name)) return;
        for (const prop of id.properties) {
          if (prop.type !== 'Property' || prop.computed || prop.value.type !== 'Identifier') continue;
          const key = prop.key.type === 'Identifier' ? prop.key.name
            : prop.key.type === 'Literal' && typeof prop.key.value === 'string' ? prop.key.value : null;
          const local = prop.value.name;
          if (key === null || !stable(local) || aliases.has(local)) continue;
          aliases.set(local, [init.name, key]);
          changed = true;
        }
      }
    });
  }
  // קבוע שהוא מערך מוחלף רק כשהוא ממש ליטרל: אחרת `const a = [...]; a.push(...)` היה משתנה
  for (const [name, value] of constants) if (Array.isArray(value)) constants.delete(name);
  return { constants, aliases };
}

function literalNode(value: ConstValue, at: AnyNode): AnyNode {
  const base = { start: at.start, end: at.end };
  if (typeof value === 'number' && (value < 0 || Object.is(value, -0))) {
    return {
      type: 'UnaryExpression', operator: '-', prefix: true, ...base,
      argument: { type: 'Literal', value: -value, raw: String(-value), ...base },
    } as unknown as AnyNode;
  }
  if (value === undefined) return { type: 'Identifier', name: 'undefined', ...base } as unknown as AnyNode;
  const raw = typeof value === 'string' ? JSON.stringify(value) : String(value);
  return { type: 'Literal', value, raw, ...base } as unknown as AnyNode;
}

/** מפתחות שבהם מזהה הוא יעד של הצהרה או השמה, ולא הפניה. */
function isBindingSlot(parent: AnyNode, key: string): boolean {
  switch (parent.type) {
    case 'VariableDeclarator':
      return key === 'id';
    case 'FunctionDeclaration':
    case 'FunctionExpression':
    case 'ArrowFunctionExpression':
      return key === 'params' || key === 'id';
    case 'ClassDeclaration':
    case 'ClassExpression':
      return key === 'id';
    case 'CatchClause':
      return key === 'param';
    case 'AssignmentExpression':
    case 'ForInStatement':
    case 'ForOfStatement':
      return key === 'left';
    case 'UpdateExpression':
      return key === 'argument';
    case 'LabeledStatement':
    case 'BreakStatement':
    case 'ContinueStatement':
      return key === 'label';
    default:
      return false;
  }
}

type Replacer = (node: AnyNode, parent: AnyNode | null, key: string) => AnyNode | undefined;

/** מעבר post-order שמאפשר להחליף צמתים. לא נכנס לתבניות של הצהרה/השמה. */
function transform(node: AnyNode, replace: Replacer, parent: AnyNode | null = null, key = ''): AnyNode {
  const record = node as unknown as Record<string, unknown>;
  for (const childKey of Object.keys(record)) {
    if (childKey === 'type' || childKey === 'start' || childKey === 'end' || childKey === 'loc') continue;
    const value = record[childKey];
    if (isBindingSlot(node, childKey) && !(isNode(value) && value.type === 'MemberExpression')) continue;
    if (Array.isArray(value)) {
      record[childKey] = value.map((item) => (isNode(item) ? transform(item, replace, node, childKey) : item));
    } else if (isNode(value)) {
      record[childKey] = transform(value, replace, node, childKey);
    }
  }
  return replace(node, parent, key) ?? node;
}

function usesThisOrArguments(node: AnyNode): boolean {
  let found = false;
  walk(node, (n) => {
    if (n.type === 'ThisExpression' || (n.type === 'Identifier' && n.name === 'arguments')) found = true;
  });
  return found;
}

/** גוף של פונקציה שמחזירה ביטוי אחד: `n => e` או `function (n) { return e; }`. */
function singleReturn(fn: Fn): AnyNode | null {
  if (fn.body.type !== 'BlockStatement') return fn.body;
  const [only] = fn.body.body;
  if (fn.body.body.length === 1 && only.type === 'ReturnStatement' && only.argument) return only.argument;
  return null;
}

function substitute(body: AnyNode, values: Map<string, AnyNode>): AnyNode {
  return transform(cloneNode(body), (node, parent) => {
    if (node.type !== 'Identifier' || !values.has(node.name) || isPropertyKey(node, parent)) return undefined;
    if (parent?.type === 'Property' && parent.shorthand) parent.shorthand = false;
    return cloneNode(values.get(node.name) as AnyNode);
  });
}

/**
 * מחזיר עותק מנורמל של התוכנית (המקור לא משתנה):
 * - משתני עזר קבועים (`const FIVE = 5`, `const [a, b] = [5, 7]`, פרמטר ברירת מחדל) מוחלפים בערכים;
 * - `const { abs } = Math` / `const abs = Math.abs` → `Math.abs`;
 * - IIFE (`(n => 12 - n)(x)`) נפתח לביטוי שבתוכו.
 * ביטויים קבועים לא מקופלים בעץ: מי שצריך ערך קבוע משתמש ב-constValue.
 */
export function normalize(program: Program): Program {
  const copy = cloneNode(program);
  try {
    const { constants, aliases } = collectBindings(copy);
    const { counts } = bindingInfo(copy);
    const replaced = transform(copy, (node, parent) => {
      if (node.type === 'Identifier' && !isPropertyKey(node, parent)) {
        if (constants.has(node.name)) {
          if (parent?.type === 'Property' && parent.shorthand) parent.shorthand = false;
          return literalNode(constants.get(node.name) as ConstValue, node);
        }
        const alias = aliases.get(node.name);
        if (alias) {
          if (parent?.type === 'Property' && parent.shorthand) parent.shorthand = false;
          const base = { start: node.start, end: node.end };
          return {
            type: 'MemberExpression', computed: false, optional: false, ...base,
            object: { type: 'Identifier', name: alias[0], ...base },
            property: { type: 'Identifier', name: alias[1], ...base },
          } as unknown as AnyNode;
        }
      }
      if (node.type === 'CallExpression' && !node.optional) {
        const callee = unwrapParens(node.callee);
        if (!isFn(callee) || callee.async || callee.generator || usesThisOrArguments(callee)) return undefined;
        const body = singleReturn(callee);
        const params = callee.params;
        if (!body || params.length !== node.arguments.length) return undefined;
        if (!params.every((p) => p.type === 'Identifier' && counts.get(p.name) === 1)) return undefined;
        if (node.arguments.some((a) => a.type === 'SpreadElement')) return undefined;
        const values = new Map<string, AnyNode>();
        params.forEach((p, i) => values.set((p as { name: string }).name, node.arguments[i] as AnyNode));
        return substitute(body, values);
      }
      return undefined;
    });
    return replaced as Program;
  } catch {
    return copy;
  }
}
