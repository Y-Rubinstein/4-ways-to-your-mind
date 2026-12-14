import { createActiveClock } from './activeClock';

describe('החלטה 76: שעון פעיל', () => {
  test('סופר רק זמן גלוי, ומחזיר את משך ההיעדרות בחזרה', () => {
    let t = 1000;
    const clock = createActiveClock(() => t, true);
    t += 5000;
    expect(clock.active()).toBe(5000);
    expect(clock.setVisible(false)).toBeNull();
    t += 600_000; // עשר דקות ברקע
    expect(clock.active()).toBe(5000);
    expect(clock.setVisible(true)).toBe(600_000);
    t += 2000;
    expect(clock.active()).toBe(7000);
  });

  test('דיווח חוזר על אותו מצב לא משנה דבר', () => {
    let t = 0;
    const clock = createActiveClock(() => t, true);
    t = 1000;
    expect(clock.setVisible(true)).toBeNull();
    expect(clock.active()).toBe(1000);
  });

  test('מתחיל מזמן פעיל שמור, וגם במצב מוסתר', () => {
    let t = 0;
    const clock = createActiveClock(() => t, false, 42_000);
    t = 10_000;
    expect(clock.active()).toBe(42_000);
    expect(clock.visible()).toBe(false);
    expect(clock.setVisible(true)).toBe(10_000);
    t = 11_000;
    expect(clock.active()).toBe(43_000);
  });
});
