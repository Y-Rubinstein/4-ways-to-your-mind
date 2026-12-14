// טביעת אצבע התנהגותית: הפלט של הפתרון על הקלטים 0–20 (החלטה 8).
import type { Executor, RunResult, RunValue } from './execute';

export const FINGERPRINT_INPUTS: number[] = Array.from({ length: 21 }, (_, i) => i);

/** סטייה מותרת בין שני ערכים מספריים: בבדיקה מול 7 ו-5 (החלטה 31) ובטביעת האצבע (החלטה 26). */
export const TOLERANCE = 1e-9;

/** פלט מספרי לכל קלט 0–20; null כשהפלט אינו מספר סופי (שגיאה, undefined, NaN...). */
export type Fingerprint = readonly (number | null)[];

/** מספר, או מחרוזת שהיא מספר (החלטה 5). אחרת null. */
export function numericValue(value: RunValue | undefined): number | null {
  if (value === undefined || value === 'ERR') return null;
  if (value.t === 'num') return Number.isFinite(value.v) ? value.v : null;
  if (value.t === 'str' && /^\s*-?\d+(\.\d+)?\s*$/.test(value.v)) return Number(value.v);
  return null;
}

export function toFingerprint(run: RunResult): Fingerprint {
  return FINGERPRINT_INPUTS.map((_, i) => numericValue(run.values[i]));
}

export async function fingerprint(code: string, exec: Executor): Promise<Fingerprint> {
  return toFingerprint(await exec(code, FINGERPRINT_INPUTS));
}
