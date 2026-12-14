// ניתוח זרימה (החלטה 56): אילו ביטויים תלויים בקלט x.
// כלי נספר בסיווג רק כשהוא פועל על ערך שתלוי ב-x.
// הניתוח לפי שמות (בלי scope מלא) ומעריך כלפי מעלה: עדיף לסמן ביטוי כתלוי בטעות מאשר לפספס.
import {
  isPropertyKey, memberName, patternNames, staticKeyName, unwrapParens, walk, type AnyNode, type Program,
} from './ast';
import { detectForm, isFunctionNode, rootFunction } from './form';

export interface Flow {
  /** האם הביטוי תלוי בקלט (מכיל הפניה למשתנה שתלוי ב-x). */
  isTainted(node: AnyNode | null | undefined): boolean;
  /** שמות המשתנים שתלויים ב-x. */
  readonly names: ReadonlySet<string>;
}

type Fn = Extract<AnyNode, { type: 'FunctionDeclaration' | 'FunctionExpression' | 'ArrowFunctionExpression' }>;

function asFunction(node: AnyNode | null | undefined): Fn | null {
  if (!node) return null;
  const inner = unwrapParens(node);
  return isFunctionNode(inner) || inner.type === 'FunctionDeclaration' ? (inner as Fn) : null;
}

/** פונקציות לפי שם: הצהרות, משתנים, מתודות ומאפיינים. `new C` → constructor של C. */
function indexFunctions(program: Program): { byName: Map<string, Fn[]>; constructors: Map<string, Fn[]> } {
  const byName = new Map<string, Fn[]>();
  const constructors = new Map<string, Fn[]>();
  const add = (map: Map<string, Fn[]>, name: string, fn: Fn | null) => {
    if (!fn) return;
    map.set(name, [...(map.get(name) ?? []), fn]);
  };
  walk(program, (node) => {
    switch (node.type) {
      case 'FunctionDeclaration':
        if (node.id) add(byName, node.id.name, node);
        break;
      case 'VariableDeclarator':
        if (node.id.type === 'Identifier') add(byName, node.id.name, asFunction(node.init));
        break;
      case 'Property':
      case 'PropertyDefinition': {
        const name = staticKeyName(node);
        if (name !== null) add(byName, name, asFunction(node.value));
        break;
      }
      case 'ClassDeclaration':
      case 'ClassExpression':
        for (const member of node.body.body) {
          if (member.type !== 'MethodDefinition') continue;
          const name = staticKeyName(member);
          if (name === null) continue;
          if (member.kind === 'constructor' && node.id) add(constructors, node.id.name, member.value);
          else add(byName, name, member.value);
        }
        break;
      default:
        break;
    }
  });
  return { byName, constructors };
}

/** שם הקריאה: `f(...)` → f, `a.b(...)` → b. */
function calleeName(callee: AnyNode): string | null {
  const inner = unwrapParens(callee);
  if (inner.type === 'Identifier') return inner.name;
  return memberName(inner);
}

/** הזרעים: הפרמטר הראשון של הפתרון, או x בצורת "ביטוי". */
function seeds(program: Program): string[] {
  const form = detectForm(program);
  if (!form) return ['x'];
  if (form.kind === 'expression') return ['x'];
  const root = asFunction(rootFunction(program, form));
  if (!root || root.params.length === 0) return [];
  return patternNames(root.params[0]);
}

export function analyzeFlow(program: Program): Flow {
  const names = new Set<string>(seeds(program));
  const props = new Set<string>();
  const { byName, constructors } = indexFunctions(program);
  let cache = new Map<AnyNode, boolean>();

  const isTainted = (node: AnyNode | null | undefined): boolean => {
    if (!node) return false;
    const cached = cache.get(node);
    if (cached !== undefined) return cached;
    let found = false;
    walk(node, (n, parent) => {
      if (found) return;
      if (n.type === 'Identifier' && names.has(n.name) && !isPropertyKey(n, parent)) found = true;
      if (n.type === 'MemberExpression' && !n.computed) {
        const name = memberName(n);
        if (name !== null && props.has(name)) found = true;
      }
    });
    cache.set(node, found);
    return found;
  };

  let changed = false;
  const addNames = (list: string[]) => {
    for (const name of list) {
      if (!names.has(name)) {
        names.add(name);
        changed = true;
      }
    }
  };
  const addProp = (name: string | null) => {
    if (name !== null && !props.has(name)) {
      props.add(name);
      changed = true;
    }
  };
  const taintParams = (fn: Fn | null, index: number | 'all') => {
    if (!fn) return;
    if (index === 'all') {
      for (const param of fn.params) addNames(patternNames(param));
      return;
    }
    const param = fn.params[index] ?? fn.params.find((p) => p.type === 'RestElement');
    if (param) addNames(patternNames(param));
  };
  /** השמה לתוך יעד: משתנה, פירוק, או מאפיין של אובייקט (`m[x] = ...`, `this.v = x`). */
  const taintTarget = (target: AnyNode) => {
    const inner = unwrapParens(target);
    if (inner.type === 'MemberExpression') {
      const object = unwrapParens(inner.object);
      if (object.type === 'Identifier') addNames([object.name]);
      if (!inner.computed) addProp(memberName(inner));
      return;
    }
    addNames(patternNames(inner));
  };

  for (let round = 0; round < 30; round += 1) {
    changed = false;
    cache = new Map();
    walk(program, (node) => {
      switch (node.type) {
        case 'VariableDeclarator':
          if (node.init && isTainted(node.init)) addNames(patternNames(node.id));
          break;
        case 'AssignmentExpression':
          if (isTainted(node.right) || (node.operator !== '=' && isTainted(node.left))) taintTarget(node.left);
          else if (node.left.type === 'MemberExpression' && node.left.computed && isTainted(node.left.property)) {
            taintTarget(node.left);
          }
          break;
        case 'ForOfStatement':
        case 'ForInStatement':
          if (isTainted(node.right)) addNames(patternNames(node.left));
          break;
        case 'CallExpression':
        case 'NewExpression': {
          const callee = unwrapParens(node.callee);
          const args = node.arguments;
          const receiver = callee.type === 'MemberExpression' ? unwrapParens(callee.object) : null;
          const receiverTainted = receiver !== null && isTainted(receiver);
          const valueArgTainted = args.some((a) => !asFunction(a) && isTainted(a));
          const anyArgTainted = args.some((a) => isTainted(a));

          // callback של מתודה על ערך תלוי: [x].reduce((a, n) => ...) — כל הפרמטרים תלויים
          if (receiverTainted || valueArgTainted) {
            for (const arg of args) taintParams(asFunction(arg), 'all');
          }
          // שינוי במקום: s.delete(x), a.push(x)
          if (anyArgTainted && receiver?.type === 'Identifier') addNames([receiver.name]);

          // קריאה לפונקציה של המשתמש: הפרמטר המתאים תלוי
          const targets: Fn[] = [];
          const own = asFunction(callee);
          if (own) targets.push(own);
          const name = calleeName(callee);
          if (name !== null) {
            if (node.type === 'NewExpression') targets.push(...(constructors.get(name) ?? []));
            else targets.push(...(byName.get(name) ?? []));
          }
          args.forEach((arg, index) => {
            if (!isTainted(arg)) return;
            for (const fn of targets) taintParams(fn, arg.type === 'SpreadElement' ? 'all' : index);
          });
          break;
        }
        default:
          break;
      }
    });
    if (!changed) break;
  }
  cache = new Map();
  return { isTainted, names };
}
