// החלטה 72: בלי אימוג'י באתר. הבדיקה עוברת על כל קבצי המקור (טקסטים, קומפוננטות, CSS),
// ונכשלת על כל תו בטווח \p{Extended_Pictographic}. קבצי בדיקות לא נסרקים: הם לא מגיעים למשתמש.
const SOURCES = import.meta.glob(['./**/*.{ts,tsx,css}', '!./**/*.test.{ts,tsx}', '!./test/**'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

const TEXT_FILES = Object.keys(SOURCES).filter((p) => /(^|\/)texts\.ts$|prizes\.ts$|headlines\.ts$|hints\.ts$/.test(p));

const PICTOGRAPHIC = /\p{Extended_Pictographic}/u;

function offenders(source: string): string[] {
  return source
    .split('\n')
    .map((line, i) => [i + 1, line] as const)
    .filter(([, line]) => PICTOGRAPHIC.test(line))
    .map(([n, line]) => `${n}: ${line.trim()}`);
}

describe('החלטה 72: אין אימוג\'י בטקסטים ובממשק', () => {
  test('קבצי הטקסטים נמצאו', () => {
    expect(TEXT_FILES).toEqual(expect.arrayContaining([
      './engine/texts.ts', './challenge/texts.ts', './profile/texts.ts', './profile/prizes.ts',
      './profile/headlines.ts', './challenge/hints.ts',
    ]));
  });

  test.each(TEXT_FILES)('קובץ טקסטים %s', (path) => {
    expect(offenders(SOURCES[path])).toEqual([]);
  });

  test('כל קבצי המקור, כולל קומפוננטות ו-CSS', () => {
    const found = Object.entries(SOURCES).flatMap(([path, source]) => offenders(source).map((o) => `${path}:${o}`));
    expect(found).toEqual([]);
  });

  test('הבדיקה עצמה תופסת אימוג\'י', () => {
    expect(offenders('const a = "שלום";\nconst b = "\u{1F916}";')).toEqual(['2: const b = "\u{1F916}";']);
    expect(offenders('const c = "✨ ↔";')).toHaveLength(1);
    expect(offenders('∑ ⊕ [ ] ✱ ⇄ ✓ ← ×')).toEqual([]);
  });
});
