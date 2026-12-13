// ההשוואה לקהילה בפרופיל (החלטות 13, 66): 0, 5 ו-200 משתמשים, ובלי מפתחות.
import { render, screen } from '@testing-library/react';
import { CommunityPanel } from './CommunityPanel';
import { makeResult } from './fixtures';
import type { CommunityStats } from './stats';

vi.mock('./client', () => ({
  isCommunityConfigured: () => false,
  fetchCommunityStats: vi.fn(async () => null),
}));

class NoopResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeAll(() => {
  vi.stubGlobal('ResizeObserver', NoopResizeObserver);
});

afterAll(() => {
  vi.unstubAllGlobals();
});

/** n משתמשים מדומים: רובם סכום קבוע + מיפוי, מעטים סכום ספרות, ומיעוט פורץ דרך. */
function community(n: number): CommunityStats {
  if (n === 0) {
    return { total: 0, families: {}, ideas: {}, archetypes: {}, peakLevels: {}, groupsCounts: {}, combos: [] };
  }
  const a = Math.round(n * 0.7);
  const b = Math.round(n * 0.12);
  const c = n - a - b;
  const combos = [
    { families: ['constant-sum', 'mapping'], ideas: ['lookup', 'pair-constant'], groupsCount: 2, n: a },
    { families: ['digit-sum'], ideas: ['representation'], groupsCount: 1, n: b },
    { families: ['breakthrough', 'constant-sum', 'mapping'], ideas: ['breakthrough', 'lookup', 'pair-constant'], groupsCount: 2, n: c },
  ];
  return {
    total: n,
    families: { 'constant-sum': a + c, mapping: a + c, 'digit-sum': b, breakthrough: c },
    ideas: { 'pair-constant': a + c, lookup: a + c, representation: b, breakthrough: c },
    archetypes: { mathematician: a + c, architect: b },
    peakLevels: { direct: a, creative: b + c },
    groupsCounts: { 1: b, 2: a + c },
    combos,
  };
}

const show = (n: number) =>
  render(<CommunityPanel result={makeResult()} configured load={async () => community(n)} />);

describe('החלטה 64: בלי מפתחות', () => {
  test('הודעה ידידותית, בלי שגיאה ובלי ניסיון לטעון', () => {
    const load = vi.fn(async () => community(200));
    const error = vi.spyOn(console, 'error');
    render(<CommunityPanel result={makeResult()} configured={false} load={load} />);
    expect(screen.getByText('השוואה לקהילה תופיע כשהאתר יעלה לאוויר.')).toBeInTheDocument();
    expect(load).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
  });
});

describe('החלטה 66: פחות מ-10 משתתפים — הודעה במקום גרפים', () => {
  test('0 משתתפים', async () => {
    show(0);
    expect(await screen.findByText(/עוד אין כאן משתתפים/)).toBeInTheDocument();
    expect(screen.queryByRole('figure')).not.toBeInTheDocument();
  });

  test('5 משתתפים', async () => {
    show(5);
    expect(await screen.findByText(/השתתפו 5/)).toBeInTheDocument();
    expect(screen.getByText(/לפחות 10/)).toBeInTheDocument();
    expect(screen.queryByRole('figure')).not.toBeInTheDocument();
  });

  test('הטעינה נכשלה — הודעה שקטה', async () => {
    render(<CommunityPanel result={makeResult()} configured load={async () => null} />);
    expect(await screen.findByText(/לא זמינים כרגע/)).toBeInTheDocument();
  });
});

describe('החלטות 13, 66: 200 משתתפים', () => {
  test('מקוריות ואחוזון', async () => {
    show(200);
    expect(await screen.findByText(/המקוריות שלך גבוהה משל \d+% מהמשתתפים/)).toBeInTheDocument();
    expect(screen.getByText('מבוסס על 200 משתתפים. רק סטטיסטיקה: את הקוד של אחרים לא מציגים.')).toBeInTheDocument();
  });

  test('משפטי נדירות בלי פנייה לפי מין', async () => {
    show(200);
    // פורץ דרך: 200 - 140 - 24 = 36 משתתפים = 18%.
    expect(await screen.findByText('18% מהמשתתפים מצאו פורץ דרך — גם אצלך.')).toBeInTheDocument();
    expect(screen.getByText('88% מהמשתתפים מצאו מיפוי — גם אצלך.')).toBeInTheDocument();
    expect(screen.getByText('88% מהמשתתפים הגיעו לרעיון "טבלת חיפוש" — גם אצלך.')).toBeInTheDocument();
    expect(screen.queryByText(/את\/ה/)).not.toBeInTheDocument();
  });

  test('גרף פיזור וגרף משפחות — עם תיאור נגיש וטבלה חלופית', async () => {
    show(200);
    const scatter = await screen.findByRole('figure', { name: /גרף פיזור של 200 משתתפים.*רוחב 2/ });
    expect(scatter).toBeInTheDocument();
    const families = screen.getByRole('figure', { name: 'אחוז המשתתפים שמצאו כל משפחה' });
    const table = families.querySelector('table')!;
    const digitRow = [...table.querySelectorAll('tr')].find((tr) => tr.textContent?.includes('סכום ספרות'))!;
    expect(digitRow.textContent).toContain('12%');
    expect(digitRow.textContent).not.toContain('כן');
    const mappingRow = [...table.querySelectorAll('tr')].find((tr) => tr.textContent?.includes('מיפוי'))!;
    expect(mappingRow.textContent).toContain('כן');
  });

  test('פילוח: ארכיטיפים, רעיונות ורמות שיא, עם סימון "שלך"', async () => {
    show(200);
    const archetypes = await screen.findByRole('region', { name: 'ארכיטיפים' });
    expect(archetypes.textContent).toContain('המתמטיקאי');
    expect(archetypes.querySelector('.mine')?.textContent).toContain('המתמטיקאי');
    expect(screen.getByRole('region', { name: 'רעיונות' })).toBeInTheDocument();
    const levels = screen.getByRole('region', { name: 'רמת שיא' });
    expect(levels.querySelector('.mine')?.textContent).toContain('יצירתית');
  });

  test('בלי קוד ובלי כינויים של אחרים', async () => {
    const { container } = show(200);
    await screen.findByRole('figure', { name: 'אחוז המשתתפים שמצאו כל משפחה' });
    expect(container.querySelector('code, pre')).toBeNull();
  });
});
