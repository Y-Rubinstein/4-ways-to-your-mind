// הופך את הקוד של המשתמש לפונקציה ומריץ אותה על קלטים (החלטה 24).
// רץ בתוך ה-Worker (runner.ts) ובאופן סינכרוני בבדיקות.
import { parseSolution, unwrapParens, walk, type AnyNode, type Program } from './ast';

/** ערך שחזר מהרצה, בצורה שאפשר להעביר ב-postMessage. */
export type RunValue =
  | { t: 'num'; v: number }
  | { t: 'str'; v: string }
  | { t: 'other'; v: string }
  | 'ERR';

/** שגיאה כללית שמונעת הרצה בכלל. */
export type RunError = 'syntax' | 'no-function' | 'init' | 'timeout';

export interface RunResult {
  readonly values: RunValue[];
  readonly error: RunError | null;
}

export type Executor = (code: string, inputs: number[]) => Promise<RunResult>;

/** תקרת איטרציות לכל קלט — מגינה מלולאה אינסופית גם בלי Worker (החלטה 30). */
export const MAX_LOOP_ITERATIONS = 1_000_000;
/** תקרת עומק קריאות — רקורסיה עמוקה יותר נעצרת ב-RangeError (החלטה 30). */
export const MAX_DEPTH = 1_000;

const GUARD = '__fw';

export function failedResult(inputs: readonly number[], error: RunError): RunResult {
  return { values: inputs.map(() => 'ERR' as const), error };
}

// ── זיהוי הצורה ──

type Form =
  | { kind: 'named'; name: string }
  | { kind: 'function-expression'; statement: AnyNode; expression: AnyNode }
  | { kind: 'expression'; statement: AnyNode; expression: AnyNode };

function isFunctionNode(node: AnyNode | null | undefined): boolean {
  if (!node) return false;
  const inner = unwrapParens(node);
  return inner.type === 'ArrowFunctionExpression' || inner.type === 'FunctionExpression';
}

/** החלטה 24: פונקציה בשם swap אם יש, אחרת הפונקציה האחרונה; אחרת ביטוי אחרון. */
export function detectForm(program: Program): Form | null {
  const named: string[] = [];
  for (const statement of program.body) {
    if (statement.type === 'FunctionDeclaration' && statement.id) {
      named.push(statement.id.name);
    } else if (statement.type === 'VariableDeclaration') {
      for (const decl of statement.declarations) {
        if (decl.id.type === 'Identifier' && isFunctionNode(decl.init)) named.push(decl.id.name);
      }
    }
  }
  if (named.length > 0) {
    return { kind: 'named', name: named.includes('swap') ? 'swap' : named[named.length - 1] };
  }
  const last = program.body[program.body.length - 1];
  if (last && last.type === 'ExpressionStatement') {
    const kind = isFunctionNode(last.expression) ? 'function-expression' : 'expression';
    return { kind, statement: last, expression: last.expression };
  }
  return null;
}

// ── שמירה מפני לולאות ורקורסיה ──

interface Insert {
  pos: number;
  text: string;
  close: boolean;
  depth: number;
}

function guardInserts(program: Program): Insert[] {
  const inserts: Insert[] = [];
  walk(program, (node, _parent, depth) => {
    if (
      node.type === 'ForStatement' || node.type === 'ForInStatement' || node.type === 'ForOfStatement'
      || node.type === 'WhileStatement' || node.type === 'DoWhileStatement'
    ) {
      const body: AnyNode = node.body;
      if (body.type === 'BlockStatement') {
        inserts.push({ pos: body.start + 1, text: `${GUARD}.tick();`, close: false, depth });
      } else {
        inserts.push({ pos: body.start, text: `{${GUARD}.tick();`, close: false, depth });
        inserts.push({ pos: body.end, text: '}', close: true, depth });
      }
    }
    if (node.type === 'FunctionDeclaration' || node.type === 'FunctionExpression' || node.type === 'ArrowFunctionExpression') {
      const body = node.body;
      if (body.type === 'BlockStatement') {
        inserts.push({ pos: body.start + 1, text: `${GUARD}.enter();try{`, close: false, depth });
        inserts.push({ pos: body.end - 1, text: `}finally{${GUARD}.exit()}`, close: true, depth });
      } else {
        inserts.push({ pos: body.start, text: `{${GUARD}.enter();try{return (`, close: false, depth });
        inserts.push({ pos: body.end, text: `);}finally{${GUARD}.exit()}}`, close: true, depth });
      }
    }
  });
  return inserts;
}

function applyInserts(source: string, inserts: Insert[]): string {
  const sorted = [...inserts].sort((a, b) => {
    if (a.pos !== b.pos) return a.pos - b.pos;
    if (a.close !== b.close) return a.close ? -1 : 1; // סוגרים לפני שפותחים
    return a.close ? b.depth - a.depth : a.depth - b.depth; // הפנימי נסגר ראשון ונפתח אחרון
  });
  let out = '';
  let cursor = 0;
  for (const insert of sorted) {
    out += source.slice(cursor, insert.pos) + insert.text;
    cursor = insert.pos;
  }
  return out + source.slice(cursor);
}

interface Guard {
  tick(): void;
  enter(): void;
  exit(): void;
}

function createGuard(): { guard: Guard; reset(): void } {
  let ticks = 0;
  let depth = 0;
  const guard: Guard = Object.freeze({
    tick() {
      ticks += 1;
      if (ticks > MAX_LOOP_ITERATIONS) throw new RangeError('loop limit');
    },
    enter() {
      depth += 1;
      if (depth > MAX_DEPTH) {
        depth -= 1;
        throw new RangeError('depth limit');
      }
    },
    exit() {
      depth -= 1;
    },
  });
  return { guard, reset: () => { ticks = 0; depth = 0; } };
}

// ── בניית הפונקציה ──

type Compiled = { ok: true; fn: (x: number) => unknown; reset(): void } | { ok: false; error: RunError };

export function compile(code: string): Compiled {
  const parsed = parseSolution(code, true);
  if (!parsed.ok) return { ok: false, error: 'syntax' };
  const form = detectForm(parsed.program);
  if (!form) return { ok: false, error: 'no-function' };

  const inserts = guardInserts(parsed.program);
  if (form.kind !== 'named') {
    inserts.push({ pos: form.statement.start, text: 'return (', close: false, depth: -1 });
    inserts.push({ pos: form.expression.end, text: ')', close: true, depth: -1 });
  }
  const body = applyInserts(parsed.source, inserts);
  const factorySource =
    form.kind === 'named' ? `"use strict";\n${body}\n;return ${form.name};`
    : form.kind === 'function-expression' ? `"use strict";\n${body}\n`
    : `"use strict";\nreturn function (x) {\n${body}\n};`;

  const { guard, reset } = createGuard();
  try {
    const factory = new Function(GUARD, factorySource) as (g: Guard) => unknown;
    const fn = factory(guard);
    if (typeof fn !== 'function') return { ok: false, error: 'no-function' };
    return { ok: true, fn: fn as (x: number) => unknown, reset };
  } catch (error) {
    return { ok: false, error: error instanceof SyntaxError ? 'syntax' : 'init' };
  }
}

function describeOther(value: unknown): string {
  try {
    if (typeof value === 'bigint') return `${value}n`;
    if (typeof value === 'object' && value !== null) return JSON.stringify(value) ?? String(value);
    return String(value);
  } catch {
    return '?';
  }
}

export function toRunValue(value: unknown): RunValue {
  if (typeof value === 'number') return { t: 'num', v: value };
  if (typeof value === 'string') return { t: 'str', v: value };
  return { t: 'other', v: describeOther(value) };
}

/** מריץ את הקוד על כל קלט. כל שגיאה (כולל RangeError של עומק או לולאה) הופכת ל-'ERR'. */
export function executeSync(code: string, inputs: number[]): RunResult {
  const compiled = compile(code);
  if (!compiled.ok) return failedResult(inputs, compiled.error);
  const values = inputs.map((x): RunValue => {
    compiled.reset();
    try {
      return toRunValue(compiled.fn(x));
    } catch {
      return 'ERR';
    }
  });
  return { values, error: null };
}

export const syncExecutor: Executor = async (code, inputs) => executeSync(code, inputs);
