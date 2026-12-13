import { GROUPS } from '../engine/families';
import { HINTS_PER_SLOT, HINT_TEXTS, hintText, nextHint, targetGroup } from './hints';

describe('סולם רמזים: מכוון לקבוצה שעוד לא נוסתה', () => {
  test('בלי ניסיונות — מתחילים במתמטי', () => {
    expect(targetGroup(new Set())).toBe('math');
  });

  test('מדלגים על קבוצות שנוסו', () => {
    expect(targetGroup(new Set(['math']))).toBe('bool');
    expect(targetGroup(new Set(['math', 'bool']))).toBe('struct');
    expect(targetGroup(new Set(['bool', 'struct']))).toBe('math');
  });

  test('כל שלוש הקבוצות נוסו — רמז לפורץ דרך', () => {
    expect(targetGroup(new Set(['math', 'bool', 'struct']))).toBe('break');
  });

  test('השלב עולה עם כל רמז, ועוצר אחרי שלושה', () => {
    expect(nextHint([], new Set())).toBe('math-1');
    expect(nextHint(['math-1'], new Set())).toBe('math-2');
    expect(nextHint(['math-1', 'math-2'], new Set(['math']))).toBe('bool-3');
    expect(nextHint(['math-1', 'math-2', 'math-3'], new Set())).toBeNull();
  });

  test('לכל קבוצה שלושה רמזים לא ריקים', () => {
    for (const g of GROUPS) {
      expect(HINT_TEXTS[g.id]).toHaveLength(HINTS_PER_SLOT);
      for (const text of HINT_TEXTS[g.id]) expect(text.length).toBeGreaterThan(10);
    }
    expect(hintText('struct-1')).toMatch(/מחרוזת/);
  });
});
