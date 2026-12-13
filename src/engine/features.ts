// תכונות מבניות של הפתרון, מתוך עץ התחביר (שכבה 1, החלטה 9).
import { calledMethod, isNumber, memberName, walk, type AnyNode, type Program } from './ast';

export interface Features {
  /** toString(2), parseInt(..., 2), ליטרל 0b, או מחרוזת ביטים עם 101/111 */
  readonly binaryFlip: boolean;
  /** פירוק לספרות: split, או [...String(...)] */
  readonly digitSplit: boolean;
  /** צבירה: reduce או חיבור */
  readonly digitSummation: boolean;
  readonly modTen: boolean;
  readonly divTen: boolean;
  /** אובייקט עם המפתחות 5 ו-7, new Map, או class */
  readonly mapping: boolean;
  /** replace, filter, delete או splice */
  readonly complement: boolean;
  /** גישה מחושבת למערך או למחרוזת ליטרליים, .at או .charAt */
  readonly arrayIndex: boolean;
  /** Math.* שאינו floor, trunc או round */
  readonly mathFunction: boolean;
  /** מספר הפעולות הביטיות */
  readonly bitwiseOps: number;
  readonly modulo: boolean;
  /** חלוקה במשהו שאינו מספר קבוע (למשל x), או x ** -1 */
  readonly reciprocal: boolean;
  readonly power: boolean;
  readonly additive: boolean;
  /** מספר הפעולות החשבוניות (+ - * / % **) */
  readonly arithmeticOps: number;
  /** 5 ו-7 עצמם באותה שרשרת פעולות או באותו מערך (החלטות 11, 27) */
  readonly usesFiveAndSeven: boolean;
}

const BITWISE = new Set(['&', '|', '^', '<<', '>>', '>>>']);
const ARITHMETIC = new Set(['+', '-', '*', '/', '%', '**']);
const MATH_ROUNDING = new Set(['floor', 'trunc', 'round']);
const COMPLEMENT_METHODS = new Set(['replace', 'replaceAll', 'filter', 'splice', 'delete']);
const INDEX_METHODS = new Set(['at', 'charAt']);

/** סוג השרשרת: פעולות מאותו סוג נחשבות פעולה אחת לעניין "מכלילה". */
function chainClass(operator: string): string | null {
  if (operator === '+' || operator === '-') return 'add';
  if (operator === '*' || operator === '/' || operator === '%') return 'mul';
  if (operator === '<<' || operator === '>>' || operator === '>>>') return 'shift';
  if (operator === '**' || operator === '^' || operator === '&' || operator === '|') return operator;
  return null;
}

function chainLeaves(node: AnyNode, cls: string): AnyNode[] {
  if (node.type === 'BinaryExpression' && chainClass(node.operator) === cls) {
    return [...chainLeaves(node.left, cls), ...chainLeaves(node.right, cls)];
  }
  return [node];
}

function hasFiveAndSeven(nodes: readonly (AnyNode | null)[]): boolean {
  return nodes.some((n) => n !== null && isNumber(n, 5)) && nodes.some((n) => n !== null && isNumber(n, 7));
}

function isBitString(value: string): boolean {
  return /^[01]+$/.test(value) && /101|111/.test(value);
}

function isLiteralSequence(node: AnyNode, arrayNames: ReadonlySet<string>): boolean {
  if (node.type === 'ArrayExpression' || node.type === 'TemplateLiteral') return true;
  if (node.type === 'Literal') return typeof node.value === 'string';
  return node.type === 'Identifier' && arrayNames.has(node.name);
}

function isStringified(node: AnyNode): boolean {
  if (node.type === 'TemplateLiteral') return true;
  if (node.type === 'CallExpression') {
    if (node.callee.type === 'Identifier' && node.callee.name === 'String') return true;
    return calledMethod(node) === 'toString';
  }
  return false;
}

function propertyKeyNumber(node: AnyNode): number | null {
  if (node.type !== 'Property') return null;
  const key = node.key;
  if (key.type !== 'Literal') return null;
  const value = Number(key.value);
  return typeof key.value === 'number' || typeof key.value === 'string' ? value : null;
}

export function extractFeatures(program: Program): Features {
  // משתנים שאותחלו למערך או למחרוזת ליטרליים: `const a = [...]; a[x]`
  const arrayNames = new Set<string>();
  walk(program, (node) => {
    if (node.type === 'VariableDeclarator' && node.id.type === 'Identifier' && node.init) {
      const init = node.init;
      if (init.type === 'ArrayExpression' || (init.type === 'Literal' && typeof init.value === 'string')) {
        arrayNames.add(node.id.name);
      }
    }
  });

  let binaryFlip = false;
  let digitSplit = false;
  let digitSummation = false;
  let modTen = false;
  let divTen = false;
  let mapping = false;
  let complement = false;
  let arrayIndex = false;
  let mathFunction = false;
  let bitwiseOps = 0;
  let modulo = false;
  let reciprocal = false;
  let power = false;
  let additive = false;
  let arithmeticOps = 0;
  let usesFiveAndSeven = false;

  const binaryOperator = (operator: string, right: AnyNode) => {
    if (BITWISE.has(operator)) bitwiseOps += 1;
    if (ARITHMETIC.has(operator)) arithmeticOps += 1;
    if (operator === '+' || operator === '-') additive = true;
    if (operator === '%') {
      modulo = true;
      if (isNumber(right, 10)) modTen = true;
    }
    if (operator === '/') {
      if (isNumber(right, 10)) divTen = true;
      if (!isNumber(right)) reciprocal = true;
    }
    if (operator === '**') {
      power = true;
      if (right.type === 'UnaryExpression' && right.operator === '-' && isNumber(right.argument)) reciprocal = true;
    }
  };

  walk(program, (node) => {
    switch (node.type) {
      case 'BinaryExpression': {
        binaryOperator(node.operator, node.right);
        if (node.operator === '+') digitSummation = true;
        const cls = chainClass(node.operator);
        if (cls && hasFiveAndSeven(chainLeaves(node, cls))) usesFiveAndSeven = true;
        break;
      }
      case 'AssignmentExpression':
        if (node.operator !== '=') binaryOperator(node.operator.slice(0, -1), node.right);
        break;
      case 'UnaryExpression':
        if (node.operator === '~') bitwiseOps += 1;
        if (node.operator === 'delete') complement = true;
        break;
      case 'Literal':
        if (typeof node.value === 'number' && node.raw && /^0[bB]/.test(node.raw)) binaryFlip = true;
        if (typeof node.value === 'string' && isBitString(node.value)) binaryFlip = true;
        break;
      case 'TemplateElement':
        if (isBitString(node.value.cooked ?? node.value.raw)) binaryFlip = true;
        break;
      case 'ArrayExpression':
        if (hasFiveAndSeven(node.elements as (AnyNode | null)[])) usesFiveAndSeven = true;
        break;
      case 'ObjectExpression': {
        const keys = node.properties.map(propertyKeyNumber);
        if (keys.includes(5) && keys.includes(7)) mapping = true;
        break;
      }
      case 'NewExpression':
        if (node.callee.type === 'Identifier' && /^(Weak)?Map$/.test(node.callee.name)) mapping = true;
        break;
      case 'ClassDeclaration':
      case 'ClassExpression':
        mapping = true;
        break;
      case 'SpreadElement':
        if (isStringified(node.argument)) digitSplit = true;
        break;
      case 'MemberExpression':
        if (node.computed && isLiteralSequence(node.object, arrayNames)) arrayIndex = true;
        if (node.object.type === 'Identifier' && node.object.name === 'Math') {
          const name = memberName(node);
          if (name !== null && !MATH_ROUNDING.has(name)) mathFunction = true;
        }
        break;
      case 'CallExpression': {
        const method = calledMethod(node);
        const args = node.arguments;
        if (method === 'toString' && args[0] && isNumber(args[0], 2)) binaryFlip = true;
        const isParseInt = method === 'parseInt' || (node.callee.type === 'Identifier' && node.callee.name === 'parseInt');
        if (isParseInt && args[1] && isNumber(args[1], 2)) binaryFlip = true;
        if (method === 'split') digitSplit = true;
        if (method === 'reduce') digitSummation = true;
        if (method !== null && COMPLEMENT_METHODS.has(method)) complement = true;
        if (method !== null && INDEX_METHODS.has(method)) arrayIndex = true;
        break;
      }
      default:
        break;
    }
  });

  return {
    binaryFlip, digitSplit, digitSummation, modTen, divTen, mapping, complement, arrayIndex,
    mathFunction, bitwiseOps, modulo, reciprocal, power, additive, arithmeticOps, usesFiveAndSeven,
  };
}
