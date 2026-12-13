// פענוח הקוד של המשתמש ומעבר על עץ התחביר (acorn).
import { parse, type AnyNode, type Program } from 'acorn';

export type { AnyNode, Program };

export type ParseResult =
  | { ok: true; program: Program; source: string }
  | { ok: false; error: string; empty: boolean };

/**
 * מפענח פתרון. אם הקוד לא מתפרש כתוכנית, מנסה שוב כביטוי עטוף בסוגריים,
 * כדי ש-`{5:7, 7:5}[x]` (כמו בטבלה של החלטה 11) יתפרש כאובייקט ולא כבלוק (החלטה 24).
 * `source` הוא הטקסט שפוענח בפועל, וכל המיקומים בעץ מתייחסים אליו.
 */
export function parseSolution(code: string, preserveParens = false): ParseResult {
  if (code.trim() === '') return { ok: false, error: 'empty', empty: true };
  const options = { ecmaVersion: 'latest', sourceType: 'script', preserveParens } as const;
  try {
    return { ok: true, program: parse(code, options), source: code };
  } catch (first) {
    const wrapped = `(${code.replace(/[\s;]+$/, '')}\n)`;
    try {
      const program = parse(wrapped, options);
      if (program.body.length === 1 && program.body[0].type === 'ExpressionStatement') {
        return { ok: true, program, source: wrapped };
      }
    } catch {
      // נחזיר את השגיאה המקורית, שמתייחסת לקוד כפי שנכתב
    }
    return { ok: false, error: first instanceof Error ? first.message : String(first), empty: false };
  }
}

export function isNode(value: unknown): value is AnyNode {
  return typeof value === 'object' && value !== null && typeof (value as { type?: unknown }).type === 'string';
}

const SKIP_KEYS = new Set(['type', 'start', 'end', 'loc', 'range']);

export type Visitor = (node: AnyNode, parent: AnyNode | null, depth: number) => void;

/** מעבר עומק-תחילה על כל הצמתים, כולל פונקציות עזר. */
export function walk(root: AnyNode, visit: Visitor): void {
  const step = (node: AnyNode, parent: AnyNode | null, depth: number): void => {
    visit(node, parent, depth);
    const record = node as unknown as Record<string, unknown>;
    for (const key of Object.keys(record)) {
      if (SKIP_KEYS.has(key)) continue;
      const value = record[key];
      if (Array.isArray(value)) {
        for (const item of value) if (isNode(item)) step(item, node, depth + 1);
      } else if (isNode(value)) {
        step(value, node, depth + 1);
      }
    }
  };
  step(root, null, 0);
}

/** שם מאפיין של MemberExpression: מזהה לא מחושב או מחרוזת ליטרלית. */
export function memberName(node: AnyNode): string | null {
  if (node.type !== 'MemberExpression') return null;
  const prop = node.property;
  if (!node.computed && prop.type === 'Identifier') return prop.name;
  if (node.computed && prop.type === 'Literal' && typeof prop.value === 'string') return prop.value;
  return null;
}

/** שם המתודה שנקראת: `a.b(...)` → "b". */
export function calledMethod(node: AnyNode): string | null {
  if (node.type !== 'CallExpression') return null;
  return memberName(node.callee);
}

export function isNumber(node: AnyNode, value?: number): boolean {
  return node.type === 'Literal' && typeof node.value === 'number' && (value === undefined || node.value === value);
}

/** מסיר עטיפת סוגריים (כשמפענחים עם preserveParens). */
export function unwrapParens(node: AnyNode): AnyNode {
  let current = node;
  while (current.type === 'ParenthesizedExpression') current = current.expression;
  return current;
}

/** העתקה עמוקה של עץ (או תת-עץ). ערכים שאינם צמתים (RegExp, bigint) נשמרים כמו שהם. */
export function cloneNode<T>(value: T): T {
  if (Array.isArray(value)) return value.map((item) => cloneNode(item)) as T;
  if (isNode(value)) {
    const out: Record<string, unknown> = {};
    for (const [key, child] of Object.entries(value as unknown as Record<string, unknown>)) {
      out[key] = key === 'loc' ? child : cloneNode(child);
    }
    return out as T;
  }
  if (typeof value === 'object' && value !== null && !(value instanceof RegExp)) {
    // value של TemplateElement ({ raw, cooked }) וכדומה
    return { ...(value as object) } as T;
  }
  return value;
}

/** כל השמות שתבנית (מזהה, פירוק, ברירת מחדל, rest) מצהירה עליהם. */
export function patternNames(pattern: AnyNode | null | undefined, out: string[] = []): string[] {
  if (!pattern) return out;
  switch (pattern.type) {
    case 'Identifier':
      out.push(pattern.name);
      break;
    case 'ObjectPattern':
      for (const prop of pattern.properties) {
        if (prop.type === 'RestElement') patternNames(prop.argument, out);
        else patternNames(prop.value, out);
      }
      break;
    case 'ArrayPattern':
      for (const element of pattern.elements) patternNames(element, out);
      break;
    case 'AssignmentPattern':
      patternNames(pattern.left, out);
      break;
    case 'RestElement':
      patternNames(pattern.argument, out);
      break;
    case 'VariableDeclaration':
      for (const decl of pattern.declarations) patternNames(decl.id, out);
      break;
    default:
      break;
  }
  return out;
}

/** מזהה שמשמש כשם מאפיין (`a.b`, `{ b: 1 }`, מתודה במחלקה) ולא כהפניה למשתנה. */
export function isPropertyKey(node: AnyNode, parent: AnyNode | null): boolean {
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

/** כל שמות ההצהרות בתוכנית: משתנים, פרמטרים, פונקציות, מחלקות ופרמטר של catch. */
export function declaredNames(program: AnyNode): string[] {
  const names: string[] = [];
  walk(program, (node) => {
    switch (node.type) {
      case 'VariableDeclarator':
        patternNames(node.id, names);
        break;
      case 'FunctionDeclaration':
      case 'FunctionExpression':
      case 'ArrowFunctionExpression':
        if (node.type !== 'ArrowFunctionExpression' && node.id) names.push(node.id.name);
        for (const param of node.params) patternNames(param, names);
        break;
      case 'ClassDeclaration':
      case 'ClassExpression':
        if (node.id) names.push(node.id.name);
        break;
      case 'CatchClause':
        patternNames(node.param, names);
        break;
      default:
        break;
    }
  });
  return names;
}

/** שם מפתח של Property / MethodDefinition / PropertyDefinition, כשהוא ידוע בלי הרצה. */
export function staticKeyName(node: AnyNode): string | null {
  if (node.type !== 'Property' && node.type !== 'MethodDefinition' && node.type !== 'PropertyDefinition') return null;
  const key = node.key;
  if (!node.computed && key.type === 'Identifier') return key.name;
  if (key.type === 'Literal' && (typeof key.value === 'string' || typeof key.value === 'number')) return String(key.value);
  return null;
}
