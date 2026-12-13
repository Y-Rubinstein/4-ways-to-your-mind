import {
  PASTE_MIN_CHARS, SPEED_WINDOW_MS, createIntegrity, diffText, isSuspicious, recordEdit,
} from './integrity';

const insert = (text: string) => ({ inserted: text, removed: '' });

describe('החלטה 4: הדבקה', () => {
  test('קטע של 20 תווים ומעלה בבת אחת — חשוד', () => {
    const s = recordEdit(createIntegrity(), insert('const swap = (x) => 12 - x;'), '', 0);
    expect(s.paste).toBe(true);
    expect(isSuspicious(s)).toBe(true);
  });

  test('פתרון קצר שנכנס בבת אחת — לא חשוד', () => {
    const s = recordEdit(createIntegrity(), insert('x => 12 - x'), '', 0);
    expect(isSuspicious(s)).toBe(false);
  });

  test('רווחים לבנים לא נספרים (הזחה אוטומטית)', () => {
    const s = recordEdit(createIntegrity(), insert(`\n${' '.repeat(PASTE_MIN_CHARS + 5)}`), '', 0);
    expect(isSuspicious(s)).toBe(false);
  });

  test('העתקה של קוד שהמשתמש כבר כתב — לא חשודה', () => {
    const own = 'const swap = (x) => 12 - x;';
    const s = recordEdit(createIntegrity(), insert(own), own, 0);
    expect(isSuspicious(s)).toBe(false);
  });

  test('גזירה והדבקה בתוך העורך — לא חשודה', () => {
    const code = 'const swap = (x) => 12 - x;';
    let s = recordEdit(createIntegrity(), { inserted: '', removed: code }, code, 0);
    s = recordEdit(s, insert(code), '', 10);
    expect(isSuspicious(s)).toBe(false);
  });
});

describe('החלטה 4: קצב הקלדה', () => {
  test('הקלדה אנושית (8 תווים בשנייה) — לא חשודה', () => {
    let s = createIntegrity();
    for (let i = 0; i < 80; i += 1) s = recordEdit(s, insert('a'), '', i * 125);
    expect(isSuspicious(s)).toBe(false);
  });

  test('40 תווים בפחות מ-1500ms — קצב לא אנושי', () => {
    let s = createIntegrity();
    for (let i = 0; i < 40; i += 1) s = recordEdit(s, insert('a'), '', i * 20);
    expect(s.inhumanSpeed).toBe(true);
    expect(s.paste).toBe(false);
  });

  test('פרץ קצר ומהיר של פתרון קצר — לא חשוד', () => {
    let s = createIntegrity();
    for (const ch of 'x=>12-x') s = recordEdit(s, insert(ch), '', 0);
    expect(isSuspicious(s)).toBe(false);
  });

  test('הוספות ישנות יוצאות מהחלון', () => {
    let s = createIntegrity();
    for (let i = 0; i < 30; i += 1) s = recordEdit(s, insert('a'), '', 0);
    for (let i = 0; i < 30; i += 1) s = recordEdit(s, insert('a'), '', SPEED_WINDOW_MS + 1);
    expect(isSuspicious(s)).toBe(false);
  });
});

describe('diffText', () => {
  test('מוצא את מה שנכנס ומה שנמחק', () => {
    expect(diffText('x => 12 - x', 'x => 13 - x')).toEqual({ inserted: '3', removed: '2' });
    expect(diffText('', 'abc')).toEqual({ inserted: 'abc', removed: '' });
    expect(diffText('abc', '')).toEqual({ inserted: '', removed: 'abc' });
    expect(diffText('aa', 'aaa')).toEqual({ inserted: 'a', removed: '' });
  });
});
