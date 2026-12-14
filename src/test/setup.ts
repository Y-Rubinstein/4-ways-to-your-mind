import '@testing-library/jest-dom/vitest';

// החלטה 78: ההתקדמות נשמרת ב-localStorage. כל בדיקה מתחילה בלי שמירה מבדיקה קודמת.
afterEach(() => {
  localStorage.clear();
});
