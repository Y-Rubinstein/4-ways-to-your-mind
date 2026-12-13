import {
  PASTE_MIN_CHARS, SPEED_WINDOW_MS, createIntegrity, declare, diffText, freshDraft, isSuspicious, recordEdit,
  recordEdits, type IntegrityState,
} from './integrity';

const insert = (text: string) => ({ inserted: text, removed: '' });

describe('החלטות 35, 50: הדבקה', () => {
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

describe('החלטות 35, 50: קצב הקלדה', () => {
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

const PASTED = 'const swap = (x) => 12 - x;';
/** אירוע עריכה אחד בטיוטה, כמו שהעורך מדווח. */
const edit = (s: IntegrityState, before: string, after: string, at: number, history = false) =>
  recordEdits(s, [{ ...diffText(before, after), history }], '', before, after, at);

describe('סקירה, ממצא 3: טקסט מודבק שנמחק לא נזקף כטקסט של המשתמש', () => {
  test('הדבקה ← Ctrl+A, Delete ← אותה הדבקה — עדיין חשודה', () => {
    let s = edit(createIntegrity(), '', PASTED, 0);
    expect(isSuspicious(s)).toBe(true);
    s = edit(s, PASTED, '', 100);
    expect(isSuspicious(s)).toBe(false); // טיוטה ריקה מתחילה מחדש
    s = edit(s, '', PASTED, 200);
    expect(isSuspicious(s)).toBe(true);
  });

  test('קוד שהוקלד מהר מדי ונמחק — גם הוא לא נזקף', () => {
    let s = createIntegrity();
    let doc = '';
    for (let i = 0; i < 40; i += 1) {
      s = edit(s, doc, doc + 'a', i * 10);
      doc += 'a';
    }
    expect(s.inhumanSpeed).toBe(true);
    s = edit(s, doc, '', 1000);
    s = edit(s, '', doc, 5000);
    expect(isSuspicious(s)).toBe(true);
  });

  test('קוד שהוצהר כ-AI ונמחק — לא נזקף, והדבקה שלו מחדש חשודה', () => {
    let s = declare(edit(createIntegrity(), '', PASTED, 0), 'ai');
    expect(isSuspicious(s)).toBe(false);
    s = edit(s, PASTED, '', 100);
    s = edit(s, '', PASTED, 200);
    expect(isSuspicious(s)).toBe(true);
  });

  test('גזירה והדבקה של קוד שהוקלד ביד — עדיין לא חשודה', () => {
    let s = createIntegrity();
    let doc = '';
    for (const chunk of ['const sw', 'ap = (x)', ' => 12 -', ' x;']) {
      s = edit(s, doc, doc + chunk, doc.length * 200);
      doc += chunk;
    }
    s = edit(s, doc, '', 10_000);
    s = edit(s, '', doc, 11_000);
    expect(isSuspicious(s)).toBe(false);
  });
});

describe('סקירה, ממצא 7: undo/redo אינו הקלדה', () => {
  test('Backspace על קוד שהוקלד ביד, ואז undo — לא חשוד', () => {
    let s = createIntegrity();
    let doc = '';
    for (const ch of PASTED) {
      s = edit(s, doc, doc + ch, doc.length * 200);
      doc += ch;
    }
    let at = 20_000;
    let current = doc;
    while (current.length > 'const '.length) {
      s = edit(s, current, current.slice(0, -1), (at += 100));
      current = current.slice(0, -1);
    }
    // undo מחזיר את כל המחיקות בבת אחת
    s = edit(s, current, doc, at + 100, true);
    expect(isSuspicious(s)).toBe(false);
  });

  test('redo שמחזיר קוד מודבק — חשוד', () => {
    let s = edit(createIntegrity(), '', PASTED, 0);
    s = edit(s, PASTED, '', 100, true); // undo של ההדבקה
    expect(isSuspicious(s)).toBe(false);
    s = edit(s, '', PASTED, 200, true); // redo
    expect(isSuspicious(s)).toBe(true);
  });

  test('undo שמחזיר טיוטה מודבקת שנמחקה — חשוד', () => {
    let s = edit(createIntegrity(), '', PASTED, 0);
    s = edit(s, PASTED, '', 100);
    s = edit(s, '', PASTED, 200, true);
    expect(isSuspicious(s)).toBe(true);
  });
});

describe('החלטה 50: הצהרה על הטיוטה', () => {
  test('declare מאפס את הדגלים ושומר את ההצהרה עד שהטיוטה מתרוקנת', () => {
    let s = declare(edit(createIntegrity(), '', PASTED, 0), 'self');
    expect(s).toMatchObject({ paste: false, inhumanSpeed: false, declared: 'self' });
    s = edit(s, PASTED, PASTED + ' ', 100);
    expect(s.declared).toBe('self');
    s = edit(s, PASTED + ' ', '', 200);
    expect(s.declared).toBeNull();
  });

  test('freshDraft שומר את הזיכרון של מה שנכתב ומה שחשוד', () => {
    const s = freshDraft({ ...createIntegrity('own', ['f']), paste: true, declared: 'ai' });
    expect(s).toEqual(createIntegrity('own', ['f']));
  });
});
