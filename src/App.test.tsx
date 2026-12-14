import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from './App';
import { syncExecutor, type Executor } from './engine/execute';
import type { ChallengeEnv } from './components/env';
import { NUDGE_CHECK_MS } from './components/Challenge';
import { TextareaEditor } from './components/TextareaEditor';
import { NUDGE_MS } from './challenge/state';

/** שעון מדומה: כל קריאה מתקדמת בשנייה, כך שהזמנים בהיסטוריה צפויים. */
function testEnv(): Partial<ChallengeEnv> {
  let t = 0;
  return { executor: syncExecutor, Editor: TextareaEditor, now: () => (t += 1000) };
}

function start(env: Partial<ChallengeEnv> = testEnv()) {
  render(<App env={env} />);
  fireEvent.click(screen.getByRole('button', { name: /מתחילים/ }));
}

/** מריץ שמחכה עד ש-release נקרא — כדי לבדוק מה קורה בזמן שהבדיקה רצה. */
function gatedExecutor() {
  const waiting: (() => void)[] = [];
  const executor: Executor = async (code, inputs) => {
    await new Promise<void>((resolve) => waiting.push(resolve));
    return syncExecutor(code, inputs);
  };
  const release = () => act(async () => {
    while (waiting.length > 0) waiting.shift()!();
  });
  return { executor, release };
}

/** אזור ההכרזות הקבוע (סקירה, ממצא 8). */
const status = () => screen.getByRole('status');
const seq = () => status().getAttribute('data-seq');

const editor = (n: number) => screen.getByRole('textbox', { name: `עורך הקוד של דרך ${n}` });
const slot = (n: number) => screen.getByRole('listitem', { name: `דרך ${n}` });

/** "מקליד" את הקוד בקטעים קצרים, שנייה בין קטע לקטע (בשעון המדומה) — כמו בן אדם. */
function type(n: number, code: string) {
  fireEvent.change(editor(n), { target: { value: '' } });
  for (let end = 8; end < code.length + 8; end += 8) {
    fireEvent.change(editor(n), { target: { value: code.slice(0, end) } });
  }
}

async function submit(n: number, code: string) {
  type(n, code);
  const before = seq();
  fireEvent.click(within(slot(n)).getByRole('button', { name: 'בדיקה' }));
  await waitFor(() => expect(seq()).not.toBe(before));
}

/** הדבקה: כל הקוד נכנס בבת אחת, ואז "בדיקה" — נפתחת השאלה (החלטה 50). */
function pasteAndCheck(n: number, code: string) {
  fireEvent.change(editor(n), { target: { value: code } });
  fireEvent.click(within(slot(n)).getByRole('button', { name: 'בדיקה' }));
}

const question = (n: number) => within(slot(n)).queryByRole('group', { name: /הקוד הגיע בבת אחת/ });

async function choose(n: number, name: RegExp) {
  const before = seq();
  fireEvent.click(within(question(n)!).getByRole('button', { name }));
  await waitFor(() => expect(seq()).not.toBe(before));
}

describe('מסך פתיחה', () => {
  test('כותרת, כינוי אקראי והגרלה מחדש', () => {
    render(<App env={testEnv()} />);
    expect(screen.getByRole('heading', { name: 'ארבע דרכים' })).toBeInTheDocument();
    const nick = screen.getByTestId('nickname');
    const first = nick.textContent;
    expect(first).toMatch(/^[א-ת]+־[א-ת]+־\d{2}$/);
    fireEvent.click(screen.getByRole('button', { name: 'כינוי אחר' }));
    expect(screen.getByTestId('nickname').textContent).not.toBe(first);
  });
});

describe('החלטה 1: משבצות נפתחות ברצף', () => {
  test('בהתחלה רק דרך 1 פתוחה לעריכה', () => {
    start();
    expect(editor(1)).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'עורך הקוד של דרך 2' })).not.toBeInTheDocument();
    expect(within(slot(2)).getByText('נפתחת אחרי דרך 1')).toBeInTheDocument();
  });
});

describe('זרימה מלאה: ראשון ← דומה מדי ← משפחה אחרת ← סיימתי (החלטות 1, 7, 34)', () => {
  test('המשוב, התגיות, והסיכום בסוף', async () => {
    start();

    await submit(1, 'x => 12 - x');
    expect(status()).toHaveTextContent('כיוון חדש!');
    expect(within(slot(1)).getByText('מתמטי · סכום קבוע')).toBeInTheDocument();
    expect(within(slot(1)).getByRole('img', { name: 'רמה: ישירה' })).toBeInTheDocument();
    expect(editor(2)).toBeInTheDocument();

    await submit(2, 'x => 6 + (6 - x)');
    expect(status()).toHaveTextContent('דומה מדי לדרך 1');
    expect(screen.queryByRole('textbox', { name: 'עורך הקוד של דרך 3' })).not.toBeInTheDocument();

    await submit(2, 'x => x ^ 2');
    expect(status()).toHaveTextContent('קבוצה חדשה: בוליאני');
    expect(within(slot(2)).getByText('בוליאני · XOR / ביטים')).toBeInTheDocument();
    expect(editor(3)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /סיימתי/ }));
    expect(screen.getByRole('heading', { name: /המתמטיקאי/ })).toBeInTheDocument();
    const persistence = screen.getByRole('region', { name: 'התמדה' });
    const stat = (label: string) => within(persistence).getByText(label).nextElementSibling;
    expect(stat('ניסיונות')).toHaveTextContent('3');
    expect(stat('דומה מדי')).toHaveTextContent('1');
    expect(screen.getAllByRole('listitem', { name: /^דרך \d$/ })).toHaveLength(2);
  });
});

describe('שלב 3: זרימה מלאה עד מסך הפרופיל (החלטות 12, 13, 34, 46, 69, 70)', () => {
  test('ארבעה פתרונות ← כותרת, ארכיטיפ, תיאור, מדדים, תגים, פתרונות וכרטיסי פרס', async () => {
    start();
    await submit(1, 'x => 12 - x');
    await submit(2, 'x => 35 / x');
    expect(status()).toHaveTextContent('אותו רעיון, כלי אחר');
    await submit(3, 'x => x ^ 2');
    await submit(4, 'x => ({5:7, 7:5})[x]');
    fireEvent.click(screen.getByRole('button', { name: /סיימתי, לפרופיל/ }));

    expect(screen.getByText('חשיבה מתמטית שהתגלגלה לביטים: רעיון אחד, שלושה כלים.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /המתמטיקאי/ })).toBeInTheDocument();
    expect(screen.getByText(/התחלת בחשבון/)).toBeInTheDocument();
    expect(screen.getByText(/לקחת רעיון אחד/)).toBeInTheDocument();

    expect(screen.getByRole('img', { name: 'רוחב: 3 מתוך 3 קבוצות' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: '4 כלים שונים, 2 רעיונות שונים' })).toBeInTheDocument();
    const levels = screen.getByRole('region', { name: 'מסלול הרמות' });
    expect(within(levels).getAllByRole('img', { name: /^רמה:/ })).toHaveLength(4);
    expect(screen.getByRole('region', { name: 'עצמאות' })).toHaveTextContent('4 מתוך 4 נמצאו בלי רמז');
    expect(screen.getByRole('region', { name: 'מקוריות' })).toHaveTextContent('ההשוואה מופיעה בהמשך העמוד');

    expect(screen.getByText('עצמאי לגמרי')).toBeInTheDocument();
    expect(screen.getByText('רעיון אחד, הרבה כלים')).toBeInTheDocument();
    expect(screen.queryByText('עבודה עם AI')).not.toBeInTheDocument();

    // כרטיסי פרס: 17 תאים פחות 4 שנמצאו, 4 מפתחות
    const prizes = screen.getByRole('region', { name: 'כרטיסי פרס' });
    const closed = () => within(prizes).queryAllByRole('button', { name: /^כרטיס סגור/ });
    expect(closed()).toHaveLength(13);
    expect(within(prizes).queryByRole('button', { name: /מספר אחד קבוע/ })).not.toBeInTheDocument(); // 12 - x נמצא
    expect(within(prizes).getByRole('status')).toHaveTextContent('נשארו 4 מפתחות');

    fireEvent.click(within(prizes).getByRole('button', { name: /המספר כמחרוזת/ }));
    const opened = within(prizes).getByRole('heading', { name: /מבני נתונים · השלמה/ });
    expect(opened).toHaveFocus();
    expect(within(prizes).getByText('x => "57".replace(x, "")').closest('pre')).toHaveAttribute('dir', 'ltr');
    expect(within(prizes).getByText(/מוחקים את x מתוך "57"/)).toBeInTheDocument();
    expect(within(prizes).getByRole('status')).toHaveTextContent('נשארו 3 מפתחות');

    for (const hint of [/5 ו-7 בעצמם/, /מה נשאר אחרי חלוקה/, /שפה של אפס ואחד/]) {
      fireEvent.click(within(prizes).getByRole('button', { name: hint }));
    }
    expect(within(prizes).getByRole('status')).toHaveTextContent('נגמרו המפתחות');
    expect(closed()).toHaveLength(9);
    for (const b of closed()) expect(b).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(closed()[0]);
    expect(closed()).toHaveLength(9);
    expect(within(prizes).getByText('רוצה עוד? מצאו עוד דרך בפעם הבאה.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'שוב מההתחלה' }));
    expect(screen.getByRole('heading', { name: 'ארבע דרכים' })).toBeInTheDocument();
  });
});

describe('החלטות 47–49: להסביר במילים', () => {
  const openWords = async () => {
    await submit(1, 'x => x');
    fireEvent.click(within(slot(1)).getByRole('button', { name: /אסביר במילים/ }));
  };
  const explain = (text: string) => {
    fireEvent.change(screen.getByRole('textbox', { name: 'ההסבר שלך במילים לדרך 1' }), { target: { value: text } });
    fireEvent.click(within(slot(1)).getByRole('button', { name: 'זה הרעיון שלי' }));
  };

  test('החלטה 71: הכפתור זמין מהרגע הראשון, בכל משבצת פעילה, בלי אימוג\'י', async () => {
    start();
    const button = within(slot(1)).getByRole('button', { name: 'אסביר במילים' });
    expect(button).toBeEnabled();
    expect(button).not.toHaveAttribute('aria-disabled');
    // הפוקוס עובר לשדה, ואחרי "ביטול" חוזר לכפתור
    fireEvent.click(button);
    expect(screen.getByRole('textbox', { name: 'ההסבר שלך במילים לדרך 1' })).toHaveFocus();
    fireEvent.click(within(slot(1)).getByRole('button', { name: 'ביטול' }));
    expect(within(slot(1)).getByRole('button', { name: 'אסביר במילים' })).toHaveFocus();
    await submit(1, 'x => 12 - x');
    expect(within(slot(2)).getByRole('button', { name: 'אסביר במילים' })).toBeInTheDocument();
    // משבצת שהתקבלה ומשבצת נעולה — בלי הכפתור
    expect(within(slot(1)).queryByRole('button', { name: 'אסביר במילים' })).not.toBeInTheDocument();
    expect(within(slot(3)).queryByRole('button', { name: 'אסביר במילים' })).not.toBeInTheDocument();
  });

  test('החלטה 71: שלוש משבצות במילים ברצף — בלי חסימה', async () => {
    start();
    const viaWords = async (n: number, text: string) => {
      fireEvent.click(within(slot(n)).getByRole('button', { name: 'אסביר במילים' }));
      fireEvent.change(screen.getByRole('textbox', { name: `ההסבר שלך במילים לדרך ${n}` }), { target: { value: text } });
      fireEvent.click(within(slot(n)).getByRole('button', { name: 'זה הרעיון שלי' }));
      fireEvent.click(within(slot(n)).getByRole('button', { name: 'כן, לזה' }));
      await waitFor(() => expect(editor(n + 1)).toBeInTheDocument());
    };
    await viaWords(1, '12 פחות המספר');
    await viaWords(2, 'xor של המספר עם 2');
    await viaWords(3, "מודולו: המספר ועוד 2, שארית של 4, ועוד 4");
    expect(within(slot(4)).getByRole('button', { name: 'אסביר במילים' })).toBeEnabled();
  });

  test('הסבר ← שלד ← מילוי 7 ו-5 ← המשבצת מלאה, "פתרון במילים"', async () => {
    start();
    await openWords();
    explain('מערך שבו המספרים יושבים במקומות');
    const confirm = within(slot(1)).getByRole('group', { name: 'לזה התכוונת?' });
    fireEvent.change(within(confirm).getByRole('spinbutton', { name: 'הערך של a (דרך 1)' }), { target: { value: '7' } });
    fireEvent.change(within(confirm).getByRole('spinbutton', { name: 'הערך של b (דרך 1)' }), { target: { value: '5' } });
    fireEvent.click(within(confirm).getByRole('button', { name: 'בדיקה' }));

    await waitFor(() => expect(editor(2)).toBeInTheDocument());
    expect(within(slot(1)).getByText('מבני נתונים · מערך לפי אינדקס')).toBeInTheDocument();
    expect(within(slot(1)).getByText('פתרון במילים')).toBeInTheDocument();
    expect(within(slot(1)).getByText('[0, 1, 2, 3, 4, 7, 6, 5][x]', { exact: false })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /סיימתי/ }));
    expect(screen.getByText(/רעיון אחד שלך הגיע במילים ולא בקוד/)).toBeInTheDocument();
  });

  test('"12 פחות המספר" — כל הפרמטרים בטקסט, "לזה התכוונת?" עם הקוד', async () => {
    start();
    await openWords();
    explain('12 פחות המספר');
    const confirm = within(slot(1)).getByRole('group', { name: 'לזה התכוונת?' });
    expect(within(confirm).getByText('x => 12 - x')).toHaveAttribute('dir', 'ltr');
    fireEvent.click(within(confirm).getByRole('button', { name: 'כן, לזה' }));
    await waitFor(() => expect(editor(2)).toBeInTheDocument());
  });

  test('"10 פחות המספר" — הכיוון ברור, המספרים לא', async () => {
    start();
    await openWords();
    explain('10 פחות המספר');
    fireEvent.click(within(slot(1)).getByRole('button', { name: 'כן, לזה' }));
    await waitFor(() =>
      expect(status()).toHaveTextContent('הכיוון ברור, אבל משהו בפרטים לא מסתדר'),
    );
  });

  test('בלי התאמה — ההסבר נשמר ומוצג בפרופיל', async () => {
    start();
    await openWords();
    explain('משהו עם הסדר של המספרים');
    expect(within(slot(1)).getByText(/ההסבר נשמר/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /סיימתי/ }));
    expect(screen.getByRole('heading', { name: 'רעיונות שלא הגיעו לקוד' })).toBeInTheDocument();
    expect(screen.getByText('משהו עם הסדר של המספרים')).toBeInTheDocument();
  });
});

describe('משוב לכל סוג Verdict', () => {
  test('לא עובד, מפר כללים, תנאי מוסווה', async () => {
    start();
    await submit(1, 'x => x');
    expect(status()).toHaveTextContent('לא עובד.');
    await submit(1, 'x => x == 5');
    expect(status()).toHaveTextContent('מפר את הכללים.');
    await submit(1, 'x => x - 5 ? 5 : 7');
    expect(status()).toHaveTextContent('תנאי מוסווה.');
    expect(status().textContent).not.toMatch(/\p{Extended_Pictographic}/u);
  });

  test('פורץ דרך — וואו', async () => {
    start();
    await submit(1, 'x => "-----7-5".indexOf(x)');
    expect(status()).toHaveTextContent('וואו, לא חשבנו על זה!');
  });

  test('מחרוזת — מתקבל עם הערה', async () => {
    start();
    await submit(1, 'x => "" + (12 - x)');
    expect(status()).toHaveTextContent('החזרתם מחרוזת');
  });
});

const PASTED = 'const swap = (x) => 12 - x;';

describe('החלטה 50: קוד שהגיע בבת אחת — שואלים, לא פוסלים', () => {
  test('השאלה נפתחת עם שלוש אפשרויות, והפוקוס עובר אליה', () => {
    start();
    pasteAndCheck(1, PASTED);
    const q = question(1)!;
    expect(q).toHaveTextContent('הקוד הגיע בבת אחת. איך הוא נוצר?');
    const buttons = within(q).getAllByRole('button');
    expect(buttons.map((b) => b.textContent)).toEqual([
      'כן, השתמשתי ב-AI. זה חלק מהדרך שלי לחשוב',
      'לא, כתבתי בעצמי',
      'אני רוצה להחליף פתרון',
    ]);
    expect(buttons[0]).toHaveFocus();
    // הקוד לא נמחק
    expect(editor(1)).toHaveValue(PASTED);
    expect(within(slot(1)).getByRole('button', { name: 'בדיקה' })).toHaveAttribute('aria-disabled', 'true');
  });

  test('1. "כן, השתמשתי ב-AI": עובר ב-analyze, ממלא את המשבצת עם תג "עבודה עם AI"; בפרופיל: חותמת ו"המנצח"', async () => {
    start();
    pasteAndCheck(1, PASTED);
    await choose(1, /כן, השתמשתי ב-AI/);
    expect(status()).toHaveTextContent('כיוון חדש!');
    expect(status()).toHaveTextContent('עבודה משותפת עם AI');
    expect(within(slot(1)).getByText('עבודה עם AI')).toBeInTheDocument();
    expect(within(slot(1)).queryByRole('img', { name: /^רמה:/ })).not.toBeInTheDocument();
    expect(editor(2)).toHaveFocus();

    fireEvent.click(screen.getByRole('button', { name: /סיימתי/ }));
    expect(screen.getByRole('heading', { name: /המנצח/ })).toBeInTheDocument();
    expect(within(screen.getByRole('list', { name: 'תגים' })).getByText('עבודה עם AI')).toBeInTheDocument();
    expect(screen.getByText(/הגיעה בעבודה משותפת עם AI, וזה סגנון בפני עצמו/)).toBeInTheDocument();
  });

  test('1. פתרון AI שנדחה — המשבצת נשארת פתוחה, והטיוטה שומרת על ההצהרה', async () => {
    start();
    pasteAndCheck(1, 'const swap = (x) => x + 0 + 0;');
    await choose(1, /כן, השתמשתי ב-AI/);
    expect(status()).toHaveTextContent('לא עובד.');
    // תיקון קטן ביד: בלי שאלה חוזרת, וממשיך להיות "עבודה עם AI"
    fireEvent.change(editor(1), { target: { value: 'const swap = (x) => 12 - x;' } });
    const before = seq();
    fireEvent.click(within(slot(1)).getByRole('button', { name: 'בדיקה' }));
    await waitFor(() => expect(seq()).not.toBe(before));
    expect(question(1)).not.toBeInTheDocument();
    expect(within(slot(1)).getByText('עבודה עם AI')).toBeInTheDocument();
  });

  test('2. "לא, כתבתי בעצמי": מתקבל כרגיל, עם רמה ובלי תג AI', async () => {
    start();
    pasteAndCheck(1, PASTED);
    await choose(1, /לא, כתבתי בעצמי/);
    expect(status()).toHaveTextContent('כיוון חדש!');
    expect(status()).not.toHaveTextContent('AI');
    expect(within(slot(1)).getByRole('img', { name: 'רמה: ישירה' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /סיימתי/ }));
    expect(screen.getByRole('heading', { name: /המתמטיקאי/ })).toBeInTheDocument();
    expect(screen.queryByText('עבודה עם AI')).not.toBeInTheDocument();
  });

  test('3. "אני רוצה להחליף פתרון" — הטיוטה מתנקה, בלי קנס, והפוקוס חוזר לעורך', async () => {
    start();
    pasteAndCheck(1, PASTED);
    await choose(1, /אני רוצה להחליף פתרון/);
    expect(editor(1)).toHaveValue('');
    expect(editor(1)).toHaveFocus();
    expect(status()).toHaveTextContent('דף חלק.');
    expect(screen.queryByRole('textbox', { name: 'עורך הקוד של דרך 2' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /סיימתי/ }));
    const persistence = screen.getByRole('region', { name: 'התמדה' });
    const stat = (label: string) => within(persistence).getByText(label).nextElementSibling;
    expect(stat('ניסיונות')).toHaveTextContent('0');
    expect(stat('נפסלו')).toHaveTextContent('0');
    expect(screen.queryByText('עבודה עם AI')).not.toBeInTheDocument();
  });

  test('עריכה של הקוד סוגרת את השאלה', () => {
    start();
    pasteAndCheck(1, PASTED);
    fireEvent.change(editor(1), { target: { value: PASTED + ' ' } });
    expect(question(1)).not.toBeInTheDocument();
  });
});

describe('סקירה, ממצאים 1, 3, 7: עקיפות והתרעות שווא בזיהוי', () => {
  test('1: אחרי "להחליף פתרון", אותה הדבקה שוב — עדיין נשאלת השאלה', async () => {
    start();
    pasteAndCheck(1, PASTED);
    await choose(1, /אני רוצה להחליף פתרון/);
    pasteAndCheck(1, PASTED);
    expect(question(1)).toBeInTheDocument();
  });

  test('3: הדבקה ← מחיקת הכול ← אותה הדבקה — עדיין נשאלת השאלה', () => {
    start();
    fireEvent.change(editor(1), { target: { value: PASTED } });
    fireEvent.change(editor(1), { target: { value: '' } });
    pasteAndCheck(1, PASTED);
    expect(question(1)).toBeInTheDocument();
  });

  test('7: Backspace ואחריו undo — לא חשוד', async () => {
    start();
    type(1, PASTED);
    let current = PASTED;
    for (let i = 0; i < 12; i += 1) {
      current = current.slice(0, -1);
      fireEvent.change(editor(1), { target: { value: current } });
    }
    fireEvent.input(editor(1), { target: { value: PASTED }, inputType: 'historyUndo' });
    expect(editor(1)).toHaveValue(PASTED);
    const before = seq();
    fireEvent.click(within(slot(1)).getByRole('button', { name: 'בדיקה' }));
    await waitFor(() => expect(seq()).not.toBe(before));
    expect(question(1)).not.toBeInTheDocument();
    expect(status()).toHaveTextContent('כיוון חדש!');
  });
});

describe('סקירה, ממצאים 4, 5, 6, 9, 10: בזמן שהבדיקה רצה', () => {
  test('רמז שנלחץ בזמן בדיקה לא נחשף ולא נדבק לפתרון', async () => {
    const { executor, release } = gatedExecutor();
    start({ ...testEnv(), executor });
    type(1, 'x => 12 - x');
    const check = within(slot(1)).getByRole('button', { name: 'בדיקה' });
    fireEvent.click(check);
    expect(check).toHaveTextContent('בודקים...');
    expect(check).toHaveAttribute('aria-disabled', 'true');
    expect(check).not.toBeDisabled(); // ממצא 9: לא disabled, כדי שהפוקוס לא ילך לאיבוד
    const hint = within(slot(1)).getByRole('button', { name: /רמז/ });
    expect(hint).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(hint);
    expect(within(slot(1)).queryByRole('list', { name: 'רמזים' })).not.toBeInTheDocument();

    await release();
    await waitFor(() => expect(editor(2)).toBeInTheDocument());
    expect(editor(2)).toHaveFocus();
    fireEvent.click(screen.getByRole('button', { name: /סיימתי/ }));
    expect(screen.getByRole('region', { name: 'עצמאות' })).toHaveTextContent('1 מתוך 1 נמצאו בלי רמז');
  });

  test('לחיצה כפולה על "בדיקה" נרשמת פעם אחת', async () => {
    const { executor, release } = gatedExecutor();
    start({ ...testEnv(), executor });
    type(1, 'x => x');
    const check = within(slot(1)).getByRole('button', { name: 'בדיקה' });
    fireEvent.click(check);
    fireEvent.click(check);
    await release();
    await waitFor(() => expect(status()).toHaveTextContent('לא עובד.'));
    fireEvent.click(screen.getByRole('button', { name: /סיימתי/ }));
    const persistence = screen.getByRole('region', { name: 'התמדה' });
    expect(within(persistence).getByText('ניסיונות').nextElementSibling).toHaveTextContent('1');
  });

  test('"סיימתי" בזמן בדיקה — מחכה לה, והניסיון האחרון בתוצאה', async () => {
    const { executor, release } = gatedExecutor();
    start({ ...testEnv(), executor });
    type(1, 'x => 12 - x');
    fireEvent.click(within(slot(1)).getByRole('button', { name: 'בדיקה' }));
    fireEvent.click(screen.getByRole('button', { name: /סיימתי/ }));
    expect(screen.queryByRole('heading', { name: /המתמטיקאי/ })).not.toBeInTheDocument();
    await release();
    expect(await screen.findByRole('heading', { name: /המתמטיקאי/ })).toBeInTheDocument();
    expect(screen.getAllByRole('listitem', { name: /^דרך \d$/ })).toHaveLength(1);
  });
});

describe('סקירה, ממצאים 8, 11: אזור status אחד וקבוע', () => {
  test('האזור נשאר אותו אלמנט, והודעה זהה מוכרזת שוב כצומת חדש', async () => {
    start();
    const region = status();
    await submit(1, 'x => x');
    const first = region.firstElementChild;
    expect(region).toHaveTextContent('לא עובד.');
    await submit(1, 'x => x');
    expect(status()).toBe(region);
    expect(region.firstElementChild).not.toBe(first);
    expect(region).toHaveTextContent('לא עובד.');
    expect(within(slot(1)).queryByRole('status')).not.toBeInTheDocument();
  });
});

describe('החלטה 51: הצעה עדינה למי שנתקע', () => {
  const NUDGE = 'נתקעת? אפשר להסביר במילים, לבקש רמז או לעבור לפרופיל. גם עצירה כאן מספרת לנו משהו.';

  test('אחרי 3 ניסיונות כושלים — שורה שקטה עם כפתור סגירה, פעם אחת למשבצת', async () => {
    start();
    await submit(1, 'x => x');
    await submit(1, 'x => x + 1');
    expect(screen.queryByText(NUDGE)).not.toBeInTheDocument();
    await submit(1, 'x => x + 2');
    expect(within(slot(1)).getByText(NUDGE)).toBeInTheDocument();
    // אפשר להמשיך לעבוד: העורך והבדיקה פתוחים, ו"להסביר במילים" זמין
    expect(within(slot(1)).getByRole('button', { name: /אסביר במילים/ })).toBeInTheDocument();
    fireEvent.click(within(slot(1)).getByRole('button', { name: 'סגירת ההצעה' }));
    expect(screen.queryByText(NUDGE)).not.toBeInTheDocument();
    expect(editor(1)).toHaveFocus();
    await submit(1, 'x => x + 3');
    expect(screen.queryByText(NUDGE)).not.toBeInTheDocument();
  });

  test('אחרי 4 דקות בלי פתרון — גם בלי אף ניסיון', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    try {
      let t = 0;
      start({ ...testEnv(), now: () => t });
      t = NUDGE_MS - 1;
      act(() => vi.advanceTimersByTime(NUDGE_CHECK_MS));
      expect(screen.queryByText(NUDGE)).not.toBeInTheDocument();
      t = NUDGE_MS;
      act(() => vi.advanceTimersByTime(NUDGE_CHECK_MS));
      expect(within(slot(1)).getByText(NUDGE)).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('סולם רמזים', () => {
  test('שלושה רמזים, ואז הכפתור נחסם', () => {
    start();
    const hint = () => within(slot(1)).getByRole('button', { name: /רמז/ });
    fireEvent.click(hint());
    expect(within(slot(1)).getByRole('list', { name: 'רמזים' }).children).toHaveLength(1);
    fireEvent.click(hint());
    fireEvent.click(hint());
    expect(within(slot(1)).getByRole('list', { name: 'רמזים' }).children).toHaveLength(3);
    expect(hint()).toBeDisabled();
  });
});
