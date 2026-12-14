// זיהוי צורת הכתיבה של הפתרון (החלטות 24, 52): איזו פונקציה או איזה ביטוי הם הפתרון.
// משותף להרצה (execute.ts) ולניתוח הזרימה (flow.ts).
import { unwrapParens, walk, type AnyNode, type Program } from './ast';

export type Form =
  | { kind: 'named'; name: string }
  | { kind: 'function-expression'; statement: AnyNode; expression: AnyNode }
  | { kind: 'expression'; statement: AnyNode; expression: AnyNode };

export function isFunctionNode(node: AnyNode | null | undefined): boolean {
  if (!node) return false;
  const inner = unwrapParens(node);
  return inner.type === 'ArrowFunctionExpression' || inner.type === 'FunctionExpression';
}

/** האם הביטוי מזכיר את המזהה x (ולא רק כשם מאפיין). */
function mentionsX(node: AnyNode): boolean {
  let found = false;
  walk(node, (n, parent) => {
    if (found || n.type !== 'Identifier' || n.name !== 'x') return;
    if (parent?.type === 'MemberExpression' && !parent.computed && parent.property === n) return;
    if (parent?.type === 'Property' && !parent.computed && parent.key === n && parent.value !== n) return;
    found = true;
  });
  return found;
}

/**
 * החלטות 24, 52: פונקציה בשם swap אם יש. אחרת — הצורה האחרונה ברמה העליונה:
 * פונקציה עם שם, פונקציה אנונימית, או ביטוי שמזכיר את x.
 * ביטוי שלא מזכיר את x (למשל `f(5)` לבדיקה) אינו צורה.
 */
export function detectForm(program: Program): Form | null {
  let last: Form | null = null;
  let hasSwap = false;
  for (const statement of program.body) {
    if (statement.type === 'FunctionDeclaration' && statement.id) {
      if (statement.id.name === 'swap') hasSwap = true;
      last = { kind: 'named', name: statement.id.name };
    } else if (statement.type === 'VariableDeclaration') {
      for (const decl of statement.declarations) {
        if (decl.id.type === 'Identifier' && isFunctionNode(decl.init)) {
          if (decl.id.name === 'swap') hasSwap = true;
          last = { kind: 'named', name: decl.id.name };
        }
      }
    } else if (statement.type === 'ExpressionStatement') {
      const expression = statement.expression;
      if (isFunctionNode(expression)) last = { kind: 'function-expression', statement, expression };
      else if (mentionsX(expression)) last = { kind: 'expression', statement, expression };
    }
  }
  if (hasSwap) return { kind: 'named', name: 'swap' };
  return last;
}

/** הפונקציה שהיא הפתרון (null בצורת "ביטוי"). */
export function rootFunction(program: Program, form: Form): AnyNode | null {
  if (form.kind === 'function-expression') return unwrapParens(form.expression);
  if (form.kind === 'expression') return null;
  let found: AnyNode | null = null;
  for (const statement of program.body) {
    if (statement.type === 'FunctionDeclaration' && statement.id?.name === form.name) found = statement;
    if (statement.type === 'VariableDeclaration') {
      for (const decl of statement.declarations) {
        if (decl.id.type === 'Identifier' && decl.id.name === form.name && decl.init && isFunctionNode(decl.init)) {
          found = unwrapParens(decl.init);
        }
      }
    }
  }
  return found;
}
