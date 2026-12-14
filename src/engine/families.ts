// מילון המונחים של המנוע: קבוצות, משפחות ורמות חשיבה (החלטות 10, 11).
// קובץ נתונים בלבד — בלי imports ובלי לוגיקת סיווג (specs/stage-1/families.md).

export type GroupId = 'math' | 'bool' | 'struct' | 'break';
export type FamilyId =
  | 'constant-sum' | 'constant-product' | 'modulo' | 'digit-sum' | 'math-functions'
  | 'xor-bits' | 'binary-digit-flip'
  | 'mapping' | 'array-index' | 'complement'
  | 'breakthrough';
export type LevelId = 'direct' | 'deep' | 'creative' | 'generalizing';

export interface Group {
  readonly id: GroupId;
  readonly name: string;
  /** סימן טיפוגרפי לקבוצה (לא אימוג'י), שמוצג בתוך ריבוע בצבע הקבוצה (החלטה 72). */
  readonly glyph: string;
  readonly isCore: boolean;
}
/** הרמה מוצגת במד הרמה (LevelMeter), ולכן אין לה סימן משלה (החלטה 72). */
export interface Level {
  readonly id: LevelId;
  readonly name: string;
  readonly rank: number;
}
export interface Family {
  readonly id: FamilyId;
  readonly group: GroupId;
  readonly name: string;
  readonly examples: Readonly<Partial<Record<LevelId, string>>>;
  readonly isBreakthrough: boolean;
  readonly fixedLevel?: LevelId;
}

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value)) {
      deepFreeze((value as Record<string, unknown>)[key]);
    }
  }
  return value;
}

export const GROUPS: readonly Group[] = deepFreeze([
  { id: 'math', name: 'מתמטי', glyph: '∑', isCore: true },
  { id: 'bool', name: 'בוליאני', glyph: '⊕', isCore: true },
  { id: 'struct', name: 'מבני נתונים', glyph: '[ ]', isCore: true },
  { id: 'break', name: 'פורץ דרך', glyph: '✱', isCore: false },
]);

/** קבוצות הליבה, לפי הסדר: מתמטי ← בוליאני ← מבני נתונים (בלי פורץ דרך). */
export const CORE_GROUPS: readonly GroupId[] = Object.freeze(GROUPS.filter((g) => g.isCore).map((g) => g.id));

export const LEVELS: readonly Level[] = deepFreeze([
  { id: 'direct', name: 'ישירה', rank: 0 },
  { id: 'deep', name: 'עמוקה', rank: 1 },
  { id: 'creative', name: 'יצירתית', rank: 2 },
  { id: 'generalizing', name: 'מכלילה', rank: 3 },
]);

function family(
  id: FamilyId,
  group: GroupId,
  name: string,
  examples: Partial<Record<LevelId, string>>,
): Family {
  return { id, group, name, examples, isBreakthrough: false };
}

export const FAMILIES: readonly Family[] = deepFreeze([
  family('constant-sum', 'math', 'סכום קבוע', {
    direct: '12 - x',
    deep: '6 + (6 - x)',
    generalizing: '5 + 7 - x',
  }),
  family('constant-product', 'math', 'מכפלה קבועה', {
    deep: '35 / x',
    creative: '35 * x ** -1',
    generalizing: '5 * 7 / x',
  }),
  family('modulo', 'math', 'מודולו', { deep: '(x + 2) % 4 + 4' }),
  family('digit-sum', 'math', 'סכום ספרות', { creative: 'ספרות של 30 - x' }),
  family('math-functions', 'math', 'פונקציות מתמטיות', { creative: 'Math.abs, cos...' }),
  family('xor-bits', 'bool', 'XOR / ביטים', {
    deep: 'x ^ 2',
    creative: '(~x & 7) | 5',
    generalizing: 'x ^ 5 ^ 7',
  }),
  family('binary-digit-flip', 'bool', 'הפיכת ספרה בינארית', { creative: '101 ⇄ 111' }),
  family('mapping', 'struct', 'מיפוי', { direct: '{5:7, 7:5}[x]' }),
  family('array-index', 'struct', 'מערך לפי אינדקס', { deep: '"1234765"[x - 1]' }),
  family('complement', 'struct', 'השלמה', {
    creative: '"57".replace(x, "")',
    generalizing: 'Set + delete',
  }),
  {
    id: 'breakthrough',
    group: 'break',
    name: 'פורץ דרך',
    examples: {},
    isBreakthrough: true,
    fixedLevel: 'creative',
  },
]);

function find<T extends { readonly id: string }>(list: readonly T[], id: string, kind: string): T {
  const item = list.find((entry) => entry.id === id);
  if (!item) throw new Error(`Unknown ${kind} id: ${id}`);
  return item;
}

export function getGroup(id: GroupId): Group {
  return find(GROUPS, id, 'group');
}

export function getFamily(id: FamilyId): Family {
  return find(FAMILIES, id, 'family');
}

export function getLevel(id: LevelId): Level {
  return find(LEVELS, id, 'level');
}

export function familiesOf(group: GroupId): Family[] {
  getGroup(group);
  return FAMILIES.filter((f) => f.group === group);
}
