// תכונות מבניות של הפתרון, מתוך עץ התחביר (שכבה 1, החלטות 9, 32, 46–48).
// הכלל: כלי נספר רק כשהוא פועל על ערך שתלוי ב-x (ניתוח זרימה, flow.ts),
// והעץ מנורמל קודם (normalize.ts), כך ש-`const FIVE = 5` ו-`const { abs } = Math` שקופים.
import { calledMethod, isNumber, memberName, staticKeyName, unwrapParens, walk, type AnyNode, type Program } from './ast';
import { analyzeFlow, type Flow } from './flow';
import { constValue, NOT_CONST } from './normalize';

export interface Features {
  /** toString(2) או parseInt(..., 2) על ערך שתלוי ב-x, או ליטרל 0b בפעולה ביטית על x */
  readonly binaryFlip: boolean;
  /** פירוק ערך שתלוי ב-x לספרות: split, או [...String(...)] */
  readonly digitSplit: boolean;
  /** צבירה: reduce על ערך שתלוי ב-x, או חיבור */
  readonly digitSummation: boolean;
  readonly modTen: boolean;
  readonly divTen: boolean;
  /** אובייקט / Map / מחלקה ממפה, שניגשים אליהם לפי מפתח שתלוי ב-x */
  readonly mapping: boolean;
  /** סילוק x מאוסף קבוע: replace, filter, split, delete, splice, new Set */
  readonly complement: boolean;
  /** גישה לרצף קבוע (מערך / מחרוזת) לפי אינדקס שתלוי ב-x, .at או .charAt */
  readonly arrayIndex: boolean;
  /** Math.* (שאינו עיגול) שהארגומנט שלו תלוי ב-x */
  readonly mathFunction: boolean;
  /** מספר הפעולות הביטיות על x (בלי עיגול: `~~`, `| 0`) */
  readonly bitwiseOps: number;
  readonly modulo: boolean;
  /** חלוקה בערך שתלוי ב-x, או x ** -1 */
  readonly reciprocal: boolean;
  readonly power: boolean;
  readonly additive: boolean;
  /** מספר הפעולות החשבוניות (+ - * / % **) על x, בלי פעולות זהות (`+ 0`, `* 1`) ובלי שרשור מחרוזות */
  readonly arithmeticOps: number;
  /** 5 ו-7 עצמם באותה שרשרת פעולות, באותו מערך או כארגומנטים של אותה קריאה (החלטות 11, 27, 48) */
  readonly usesFiveAndSeven: boolean;
}

const BITWISE = new Set(['&', '|', '^', '<<', '>>', '>>>']);
const ARITHMETIC = new Set(['+', '-', '*', '/', '%', '**']);
/** החלטות 32, 48: עיגול אינו "פונקציה מתמטית". */
export const MATH_ROUNDING: ReadonlySet<string> = new Set(['floor', 'trunc', 'round', 'ceil']);
const INDEX_METHODS = new Set(['at', 'charAt']);
/** מתודות שמחזירות שוב רצף (מערך או מחרוזת). */
const SEQUENCE_METHODS = new Set([
  'split', 'slice', 'map', 'concat', 'reverse', 'fill', 'flat', 'flatMap', 'sort', 'toSorted', 'toReversed',
  'padStart', 'padEnd', 'repeat', 'keys', 'values', 'entries', 'toString', 'join', 'substring', 'substr',
]);

/** סוג השרשרת: פעולות מאותו סוג נחשבות פעולה אחת לעניין "מכלילה". */
function chainClass(operator: string): string | null {
  if (operator === '+' || operator === '-') return 'add';
  if (operator === '*' || operator === '/' || operator === '%') return 'mul';
  if (operator === '<<' || operator === '>>' || operator === '>>>') return 'shift';
  if (operator === '**' || operator === '^' || operator === '&' || operator === '|') return operator;
  return null;
}

function chainLeaves(node: AnyNode, cls: string): AnyNode[] {
  const inner = unwrapParens(node);
  if (inner.type === 'BinaryExpression' && chainClass(inner.operator) === cls) {
    return [...chainLeaves(inner.left, cls), ...chainLeaves(inner.right, cls)];
  }
  return [inner];
}

function hasFiveAndSeven(nodes: readonly (AnyNode | null)[]): boolean {
  return nodes.some((n) => n !== null && isNumber(n, 5)) && nodes.some((n) => n !== null && isNumber(n, 7));
}

function isStringified(node: AnyNode): boolean {
  const inner = unwrapParens(node);
  if (inner.type === 'TemplateLiteral') return true;
  if (inner.type === 'CallExpression') {
    if (inner.callee.type === 'Identifier' && inner.callee.name === 'String') return true;
    return calledMethod(inner) === 'toString';
  }
  return false;
}

function isGlobal(node: AnyNode, name: string): boolean {
  const inner = unwrapParens(node);
  return inner.type === 'Identifier' && inner.name === name;
}

function isGlobalMember(node: AnyNode, object: string, property: string): boolean {
  const inner = unwrapParens(node);
  return inner.type === 'MemberExpression' && isGlobal(inner.object, object) && memberName(inner) === property;
}

function isBinaryLiteral(node: AnyNode): boolean {
  const inner = unwrapParens(node);
  return inner.type === 'Literal' && typeof inner.value === 'number' && !!inner.raw && /^0[bB]/.test(inner.raw);
}

/** ערך קבוע מספרי (גם בוליאני: `!!1` הוא 1). */
function constIs(node: AnyNode, value: number): boolean {
  const v = constValue(node);
  return (typeof v === 'number' || typeof v === 'boolean') && Number(v) === value;
}

function isConstString(node: AnyNode): boolean {
  const inner = unwrapParens(node);
  return typeof constValue(inner) === 'string' || inner.type === 'TemplateLiteral';
}

/** מחלקה שממפה בעצמה: שדות או מתודות עם המפתחות 5 ו-7 (החלטה 49). */
function isMappingClass(node: AnyNode): boolean {
  if (node.type !== 'ClassDeclaration' && node.type !== 'ClassExpression') return false;
  const keys = node.body.body.map((member) => {
    if (member.type !== 'MethodDefinition' && member.type !== 'PropertyDefinition') return null;
    const name = member.computed ? constValue(member.key) : staticKeyName(member);
    return name === NOT_CONST || name === null ? null : Number(name);
  });
  return keys.includes(5) && keys.includes(7);
}

export function extractFeatures(program: Program, flow: Flow = analyzeFlow(program)): Features {
  const T = (node: AnyNode | null | undefined) => flow.isTainted(node);

  // מחלקות ממפות, ומשתנים שמחזיקים מיפוי או רצף קבוע
  const mappingClasses = new Set<string>();
  walk(program, (node) => {
    if ((node.type === 'ClassDeclaration' || node.type === 'ClassExpression') && node.id && isMappingClass(node)) {
      mappingClasses.add(node.id.name);
    }
  });
  const mappingNames = new Set<string>();
  const sequenceNames = new Set<string>();

  const isMappingObject = (node: AnyNode): boolean => {
    const inner = unwrapParens(node);
    switch (inner.type) {
      case 'ObjectExpression':
        return true;
      case 'Identifier':
        return mappingNames.has(inner.name) || mappingClasses.has(inner.name);
      case 'NewExpression':
        return isGlobal(inner.callee, 'Map') || isGlobal(inner.callee, 'WeakMap')
          || (inner.callee.type === 'Identifier' && mappingClasses.has(inner.callee.name))
          || (inner.callee.type === 'ClassExpression' && isMappingClass(inner.callee));
      case 'CallExpression':
        return isGlobalMember(inner.callee, 'Object', 'fromEntries');
      case 'ClassExpression':
        return isMappingClass(inner);
      default:
        return false;
    }
  };
  const isSequence = (node: AnyNode): boolean => {
    const inner = unwrapParens(node);
    switch (inner.type) {
      case 'ArrayExpression':
      case 'TemplateLiteral':
        return true;
      case 'Literal':
        return typeof inner.value === 'string';
      case 'Identifier':
        return sequenceNames.has(inner.name);
      case 'NewExpression':
        return isGlobal(inner.callee, 'Array');
      case 'CallExpression': {
        const callee = unwrapParens(inner.callee);
        if (isGlobal(callee, 'Array') || isGlobal(callee, 'String')) return true;
        if (isGlobalMember(callee, 'Array', 'from') || isGlobalMember(callee, 'Array', 'of')) return true;
        const method = calledMethod(inner);
        return callee.type === 'MemberExpression' && method !== null && SEQUENCE_METHODS.has(method)
          && isSequence(callee.object);
      }
      default:
        return false;
    }
  };
  for (let round = 0; round < 3; round += 1) {
    walk(program, (node) => {
      if (node.type !== 'VariableDeclarator' || node.id.type !== 'Identifier' || !node.init) return;
      if (T(node.init)) return;
      if (isMappingObject(node.init)) mappingNames.add(node.id.name);
      else if (isSequence(node.init)) sequenceNames.add(node.id.name);
    });
  }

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

  /** פעולה בינארית (או השמה מצטברת) על ערך שתלוי ב-x. */
  const operation = (operator: string, left: AnyNode, right: AnyNode) => {
    if (!T(left) && !T(right)) return;
    // שרשור מחרוזות אינו פעולה חשבונית (החלטה 48)
    if (operator === '+' && (isConstString(left) || isConstString(right))) return;
    // עיגול בביטים: `| 0`, `^ 0`, `<< 0`, `>> 0`, `>>> 0` (החלטה 48)
    if (BITWISE.has(operator) && (constIs(right, 0) || (operator !== '<<' && operator !== '>>' && operator !== '>>>' && constIs(left, 0)))) return;
    // פעולות זהות (החלטה 47)
    if (operator === '+' && (constIs(left, 0) || constIs(right, 0))) return;
    if (operator === '-' && constIs(right, 0)) return;
    if (operator === '*' && (constIs(left, 1) || constIs(right, 1))) return;
    if ((operator === '/' || operator === '**') && constIs(right, 1)) return;

    if (BITWISE.has(operator)) {
      bitwiseOps += 1;
      if (isBinaryLiteral(left) || isBinaryLiteral(right)) binaryFlip = true;
    }
    if (!ARITHMETIC.has(operator)) return;
    arithmeticOps += 1;
    if (operator === '+' || operator === '-') additive = true;
    if (operator === '+') digitSummation = true;
    if (operator === '%') {
      modulo = true;
      if (constIs(right, 10)) modTen = true;
    }
    if (operator === '/') {
      if (T(left) && constIs(right, 10)) divTen = true;
      if (T(right)) reciprocal = true;
    }
    if (operator === '**') {
      power = true;
      const exponent = constValue(right);
      if (T(left) && typeof exponent === 'number' && exponent < 0) reciprocal = true;
    }
  };

  walk(program, (node, parent) => {
    switch (node.type) {
      case 'BinaryExpression': {
        if (node.left.type === 'PrivateIdentifier') break;
        operation(node.operator, node.left, node.right);
        const cls = chainClass(node.operator);
        if (cls && hasFiveAndSeven(chainLeaves(node, cls))) usesFiveAndSeven = true;
        break;
      }
      case 'AssignmentExpression':
        if (node.operator !== '=' && !['&&=', '||=', '??='].includes(node.operator)) {
          operation(node.operator.slice(0, -1), node.left as AnyNode, node.right);
        }
        break;
      case 'UnaryExpression': {
        if (node.operator === '~' && T(node.argument)) {
          // ~~ הוא עיגול, כמו Math.floor (החלטה 48)
          const doubled = unwrapParens(node.argument).type === 'UnaryExpression'
            && (unwrapParens(node.argument) as { operator: string }).operator === '~';
          const inner = parent?.type === 'UnaryExpression' && parent.operator === '~';
          if (!doubled && !inner) bitwiseOps += 1;
        }
        if (node.operator === 'delete' && T(node.argument)) complement = true;
        break;
      }
      case 'ArrayExpression':
        if (hasFiveAndSeven(node.elements as (AnyNode | null)[])) usesFiveAndSeven = true;
        break;
      case 'NewExpression':
        if (hasFiveAndSeven(node.arguments as AnyNode[])) usesFiveAndSeven = true;
        if ((isGlobal(node.callee, 'Set') || isGlobal(node.callee, 'WeakSet')) && node.arguments.some((a) => T(a))) {
          complement = true;
        }
        break;
      case 'SpreadElement':
        if (isStringified(node.argument) && T(node.argument)) digitSplit = true;
        break;
      case 'MemberExpression':
        if (node.computed && T(node.property) && !T(node.object)) {
          if (isMappingObject(node.object)) mapping = true;
          else if (isSequence(node.object)) arrayIndex = true;
        }
        break;
      case 'CallExpression': {
        if (hasFiveAndSeven(node.arguments as AnyNode[])) usesFiveAndSeven = true;
        const callee = unwrapParens(node.callee);
        const method = calledMethod(node);
        const args = node.arguments as AnyNode[];
        const receiver = callee.type === 'MemberExpression' ? callee.object : null;
        const receiverTainted = receiver !== null && T(receiver);
        const argTainted = args.some((a) => T(a));

        if (callee.type === 'MemberExpression' && isGlobal(callee.object, 'Math')) {
          if (method !== null && !MATH_ROUNDING.has(method) && argTainted) mathFunction = true;
          break;
        }
        const isParseInt = isGlobal(callee, 'parseInt') || isGlobalMember(callee, 'Number', 'parseInt');
        if (isParseInt && args[1] && constIs(args[1], 2) && T(args[0])) binaryFlip = true;
        if (method === null || receiver === null) break;

        if (method === 'toString' && args[0] && constIs(args[0], 2) && receiverTainted) binaryFlip = true;
        if (method === 'split') {
          if (receiverTainted) digitSplit = true;
          else if (argTainted) complement = true;
        }
        if (method === 'reduce' && receiverTainted) digitSummation = true;
        if ((method === 'replace' || method === 'replaceAll' || method === 'filter') && !receiverTainted && argTainted) {
          complement = true;
        }
        if ((method === 'splice' || method === 'delete') && argTainted) complement = true;
        if (INDEX_METHODS.has(method) && argTainted && !receiverTainted) arrayIndex = true;
        if (method === 'get' && argTainted && isMappingObject(receiver)) mapping = true;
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
