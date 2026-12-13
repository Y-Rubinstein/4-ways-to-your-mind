// מקוריות אמיתית ואחוזון מתוך community_stats (החלטות 13, 66).
import {
  familyShares, formatPercent, originalityPercentile, originalityScore, parseStats, scatterPoints,
  type CommunityStats,
} from './stats';

function stats(total: number, combos: CommunityStats['combos']): CommunityStats {
  const families: Record<string, number> = {};
  const ideas: Record<string, number> = {};
  for (const c of combos) {
    for (const f of c.families) families[f] = (families[f] ?? 0) + c.n;
    for (const i of c.ideas) ideas[i] = (ideas[i] ?? 0) + c.n;
  }
  return { total, families, ideas, archetypes: {}, peakLevels: {}, groupsCounts: {}, combos };
}

const COMMON = { families: ['constant-sum'], ideas: ['pair-constant'], groupsCount: 1 };
const RARE = { families: ['digit-sum'], ideas: ['representation'], groupsCount: 1 };

describe('החלטה 66: ציון מקוריות', () => {
  const s = stats(100, [{ ...COMMON, n: 90 }, { ...RARE, n: 10 }]);

  test('משפחה ורעיון ש-90% מצאו — ציון 10; ש-10% מצאו — ציון 90', () => {
    expect(originalityScore(COMMON.families, COMMON.ideas, s)).toBe(10);
    expect(originalityScore(RARE.families, RARE.ideas, s)).toBe(90);
  });

  test('בלי פתרונות — null', () => {
    expect(originalityScore([], [], s)).toBeNull();
  });

  test('אחוזון: הנדיר גבוה מ-90% (+ חצי מהשווים לו), הנפוץ — חצי מעצמו', () => {
    expect(originalityPercentile(90, s)).toBe(95);
    expect(originalityPercentile(10, s)).toBe(45);
  });

  test('משתתפים בלי פתרונות לא נכנסים לאחוזון', () => {
    const withEmpty = stats(110, [{ ...COMMON, n: 90 }, { ...RARE, n: 10 }, { families: [], ideas: [], groupsCount: 0, n: 10 }]);
    expect(originalityPercentile(100, withEmpty)).toBe(100);
  });
});

describe('החלטה 66: נתונים לגרפים', () => {
  test('גרף פיזור: צירופים באותה נקודה מתאחדים', () => {
    const s = stats(30, [
      { families: ['mapping'], ideas: ['lookup'], groupsCount: 1, n: 10 },
      { families: ['array-index'], ideas: ['lookup'], groupsCount: 1, n: 10 },
      { families: ['constant-sum', 'xor-bits'], ideas: ['pair-constant'], groupsCount: 2, n: 10 },
    ]);
    const points = scatterPoints(s);
    expect(points.find((p) => p.x === 1)).toEqual({ x: 1, y: 50, n: 20 });
    expect(points.reduce((sum, p) => sum + p.n, 0)).toBe(30);
  });

  test('אחוז לכל משפחה, והמשפחות של המשתמש מסומנות', () => {
    const s = stats(100, [{ ...COMMON, n: 90 }, { ...RARE, n: 10 }]);
    const rows = familyShares(s, ['digit-sum']);
    expect(rows.find((r) => r.id === 'constant-sum')).toMatchObject({ share: 0.9, mine: false });
    expect(rows.find((r) => r.id === 'digit-sum')).toMatchObject({ share: 0.1, mine: true, group: 'math' });
    expect(rows.find((r) => r.id === 'modulo')?.share).toBe(0);
  });

  test('אחוזים לתצוגה', () => {
    expect(formatPercent(0.123)).toBe('12%');
    expect(formatPercent(0.001)).toBe('פחות מ-1%');
    expect(formatPercent(0)).toBe('0%');
  });
});

describe('החלטה 66: פענוח community_stats', () => {
  test('שורה תקינה', () => {
    const s = parseStats({
      total: '12', families: { mapping: 3 }, ideas: { lookup: '3' }, archetypes: { architect: 3 },
      peak_levels: { none: 1 }, groups_counts: { 1: 3 },
      combos: [{ families: ['mapping'], ideas: ['lookup'], groups_count: 1, n: 3 }],
    });
    expect(s).toMatchObject({ total: 12, ideas: { lookup: 3 }, peakLevels: { none: 1 } });
    expect(s?.combos).toEqual([{ families: ['mapping'], ideas: ['lookup'], groupsCount: 1, n: 3 }]);
  });

  test('שורה חסרה או משובשת — null או ריק, בלי לזרוק', () => {
    expect(parseStats(null)).toBeNull();
    expect(parseStats({ total: 'abc' })).toBeNull();
    expect(parseStats({ total: 0, families: 'x', combos: [null, { n: -1 }] })).toMatchObject({ total: 0, families: {}, combos: [] });
  });
});
