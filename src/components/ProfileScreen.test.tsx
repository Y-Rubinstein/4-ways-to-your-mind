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
