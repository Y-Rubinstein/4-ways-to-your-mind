// בדיקות סטטיות על כל הקוד (כולל פונקציות עזר): תחביר ← בטיחות ← אסור ← מוסווה.
// החלטות 2, 3, 10, 25, 28, 29, 53, 55.
// שני מעברים: על העץ כפי שנכתב (if/switch/השוואה, טרנרי, לולאות — כללים ליטרליים),
// ועל העץ המנורמל (בטיחות ותנאי מוסווה לפי מה שהקוד עושה, לא לפי איך שהוא כתוב).
import {
  calledMethod, declaredNames, isPropertyKey, memberName, parseSolution, patternNames, staticKeyName,
  unwrapParens, walk, type AnyNode, type Program,
} from './ast';
import { analyzeFlow, type Flow } from './flow';
import { constValue, normalize, NOT_CONST } from './normalize';
import { TEXTS } from './texts';

export type RuleFinding =
  | { kind: 'syntax'; message: string }
  | { kind: 'unsafe'; message: string; what: string }
  | { kind: 'banned'; message: string; what: string }
  | { kind: 'disguised'; message: string; what: string };

/** החלטות 25, 53: מזהים שנותנים גישה לרשת, להרצת קוד, לסביבה, לטיימרים או לשרשרת הפרוטוטייפ. */
export const UNSAFE_IDENTIFIERS: ReadonlySet<string> = new Set([
  'eval', 'Function', 'fetch', 'XMLHttpRequest', 'importScripts', 'postMessage', 'self',
  'globalThis', 'window', 'document', 'WebSocket', 'require', 'process', 'Worker',
  'Reflect', 'Proxy', 'setTimeout', 'setInterval', 'queueMicrotask',
]);
/** החלטות 25, 53: מאפיינים שמובילים לבנאי Function או לשרשרת הפרוטוטייפ. */
export const UNSAFE_PROPERTIES: ReadonlySet<string> = new Set([
  'constructor', '__proto__', 'prototype', 'getPrototypeOf', 'setPrototypeOf',
]);
/** משתנה השמירה שהמריץ מזריק (execute.ts) — אסור למשתמש לגעת בו. */
export const GUARD_PREFIX = '__fw';

const COMPARISON = new Set(['==', '===', '!=', '!==', '<', '>', '<=', '>=']);
const NUMERIC_BINARY = new Set(['+', '-', '*', '/', '%', '**', '&', '|', '^', '<<', '>>', '>>>']);
const NUMERIC_UNARY = new Set(['+', '-', '~']);
const LOGICAL_ASSIGNMENT = new Set(['&&=', '||=', '??=']);

/** החלטה 55: קריאות שכל תפקידן לענות על שאלה של כן/לא, או לבחור לפי תשובה כזו. */
const QUESTION_METHODS = new Set([
  'includes', 'find', 'findIndex', 'findLast', 'findLastIndex', 'some', 'every', 'localeCompare',
]);
const QUESTION_NUMBER_FUNCTIONS = new Set(['isInteger', 'isSafeInteger', 'isNaN', 'isFinite']);
const QUESTION_GLOBALS = new Set(['isNaN', 'isFinite']);
/** מחזירות מיקום; תנאי מוסווה כשהמיקום משמש בחשבון או כאינדקס. */
const POSITION_METHODS = new Set(['indexOf', 'lastIndexOf', 'search']);
/** קריאות שמחזירות בוליאני; תנאי מוסווה כשהתוצאה משמשת כמספר או כמפתח. */
const BOOLEAN_METHODS = new Set(['has', 'test', 'startsWith', 'endsWith', 'hasOwnProperty', 'isArray']);

export function isUnsafeName(name: string): boolean {
  return UNSAFE_PROPERTIES.has(name) || /^__.*__$/.test(name);
}

/** הערך משמש כמספר: אופרנד של פעולה חשבונית/ביטית או של +/-/~ אונרי (החלטות 10, 28). */
function isUsedAsNumber(parent: AnyNode | null): boolean {
  if (!parent) return false;
  if (parent.type === 'BinaryExpression') return NUMERIC_BINARY.has(parent.operator);
  if (parent.type === 'UnaryExpression') return NUMERIC_UNARY.has(parent.operator);
  if (parent.type === 'AssignmentExpression') return parent.operator !== '=' && !LOGICAL_ASSIGNMENT.has(parent.operator);
  return false;
}

/** הערך משמש כמפתח או כאינדקס: `t[v]`, `a.at(v)` (החלטה 55). */
function isUsedAsKey(node: AnyNode, parent: AnyNode | null): boolean {
  if (!parent) return false;
  if (parent.type === 'MemberExpression') return parent.computed && parent.property === node;
  if (parent.type === 'CallExpression') {
    const method = calledMethod(parent);
    return (method === 'at' || method === 'charAt') && parent.arguments.includes(node as never);
  }
  return false;
}

function isTrueLiteral(node: AnyNode | null | undefined): boolean {
  return !!node && node.type === 'Literal' && node.value === true;
}

/** ביטוי שתוצאתו בוליאנית: השוואה, !, in, instanceof, Boolean(...), .has(...) וכו'. */
function isBooleanish(node: AnyNode): boolean {
  const inner = unwrapParens(node);
  if (inner.type === 'UnaryExpression') return inner.operator === '!';
  if (inner.type === 'BinaryExpression') {
    return COMPARISON.has(inner.operator) || inner.operator === 'in' || inner.operator === 'instanceof';
  }
  if (inner.type === 'CallExpression') {
    if (inner.callee.type === 'Identifier' && (inner.callee.name === 'Boolean' || QUESTION_GLOBALS.has(inner.callee.name))) return true;
    const method = calledMethod(inner);
    return method !== null && (BOOLEAN_METHODS.has(method) || QUESTION_METHODS.has(method) || QUESTION_NUMBER_FUNCTIONS.has(method));
  }
  return false;
}

/** האם בגוף (בלי פונקציות פנימיות) יש החזרה או השמה. */
function assignsOrReturns(body: AnyNode): boolean {
  let found = false;
  const visit = (node: AnyNode) => {
    if (found) return;
    if (node.type === 'ReturnStatement' || node.type === 'AssignmentExpression' || node.type === 'UpdateExpression') {
      found = true;
      return;
    }
    if (node.type === 'FunctionExpression' || node.type === 'ArrowFunctionExpression' || node.type === 'FunctionDeclaration') return;
    const record = node as unknown as Record<string, unknown>;
    for (const key of Object.keys(record)) {
      const value = record[key];
      if (Array.isArray(value)) value.forEach((v) => v && typeof v === 'object' && 'type' in v && visit(v as AnyNode));
      else if (value && typeof value === 'object' && 'type' in value && key !== 'loc') visit(value as AnyNode);
    }
  };
  visit(body);
  return found;
}

function references(node: AnyNode, names: readonly string[]): boolean {
  let found = false;
  walk(node, (n, parent) => {
    if (n.type === 'Identifier' && names.includes(n.name) && !isPropertyKey(n, parent)) found = true;
  });
  return found;
}

/** מפתח שנבנה מטקסט: מחרוזת, template, String(...), fromCharCode, join וכו'. */
function buildsString(node: AnyNode): boolean {
  let found = false;
  walk(node, (n) => {
    if (n.type === 'TemplateLiteral' || (n.type === 'Literal' && typeof n.value === 'string')) found = true;
    if (n.type === 'CallExpression') {
      const method = calledMethod(n);
      if (method !== null && ['fromCharCode', 'toString', 'join', 'concat', 'replace', 'replaceAll', 'slice', 'repeat', 'reverse'].includes(method)) found = true;
      if (n.callee.type === 'Identifier' && n.callee.name === 'String') found = true;
    }
  });
  return found;
}

interface Collector {
  unsafe(what: string): void;
  banned(what: string, message: string): void;
  disguised(at: AnyNode, what: string, message: string): void;
}

/** מעבר 1: על הקוד כפי שנכתב — הכללים הליטרליים (החלטות 2, 28, 29) ובטיחות בסיסית. */
function checkWritten(program: Program, c: Collector): void {
  walk(program, (node, parent) => {
    switch (node.type) {
      case 'Identifier':
        if (isPropertyKey(node, parent)) break;
        if (UNSAFE_IDENTIFIERS.has(node.name) || node.name.startsWith(GUARD_PREFIX)) c.unsafe(node.name);
        break;
      case 'ImportExpression':
        c.unsafe('import()');
        break;
      case 'IfStatement':
        c.banned('if', TEXTS.bannedIf);
        break;
      case 'SwitchStatement':
        c.banned('switch', TEXTS.bannedSwitch);
        break;
      case 'BinaryExpression':
        if (COMPARISON.has(node.operator)) {
          if (isUsedAsNumber(parent)) c.disguised(node, 'boolean-arithmetic', TEXTS.booleanArithmetic);
          else if (isUsedAsKey(node, parent)) c.disguised(node, 'boolean-key', TEXTS.booleanKey);
          else c.banned(node.operator, TEXTS.bannedComparison(node.operator));
        }
        break;
      case 'ConditionalExpression':
        c.disguised(node, '?:', TEXTS.ternary);
        break;
      case 'LogicalExpression':
        c.disguised(node, node.operator, TEXTS.logical(node.operator));
        break;
      case 'AssignmentExpression':
        if (LOGICAL_ASSIGNMENT.has(node.operator)) c.disguised(node, node.operator, TEXTS.logicalAssignment(node.operator));
        break;
      case 'WhileStatement':
        if (!isTrueLiteral(node.test)) c.disguised(node, 'while', TEXTS.loop('while'));
        break;
      case 'DoWhileStatement':
        if (!isTrueLiteral(node.test)) c.disguised(node, 'do-while', TEXTS.loop('do-while'));
        break;
      case 'ForStatement':
        if (node.test && !isTrueLiteral(node.test)) c.disguised(node, 'for', TEXTS.loop('for'));
        break;
      default:
        break;
    }
  });
}

/** מעבר 2: על העץ המנורמל — בטיחות ותנאי מוסווה לפי ההתנהגות (החלטות 53, 55). */
function checkBehavior(program: Program, flow: Flow, c: Collector): void {
  // מזהה מקומי ← האתחול שלו, כדי לראות מאיפה הגיע מפתח מחושב
  const inits = new Map<string, AnyNode>();
  const counts = new Map<string, number>();
  for (const name of declaredNames(program)) counts.set(name, (counts.get(name) ?? 0) + 1);
  walk(program, (node) => {
    if (node.type === 'VariableDeclarator' && node.id.type === 'Identifier' && node.init) inits.set(node.id.name, node.init);
  });

  walk(program, (node, parent) => {
    switch (node.type) {
      // ── בטיחות ──
      case 'Identifier':
        if (!isPropertyKey(node, parent) && UNSAFE_IDENTIFIERS.has(node.name)) c.unsafe(node.name);
        break;
      case 'Literal':
        if (typeof node.value === 'string' && isUnsafeName(node.value)) c.unsafe(node.value);
        break;
      case 'TemplateLiteral': {
        const value = constValue(node);
        if (typeof value === 'string' && isUnsafeName(value)) c.unsafe(value);
        break;
      }
      case 'MemberExpression': {
        const key = node.computed ? constValue(node.property) : memberName(node);
        if (typeof key === 'string' && isUnsafeName(key)) c.unsafe(key);
        if (key === NOT_CONST && !flow.isTainted(node.property)) {
          // מפתח מחושב שנבנה מטקסט ולא תלוי ב-x — דרך להסתיר "constructor"
          const property = unwrapParens(node.property);
          const source = property.type === 'Identifier' && counts.get(property.name) === 1 ? inits.get(property.name) : property;
          if (source && buildsString(source)) c.unsafe('computed-key');
        }
        if (key === 'is' && unwrapParens(node.object).type === 'Identifier'
          && (unwrapParens(node.object) as { name: string }).name === 'Object') {
          c.disguised(node, 'Object.is', TEXTS.objectIs);
        }
        if (node.optional) c.disguised(node, '?.', TEXTS.optionalChain);
        break;
      }
      case 'ObjectPattern':
        for (const prop of node.properties) {
          if (prop.type !== 'Property') continue;
          const key = prop.computed ? constValue(prop.key) : staticKeyName(prop);
          if (typeof key === 'string' && isUnsafeName(key)) c.unsafe(key);
          if (prop.computed && key === NOT_CONST) c.unsafe('computed-key');
        }
        break;
      case 'ObjectExpression': {
        const keys = node.properties.map((p) => (p.type === 'Property' ? (p.computed ? constValue(p.key) : staticKeyName(p)) : null));
        for (const key of keys) if (typeof key === 'string' && /^__.*__$/.test(key)) c.unsafe(key);
        // { true: 7, false: 5 } — טבלה שהמפתחות שלה הם תשובות של כן/לא
        if (keys.some((k) => String(k) === 'true') && keys.some((k) => String(k) === 'false')) {
          c.disguised(node, 'boolean-key', TEXTS.booleanKey);
        }
        break;
      }

      // ── תנאי מוסווה ──
      case 'UnaryExpression':
        if (node.operator === '!' && constValue(node.argument) === NOT_CONST) c.disguised(node, '!', TEXTS.not);
        break;
      case 'BinaryExpression':
        if (node.operator === 'in') c.disguised(node, 'in', TEXTS.question('in'));
        if (node.operator === 'instanceof' && (isUsedAsNumber(parent) || isUsedAsKey(node, parent))) {
          c.disguised(node, 'boolean-arithmetic', TEXTS.booleanArithmetic);
        }
        break;
      case 'CallExpression': {
        if (node.optional) c.disguised(node, '?.', TEXTS.optionalChain);
        const callee = unwrapParens(node.callee);
        const method = calledMethod(node);
        const owner = callee.type === 'MemberExpression' ? unwrapParens(callee.object) : null;
        const isNumberStatic = owner?.type === 'Identifier' && owner.name === 'Number';
        // המיקום בקוד של מתודה הוא המקום שבו השם שלה כתוב, לא תחילת האובייקט שעליו היא נקראת
        const at = callee.type === 'MemberExpression' ? callee.property : node;
        if (callee.type === 'Identifier' && QUESTION_GLOBALS.has(callee.name)) {
          c.disguised(node, callee.name, TEXTS.question(callee.name));
        } else if (method !== null && isNumberStatic && QUESTION_NUMBER_FUNCTIONS.has(method)) {
          c.disguised(at, `Number.${method}`, TEXTS.question(`Number.${method}`));
        } else if (method !== null && QUESTION_METHODS.has(method)) {
          c.disguised(at, method, TEXTS.question(method));
        } else if (method !== null && POSITION_METHODS.has(method) && (isUsedAsNumber(parent) || isUsedAsKey(node, parent))) {
          c.disguised(at, method, TEXTS.position(method));
        } else if (isBooleanish(node) && (isUsedAsNumber(parent) || isUsedAsKey(node, parent))) {
          c.disguised(node, 'boolean-arithmetic', TEXTS.booleanArithmetic);
        }
        break;
      }
      case 'TryStatement':
        if (node.handler && assignsOrReturns(node.handler.body)) c.disguised(node, 'try/catch', TEXTS.tryCatch);
        break;
      case 'ForOfStatement':
      case 'ForInStatement': {
        // לולאה שרצה או לא רצה לפי x, ורק דורסת ערך או מחזירה: `for (const _ of Array(x - 5)) r = 5`
        const loopVars = patternNames(node.left);
        if (flow.isTainted(node.right) && !references(node.body, loopVars) && assignsOrReturns(node.body)) {
          const kind = node.type === 'ForOfStatement' ? 'for-of' : 'for-in';
          c.disguised(node, kind, TEXTS.loopAsBranch(kind));
        }
        break;
      }
      default:
        break;
    }
  });
}

/** תוצאת הבדיקה הסטטית, יחד עם העץ ועם הנרמול — כדי שהסיווג לא יפענח וינרמל שוב. */
export interface Inspection {
  readonly finding: RuleFinding | null;
  /** העץ כפי שנכתב. חסר רק כשיש שגיאת תחביר. */
  readonly program?: Program;
  readonly source?: string;
  /** העץ המנורמל וניתוח הזרימה שלו. חסרים כשהבדיקה נעצרה לפני הנרמול, או כשהנרמול נכשל. */
  readonly normalized?: Program;
  readonly flow?: Flow;
}

export function checkRules(code: string): RuleFinding | null {
  return inspect(code).finding;
}

export function inspect(code: string): Inspection {
  const parsed = parseSolution(code);
  if (!parsed.ok) {
    return { finding: { kind: 'syntax', message: parsed.empty ? TEXTS.empty : TEXTS.syntax(parsed.error) } };
  }

  let unsafe: RuleFinding | undefined;
  let banned: RuleFinding | undefined;
  // מבין התנאים המוסווים — הראשון לפי מיקומו בקוד
  let disguised: { at: number; finding: RuleFinding } | undefined;
  const collector: Collector = {
    unsafe(what) {
      unsafe ??= { kind: 'unsafe', what, message: TEXTS.unsafe(what) };
    },
    banned(what, message) {
      banned ??= { kind: 'banned', what, message };
    },
    disguised(at, what, message) {
      if (!disguised || at.start < disguised.at) disguised = { at: at.start, finding: { kind: 'disguised', what, message } };
    },
  };

  checkWritten(parsed.program, collector);
  let normalized: Program | undefined;
  let flow: Flow | undefined;
  if (!unsafe) {
    try {
      const tree = normalize(parsed.program);
      const treeFlow = analyzeFlow(tree);
      checkBehavior(tree, treeFlow, collector);
      normalized = tree;
      flow = treeFlow;
    } catch {
      // הנרמול לא אמור להיכשל; אם נכשל — נשארים עם הבדיקות על הקוד כפי שנכתב
    }
  }

  return {
    finding: unsafe ?? banned ?? disguised?.finding ?? null,
    program: parsed.program, source: parsed.source, normalized, flow,
  };
}
