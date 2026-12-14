import { render, screen, within } from '@testing-library/react';
import { makeResult } from '../community/fixtures';
import { ProfileScreen } from './ProfileScreen';

// specs/stage-5/insights.md: insights render after the metrics, and only when there are any.
describe('ProfileScreen: תובנות מהמסלול', () => {
  test('מציג את סעיף התובנות כשיש תובנות', () => {
    render(<ProfileScreen result={makeResult()} onRestart={() => {}} />);
    const section = screen.getByRole('region', { name: 'מה עוד אפשר לראות בדרך שלך' });
    expect(within(section).getAllByRole('listitem').length).toBeGreaterThan(0);
  });

  test('בלי פתרונות ובלי ניסיונות אין סעיף תובנות', () => {
    render(<ProfileScreen result={makeResult({ solutions: [], history: [] })} onRestart={() => {}} />);
    expect(screen.queryByRole('region', { name: 'מה עוד אפשר לראות בדרך שלך' })).toBeNull();
  });

  test('המקוריות מפנה להשוואה לקהילה ולא ל"שלב 4"', () => {
    render(<ProfileScreen result={makeResult()} onRestart={() => {}} />);
    expect(screen.queryByText(/שלב 4/)).toBeNull();
  });
});

// החלטה 86: ליד פתרון במילים, במקום הרמה, מוסבר למה אין רמה.
describe('ProfileScreen: פתרון במילים בלי רמה (החלטה 86)', () => {
  const NOTE = 'רמה נמדדת רק מקוד שכתבת';

  test('ההסבר מופיע ליד פתרון במילים בלבד', () => {
    const base = makeResult();
    const solutions = base.solutions.map((s) => (s.slot === 1 ? { ...s, viaWords: true, words: 'מחליפים בין חמש לשבע' } : s));
    render(<ProfileScreen result={{ ...base, solutions }} onRestart={() => {}} />);
    const list = screen.getByRole('region', { name: 'הדרכים שלך' });
    const items = within(list).getAllByRole('listitem');
    const wordsItem = items.find((li) => li.getAttribute('aria-label')?.includes('2'))!;
    expect(within(wordsItem).getByText(NOTE)).toBeTruthy();
    expect(within(list).getAllByText(NOTE)).toHaveLength(1);
  });

  test('בלי פתרון במילים ההסבר לא מופיע', () => {
    render(<ProfileScreen result={makeResult()} onRestart={() => {}} />);
    expect(screen.queryByText(NOTE)).toBeNull();
  });
});
