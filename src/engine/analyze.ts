// נקודת הכניסה של המנוע (specs/stage-1/engine.md).
// סדר: תחביר ← בטיחות ← if/switch/השוואה ← תנאי מוסווה ← הרצה ← סיווג ← דמיון.
import { parseSolution } from './ast';
import { classify } from './classifier';
import type { Executor, RunResult, RunValue } from './execute';
import { getFamily, type FamilyId, type LevelId } from './families';
import { FINGERPRINT_INPUTS, numericValue, TOLERANCE, toFingerprint, type Fingerprint } from './fingerprint';
import { inspect } from './rules';
import { findEquivalent, findSimilar } from './similarity';
import { TEXTS } from './texts';

export type Verdict =
  | { kind: 'syntax'; message: string }
  | { kind: 'unsafe'; message: string }
  | { kind: 'banned'; message: string; what: string }
  | { kind: 'disguised'; message: string; what: string }
  | { kind: 'broken'; message: string; got5: unknown; got7: unknown }
  | { kind: 'similar'; family: FamilyId; level: LevelId; similarTo: number; message: string }
  | {
      kind: 'accepted'; family: FamilyId; level: LevelId;
      /** החלטה 61: כלי שני משמעותי במסלול של x. לא משפיע על "דומה מדי". */
      secondaryFamily: FamilyId | null;
      isNewGroup: boolean;
      stringNote: boolean;
      equivalentTo: number | null;
      fingerprint: Fingerprint; message: string;
    };

export interface Accepted {
  code: string;
  family: FamilyId;
  level: LevelId;
  fingerprint: Fingerprint;
}

function isAbout(value: number | null, target: number): boolean {
  return value !== null && Math.abs(value - target) < TOLERANCE;
}

function rawValue(value: RunValue | undefined): unknown {
  if (value === undefined || value === 'ERR') return 'ERR';
  return value.v;
}

function showValue(value: RunValue | undefined): string {
  if (value === undefined || value === 'ERR') return 'שגיאה';
  if (value.t === 'str') return JSON.stringify(value.v);
  return String(value.v);
}

async function run(code: string, exec: Executor): Promise<RunResult> {
  try {
    return await exec(code, FINGERPRINT_INPUTS);
  } catch {
    return { values: FINGERPRINT_INPUTS.map(() => 'ERR' as const), error: 'init' };
  }
}

export async function analyze(code: string, previous: Accepted[], exec: Executor): Promise<Verdict> {
  const inspection = inspect(code);
  const { finding } = inspection;
  if (finding) {
    if (finding.kind === 'syntax' || finding.kind === 'unsafe') return { kind: finding.kind, message: finding.message };
    return finding;
  }

  const result = await run(code, exec);
  if (result.error === 'syntax') return { kind: 'syntax', message: TEXTS.syntax('הדפדפן לא הצליח לבנות את הפונקציה') };
  if (result.error === 'unsafe') return { kind: 'unsafe', message: TEXTS.unsafe('קוד חסום') };

  const at5 = result.values[5];
  const at7 = result.values[7];
  if (!isAbout(numericValue(at5), 7) || !isAbout(numericValue(at7), 5)) {
    const message =
      result.error === 'timeout' ? TEXTS.timeout
      : result.error === 'no-function' ? TEXTS.noFunction
      : TEXTS.broken(showValue(at5), showValue(at7));
    return { kind: 'broken', message, got5: rawValue(at5), got7: rawValue(at7) };
  }
  const stringNote = (at5 !== 'ERR' && at5?.t === 'str') || (at7 !== 'ERR' && at7?.t === 'str');

  // העץ, הנרמול וניתוח הזרימה כבר חושבו בבדיקה הסטטית; מפענחים שוב רק אם חסרים
  let { program, source } = inspection;
  if (!program || source === undefined) {
    const parsed = parseSolution(code);
    if (!parsed.ok) return { kind: 'syntax', message: TEXTS.syntax(parsed.error) };
    ({ program, source } = parsed);
  }
  const { normalized, flow } = inspection;
  const prepared = normalized && flow ? { normalized, flow } : undefined;
  const { family, level, secondaryFamily, ambiguous } = classify(program, source, prepared);
  const fingerprint = toFingerprint(result);

  // החלטה 60: כשכמה משפחות מתחרות בחוזק דומה — הספק לטובת המשתמש, בלי "דומה מדי"
  const similarTo = ambiguous ? -1 : findSimilar(family, previous);
  if (similarTo !== -1) {
    return {
      kind: 'similar', family, level, similarTo,
      message: TEXTS.similar(similarTo + 1, getFamily(family).name),
    };
  }

  const group = getFamily(family).group;
  return {
    kind: 'accepted',
    family,
    level,
    secondaryFamily,
    isNewGroup: !previous.some((p) => getFamily(p.family).group === group),
    stringNote,
    equivalentTo: findEquivalent(family, fingerprint, previous),
    fingerprint,
    message: family === 'breakthrough' ? TEXTS.breakthrough : TEXTS.accepted,
  };
}
