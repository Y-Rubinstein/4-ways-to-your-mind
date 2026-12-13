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
    expect(screen.getByRole('heading', { name: 'הפרופיל בדרך' })).toBeInTheDocument();
    const stat = (label: string) => screen.getByText(label).nextElementSibling;
    expect(stat('פתרונות')).toHaveTextContent('2 / 4');
    expect(stat('ניסיונות')).toHaveTextContent('3');
    expect(stat('דומה מדי')).toHaveTextContent('1');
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
    expect(screen.getByText('🤖 סימני AI').nextElementSibling).toHaveTextContent('1');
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
