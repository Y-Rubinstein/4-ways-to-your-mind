// הצורה של תוצאת הרצה, בלי המריץ עצמו — כדי ש-runner.ts (בבאנדל הראשי) לא יגרור את acorn.
// המריץ: execute.ts (בתוך ה-Worker ובבדיקות).

/** ערך שחזר מהרצה, בצורה שאפשר להעביר ב-postMessage. */
export type RunValue =
  | { t: 'num'; v: number }
  | { t: 'str'; v: string }
  | { t: 'other'; v: string }
  | 'ERR';

/** שגיאה כללית שמונעת הרצה בכלל. 'unsafe' — הבדיקה הסטטית חסמה את הקוד לפני ההרצה (החלטה 54). */
export type RunError = 'syntax' | 'no-function' | 'init' | 'timeout' | 'unsafe';

export interface RunResult {
  readonly values: RunValue[];
  readonly error: RunError | null;
}

export type Executor = (code: string, inputs: number[]) => Promise<RunResult>;

export function failedResult(inputs: readonly number[], error: RunError): RunResult {
  return { values: inputs.map(() => 'ERR' as const), error };
}
