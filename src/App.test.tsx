import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from './App';
import { syncExecutor } from './engine/execute';
import type { ChallengeEnv } from './components/env';
import { TextareaEditor } from './components/TextareaEditor';

/** שעון מדומה: כל קריאה מתקדמת בשנייה, כך שהזמנים בהיסטוריה צפויים. */
function testEnv(): Partial<ChallengeEnv> {
  let t = 0;
  return { executor: syncExecutor, Editor: TextareaEditor, now: () => (t += 1000) };
}

function start() {
  render(<App env={testEnv()} />);
  fireEvent.click(screen.getByRole('button', { name: /מתחילים/ }));
}

const editor = (n: number) => screen.getByRole('textbox', { name: `עורך הקוד של דרך ${n}` });
const slot = (n: number) => screen.getByRole('listitem', { name: `דרך ${n}` });

/** "מקליד" את הקוד בקטעים קצרים, שנייה בין קטע לקטע (בשעון המדומה) — כמו בן אדם. */
function type(n: number, code: string) {
  fireEvent.change(editor(n), { target: { value: '' } });
  for (let end = 8; end < code.length + 8; end += 8) {
    fireEvent.change(editor(n), { target: { value: code.slice(0, end) } });
  }
}

async function submit(n: number, code: string, paste = false) {
  if (paste) fireEvent.change(editor(n), { target: { value: code } });
  else type(n, code);
  fireEvent.click(within(slot(n)).getByRole('button', { name: 'בדיקה' }));
  await waitFor(() => expect(within(slot(n)).getByRole('status')).not.toBeEmptyDOMElement());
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
    expect(within(slot(1)).getByRole('status')).toHaveTextContent('כיוון חדש!');
    expect(within(slot(1)).getByText('מתמטי · סכום קבוע')).toBeInTheDocument();
    expect(within(slot(1)).getByRole('img', { name: 'רמה: ישירה' })).toBeInTheDocument();
    expect(editor(2)).toBeInTheDocument();

    await submit(2, 'x => 6 + (6 - x)');
    expect(within(slot(2)).getByRole('status')).toHaveTextContent('דומה מדי לדרך 1');
    expect(screen.queryByRole('textbox', { name: 'עורך הקוד של דרך 3' })).not.toBeInTheDocument();

    await submit(2, 'x => x ^ 2');
    expect(within(slot(2)).getByRole('status')).toHaveTextContent('קבוצה חדשה: בוליאני');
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

describe('שלב 3: זרימה מלאה עד מסך הפרופיל (החלטות 12, 13, 34, 46)', () => {
  test('ארבעה פתרונות ← ארכיטיפ, תיאור, מדדים, תגים, פתרונות וגלריה', async () => {
    start();
    await submit(1, 'x => 12 - x');
    await submit(2, 'x => 35 / x');
    expect(within(slot(2)).getByRole('status')).toHaveTextContent('אותו רעיון, כלי אחר');
    await submit(3, 'x => x ^ 2');
    await submit(4, 'x => ({5:7, 7:5})[x]');
    fireEvent.click(screen.getByRole('button', { name: /סיימתי — לפרופיל/ }));

    expect(screen.getByRole('heading', { name: /המתמטיקאי/ })).toBeInTheDocument();
    expect(screen.getByText(/התחלת בחשבון/)).toBeInTheDocument();
    expect(screen.getByText(/לקחת רעיון אחד/)).toBeInTheDocument();

    expect(screen.getByRole('img', { name: 'רוחב: 3 מתוך 3 קבוצות' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: '4 כלים שונים, 2 רעיונות שונים' })).toBeInTheDocument();
    const levels = screen.getByRole('region', { name: 'מסלול הרמות' });
    expect(within(levels).getAllByRole('img', { name: /^רמה:/ })).toHaveLength(4);
    expect(screen.getByRole('region', { name: 'עצמאות' })).toHaveTextContent('4 מתוך 4 נמצאו בלי רמז');
    expect(screen.getByRole('region', { name: 'מקוריות' })).toHaveTextContent('יחושב בשלב 4');

    expect(screen.getByText('עצמאי לגמרי')).toBeInTheDocument();
    expect(screen.getByText('רעיון אחד, הרבה כלים')).toBeInTheDocument();
    expect(screen.queryByText('סימני AI')).not.toBeInTheDocument();

    // הגלריה: משפחה שלא נוסתה, ולחיצה על הדוגמה מציגה הסבר
    const gallery = screen.getByRole('heading', { name: 'הדרכים שלא חשבת עליהן' }).parentElement!;
    const example = within(gallery).getByRole('button', { name: /"57"\.replace/ });
    expect(example).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(example);
    expect(example).toHaveAttribute('aria-expanded', 'true');
    expect(within(gallery).getByText(/מוחק את x מהמחרוזת/)).toBeVisible();
    expect(within(gallery).queryByText(/סכום קבוע/)).not.toBeInTheDocument();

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

  test('הכפתור מופיע רק אחרי "לא עובד" או שגיאת תחביר', async () => {
    start();
    expect(within(slot(1)).queryByRole('button', { name: /אסביר במילים/ })).not.toBeInTheDocument();
    await submit(1, 'x => x');
    expect(within(slot(1)).getByRole('button', { name: /אסביר במילים/ })).toBeInTheDocument();
  });

  test('הסבר ← שלד ← מילוי 7 ו-5 ← המשבצת מלאה ✍️', async () => {
    start();
    await openWords();
    explain('מערך שבו המספרים יושבים במקומות');
    const confirm = within(slot(1)).getByRole('group', { name: 'לזה התכוונת?' });
    fireEvent.change(within(confirm).getByRole('spinbutton', { name: 'הערך של a (דרך 1)' }), { target: { value: '7' } });
    fireEvent.change(within(confirm).getByRole('spinbutton', { name: 'הערך של b (דרך 1)' }), { target: { value: '5' } });
    fireEvent.click(within(confirm).getByRole('button', { name: 'בדיקה' }));

    await waitFor(() => expect(editor(2)).toBeInTheDocument());
    expect(within(slot(1)).getByText('מבני נתונים · מערך לפי אינדקס')).toBeInTheDocument();
    expect(within(slot(1)).getByText('✍️ פתרון במילים')).toBeInTheDocument();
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
      expect(within(slot(1)).getByRole('status')).toHaveTextContent('הכיוון ברור, אבל משהו בפרטים לא מסתדר'),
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
    expect(within(slot(1)).getByRole('status')).toHaveTextContent('לא עובד.');
    await submit(1, 'x => x == 5');
    expect(within(slot(1)).getByRole('status')).toHaveTextContent('מפר את הכללים.');
    await submit(1, 'x => x - 5 ? 5 : 7');
    expect(within(slot(1)).getByRole('status')).toHaveTextContent('🦁');
  });

  test('פורץ דרך — וואו', async () => {
    start();
    await submit(1, 'x => "-----7-5".indexOf(x)');
    expect(within(slot(1)).getByRole('status')).toHaveTextContent('וואו, לא חשבנו על זה!');
  });

  test('מחרוזת — מתקבל עם הערה', async () => {
    start();
    await submit(1, 'x => "" + (12 - x)');
    expect(within(slot(1)).getByRole('status')).toHaveTextContent('החזרתם מחרוזת');
  });
});

describe('החלטה 4: הדבקה נפסלת ונרשמת', () => {
  test('קוד ארוך שנכנס בבת אחת — הודעת AI, הטיוטה מתנקה, ונספר בסיכום', async () => {
    start();
    await submit(1, 'const swap = (x) => 12 - x;', true);
    expect(within(slot(1)).getByRole('status')).toHaveTextContent(
      'אתה רוצה לבדוק את סגנון החשיבה שלך, או של ה-AI שלך? 🤖',
    );
    expect(editor(1)).toHaveValue('');
    expect(screen.queryByRole('textbox', { name: 'עורך הקוד של דרך 2' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /סיימתי/ }));
    expect(screen.getByText('סימני AI')).toBeInTheDocument();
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
