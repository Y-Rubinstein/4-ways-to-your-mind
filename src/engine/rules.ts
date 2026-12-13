// בדיקות סטטיות על כל הקוד (כולל פונקציות עזר): תחביר ← בטיחות ← אסור ← מוסווה.
// החלטות 2, 3, 10, 25, 28, 29.
import { memberName, parseSolution, walk, type AnyNode } from './ast';
import { TEXTS } from './texts';

export type RuleFinding =
  | { kind: 'syntax'; message: string }
  | { kind: 'unsafe'; message: string; what: string }
  | { kind: 'banned'; message: string; what: string }
  | { kind: 'disguised'; message: string; what: string };

/** החלטה 25: מזהים שנותנים גישה לרשת, להרצת קוד או לסביבה. */
export const UNSAFE_IDENTIFIERS: ReadonlySet<string> = new Set([
  'eval', 'Function', 'fetch', 'XMLHttpRequest', 'importScripts', 'postMessage', 'self',
  'globalThis', 'window', 'document', 'WebSocket', 'require', 'process', 'Worker',
]);
/** החלטה 25: מאפיינים שמובילים לבנאי Function או לשרשרת הפרוטוטייפ. */
export const UNSAFE_PROPERTIES: ReadonlySet<string> = new Set(['constructor', '__proto__']);
/** משתנה השמירה שהמריץ מזריק (execute.ts) — אסור למשתמש לגעת בו. */
export const GUARD_PREFIX = '__fw';

const COMPARISON = new Set(['==', '===', '!=', '!==', '<', '>', '<=', '>=']);
const NUMERIC_BINARY = new Set(['+', '-', '*', '/', '%', '**', '&', '|', '^', '<<', '>>', '>>>']);
const NUMERIC_UNARY = new Set(['+', '-', '~']);
const LOGICAL_ASSIGNMENT = new Set(['&&=', '||=', '??=']);

function isPropertyKey(node: AnyNode, parent: AnyNode | null): boolean {
  if (!parent) return false;
  switch (parent.type) {
    case 'MemberExpression':
      return !parent.computed && parent.property === node;
    case 'Property':
      return !parent.computed && parent.key === node && parent.value !== node;
    case 'MethodDefinition':
    case 'PropertyDefinition':
      return !parent.computed && parent.key === node;
    default:
      return false;
  }
}

/** השוואה שתוצאתה משמשת כמספר: `(x==5)*7` (החלטות 10, 28). */
function isUsedAsNumber(parent: AnyNode | null): boolean {
  if (!parent) return false;
  if (parent.type === 'BinaryExpression') return NUMERIC_BINARY.has(parent.operator);
  if (parent.type === 'UnaryExpression') return NUMERIC_UNARY.has(parent.operator);
  return false;
}

function isTrueLiteral(node: AnyNode | null | undefined): boolean {
  return !!node && node.type === 'Literal' && node.value === true;
}

export function checkRules(code: string): RuleFinding | null {
  const parsed = parseSolution(code);
  if (!parsed.ok) {
    return { kind: 'syntax', message: parsed.empty ? TEXTS.empty : TEXTS.syntax(parsed.error) };
  }

  // הממצא הראשון מכל סוג, לפי סדר הופעתו בקוד
  const found: { unsafe?: RuleFinding; banned?: RuleFinding; disguised?: RuleFinding } = {};
  const flagUnsafe = (what: string) => {
    found.unsafe ??= { kind: 'unsafe', what, message: TEXTS.unsafe(what) };
  };
  const flagBanned = (what: string, message: string) => {
    found.banned ??= { kind: 'banned', what, message };
  };
  const flagDisguised = (what: string, message: string) => {
    found.disguised ??= { kind: 'disguised', what, message };
  };

  walk(parsed.program, (node, parent) => {
    switch (node.type) {
      // ── בטיחות ──
      case 'Identifier':
        if (isPropertyKey(node, parent)) break;
        if (UNSAFE_IDENTIFIERS.has(node.name) || node.name.startsWith(GUARD_PREFIX)) flagUnsafe(node.name);
        break;
      case 'ImportExpression':
        flagUnsafe('import()');
        break;
      case 'MemberExpression': {
        const name = memberName(node);
        if (name !== null && UNSAFE_PROPERTIES.has(name)) flagUnsafe(name);
        if (name === 'is' && node.object.type === 'Identifier' && node.object.name === 'Object') {
          flagDisguised('Object.is', TEXTS.objectIs);
        }
        break;
      }

      // ── if / switch / השוואה ──
      case 'IfStatement':
        flagBanned('if', TEXTS.bannedIf);
        break;
      case 'SwitchStatement':
        flagBanned('switch', TEXTS.bannedSwitch);
        break;
      case 'BinaryExpression':
        if (COMPARISON.has(node.operator)) {
          if (isUsedAsNumber(parent)) flagDisguised('boolean-arithmetic', TEXTS.booleanArithmetic);
          else flagBanned(node.operator, TEXTS.bannedComparison(node.operator));
        }
        break;

      // ── תנאי מוסווה ──
      case 'ConditionalExpression':
        flagDisguised('?:', TEXTS.ternary);
        break;
      case 'LogicalExpression':
        flagDisguised(node.operator, TEXTS.logical(node.operator));
        break;
      case 'AssignmentExpression':
        if (LOGICAL_ASSIGNMENT.has(node.operator)) {
          flagDisguised(node.operator, TEXTS.logicalAssignment(node.operator));
        }
        break;
      case 'WhileStatement':
        if (!isTrueLiteral(node.test)) flagDisguised('while', TEXTS.loop('while'));
        break;
      case 'DoWhileStatement':
        if (!isTrueLiteral(node.test)) flagDisguised('do-while', TEXTS.loop('do-while'));
        break;
      case 'ForStatement':
        if (node.test && !isTrueLiteral(node.test)) flagDisguised('for', TEXTS.loop('for'));
        break;
      default:
        break;
    }
  });

  return found.unsafe ?? found.banned ?? found.disguised ?? null;
}
