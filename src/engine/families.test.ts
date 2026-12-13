import source from './families.ts?raw';
import {
  FAMILIES, GROUPS, LEVELS, familiesOf, getFamily, getGroup, getLevel,
  type FamilyId, type GroupId, type LevelId,
} from './families';

const EXPECTED_FAMILIES: { id: FamilyId; group: GroupId; name: string }[] = [
  { id: 'constant-sum', group: 'math', name: 'סכום קבוע' },
  { id: 'constant-product', group: 'math', name: 'מכפלה קבועה' },
  { id: 'modulo', group: 'math', name: 'מודולו' },
  { id: 'digit-sum', group: 'math', name: 'סכום ספרות' },
  { id: 'math-functions', group: 'math', name: 'פונקציות מתמטיות' },
  { id: 'xor-bits', group: 'bool', name: 'XOR / ביטים' },
  { id: 'binary-digit-flip', group: 'bool', name: 'הפיכת ספרה בינארית' },
  { id: 'mapping', group: 'struct', name: 'מיפוי' },
  { id: 'array-index', group: 'struct', name: 'מערך לפי אינדקס' },
  { id: 'complement', group: 'struct', name: 'השלמה' },
  { id: 'breakthrough', group: 'break', name: 'פורץ דרך' },
];

// טבלת "נתוני הדוגמאות" ב-spec (החלטה 11)
const EXAMPLES: Record<FamilyId, Partial<Record<LevelId, string>>> = {
  'constant-sum': { direct: '12 - x', deep: '6 + (6 - x)', generalizing: '5 + 7 - x' },
  'constant-product': { deep: '35 / x', creative: '35 * x ** -1', generalizing: '5 * 7 / x' },
  modulo: { deep: '(x + 2) % 4 + 4' },
  'digit-sum': { creative: 'ספרות של 30 - x' },
  'math-functions': { creative: 'Math.abs, cos...' },
  'xor-bits': { deep: 'x ^ 2', creative: '(~x & 7) | 5', generalizing: 'x ^ 5 ^ 7' },
  'binary-digit-flip': { creative: '101 ⇄ 111' },
  mapping: { direct: '{5:7, 7:5}[x]' },
  'array-index': { deep: '"1234765"[x - 1]' },
  complement: { creative: '"57".replace(x, "")', generalizing: 'Set + delete' },
  breakthrough: {},
};

const LEVEL_IDS: LevelId[] = ['direct', 'deep', 'creative', 'generalizing'];

describe('families.ts — spec families.md, החלטות 10, 11', () => {
  test('ק1: ארבע קבוצות בסדר math, bool, struct, break', () => {
    expect(GROUPS.map((g) => g.id)).toEqual(['math', 'bool', 'struct', 'break']);
  });

  test('ק2: isCore רק בקבוצות הליבה', () => {
    expect(GROUPS.map((g) => g.isCore)).toEqual([true, true, true, false]);
  });

  test('ק3: בדיוק 11 משפחות, כל מזהה פעם אחת', () => {
    expect(FAMILIES).toHaveLength(11);
    expect(new Set(FAMILIES.map((f) => f.id)).size).toBe(11);
    expect(FAMILIES.map((f) => f.id)).toEqual(EXPECTED_FAMILIES.map((f) => f.id));
  });

  test('ק4: familiesOf לפי השיוך', () => {
    expect(familiesOf('math').map((f) => f.id)).toEqual(
      ['constant-sum', 'constant-product', 'modulo', 'digit-sum', 'math-functions']);
    expect(familiesOf('bool').map((f) => f.id)).toEqual(['xor-bits', 'binary-digit-flip']);
    expect(familiesOf('struct').map((f) => f.id)).toEqual(['mapping', 'array-index', 'complement']);
    expect(familiesOf('break').map((f) => f.id)).toEqual(['breakthrough']);
  });

  test('ק5: הקבוצה של כל משפחה קיימת', () => {
    const ids = GROUPS.map((g) => g.id);
    for (const f of FAMILIES) expect(ids).toContain(f.group);
  });

  test('ק6: ארבע רמות בדירוג עולה', () => {
    expect(LEVELS.map((l) => [l.id, l.rank])).toEqual(
      [['direct', 0], ['deep', 1], ['creative', 2], ['generalizing', 3]]);
  });

  test('ק7: שמות וסימנים מדויקים, בלי אימוג\'י (החלטה 72)', () => {
    expect(GROUPS.map((g) => [g.name, g.glyph])).toEqual([
      ['מתמטי', '∑'], ['בוליאני', '⊕'], ['מבני נתונים', '[ ]'], ['פורץ דרך', '✱'],
    ]);
    expect(LEVELS.map((l) => l.name)).toEqual(['ישירה', 'עמוקה', 'יצירתית', 'מכלילה']);
    for (const l of LEVELS) expect(Object.keys(l)).not.toContain('emoji');
    expect(source).not.toMatch(/\p{Extended_Pictographic}/u);
    for (const expected of EXPECTED_FAMILIES) {
      const f = getFamily(expected.id);
      expect(f.name).toBe(expected.name);
      expect(f.group).toBe(expected.group);
    }
  });

  test('ק8: דוגמאות לפי הטבלה, תא ריק הוא undefined', () => {
    for (const f of FAMILIES) {
      for (const level of LEVEL_IDS) {
        expect(f.examples[level]).toBe(EXAMPLES[f.id][level]);
      }
    }
    expect(getFamily('xor-bits').examples.creative).toBe('(~x & 7) | 5');
  });

  test('ק9: isBreakthrough ו-fixedLevel רק בפורץ דרך', () => {
    for (const f of FAMILIES) {
      if (f.id === 'breakthrough') {
        expect(f.isBreakthrough).toBe(true);
        expect(f.fixedLevel).toBe('creative');
      } else {
        expect(f.isBreakthrough).toBe(false);
        expect(f.fixedLevel).toBeUndefined();
      }
    }
  });

  test('ק10: getGroup / getFamily / getLevel', () => {
    for (const g of GROUPS) expect(getGroup(g.id)).toBe(g);
    for (const f of FAMILIES) expect(getFamily(f.id)).toBe(f);
    for (const l of LEVELS) expect(getLevel(l.id)).toBe(l);
  });

  test('ק11: הנתונים מוקפאים לעומק', () => {
    for (const list of [GROUPS, FAMILIES, LEVELS]) {
      expect(Object.isFrozen(list)).toBe(true);
      for (const item of list) expect(Object.isFrozen(item)).toBe(true);
    }
    for (const f of FAMILIES) expect(Object.isFrozen(f.examples)).toBe(true);
    expect(() => {
      (getFamily('modulo') as { name: string }).name = 'x';
    }).toThrow();
  });

  test('ק12: familiesOf מחזיר מערך חדש', () => {
    const first = familiesOf('math');
    first.pop();
    first.push(getFamily('mapping'));
    expect(familiesOf('math')).toHaveLength(5);
    expect(FAMILIES).toHaveLength(11);
    expect(familiesOf('math')).not.toBe(familiesOf('math'));
  });

  test('ק13: הקובץ לא מייבא אף מודול', () => {
    expect(source).not.toMatch(/^\s*import\s/m);
    expect(source).not.toMatch(/\brequire\s*\(/);
    expect(source).not.toMatch(/\bimport\s*\(/);
  });

  test('מקרה קצה: מזהה לא קיים זורק Error עם המזהה', () => {
    expect(() => getGroup('nope' as GroupId)).toThrow(/nope/);
    expect(() => getFamily('nope' as FamilyId)).toThrow(/nope/);
    expect(() => getLevel('nope' as LevelId)).toThrow(/nope/);
    expect(() => familiesOf('nope' as GroupId)).toThrow(/nope/);
  });
});
