// זרימות של האפליקציה מול הלקוח של Supabase, עם לקוח מדומה (החלטות 67, 83).
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from './App';
import { syncExecutor } from './engine/execute';
import type { ChallengeEnv } from './components/env';
import { TextareaEditor } from './components/TextareaEditor';
import { loadLastSavedRef, memoryStore } from './challenge/progress';
import { saveResult, sendReport, updatePrizeChoices } from './community/client';

vi.mock('./community/client', async (importOriginal) => {
  const orig = await importOriginal<typeof import('./community/client')>();
  return {
    ...orig,
    isCommunityConfigured: () => true,
    saveResult: vi.fn(async () => ({ id: 'row-1', token: 'secret-1' })),
    updatePrizeChoices: vi.fn(async () => true),
    sendReport: vi.fn(async () => true),
  };
});

const REF = { id: 'row-1', token: 'secret-1' };

function env(store = memoryStore()): Partial<ChallengeEnv> {
  let t = 0;
  return { executor: syncExecutor, Editor: TextareaEditor, now: () => (t += 1000), storage: store };
}

const editor = (n: number) => screen.getByRole('textbox', { name: `עורך הקוד של דרך ${n}` });
const slot = (n: number) => screen.getByRole('listitem', { name: `דרך ${n}` });

/** "מקליד" בקטעים קצרים, כמו בן אדם, ואז "בדיקה". */
async function submit(n: number, code: string) {
  fireEvent.change(editor(n), { target: { value: '' } });
  for (let end = 8; end < code.length + 8; end += 8) {
    fireEvent.change(editor(n), { target: { value: code.slice(0, end) } });
  }
  fireEvent.click(within(slot(n)).getByRole('button', { name: 'בדיקה' }));
  await waitFor(() => expect(within(slot(n)).queryByRole('button', { name: 'בודקים...' })).not.toBeInTheDocument());
}

beforeEach(() => vi.clearAllMocks());

describe('החלטה 67: הדיווח שולח את הקוד של הניסיון שקיבל את המשוב', () => {
  test('טיוטה שלא נשלחה לא נכנסת לדיווח', async () => {
    render(<App env={env()} />);
    fireEvent.click(screen.getByRole('button', { name: /מתחילים/ }));
    await screen.findByRole('textbox', { name: 'עורך הקוד של דרך 1' });
    await submit(1, 'x => x');
    await within(slot(1)).findByText(/לא עובד/);
    fireEvent.change(editor(1), { target: { value: 'x => 1' } });

    fireEvent.click(within(slot(1)).getByRole('button', { name: 'המערכת טעתה כאן' }));
    fireEvent.change(within(slot(1)).getByLabelText('מה לדעתך היה צריך לקרות?'), { target: { value: 'זה עובד' } });
    fireEvent.click(within(slot(1)).getByRole('button', { name: 'שליחה' }));

    await waitFor(() => expect(sendReport).toHaveBeenCalledTimes(1));
    expect(vi.mocked(sendReport).mock.calls[0][0]).toMatchObject({ code: 'x => x', note: 'זה עובד' });
  });
});

describe('החלטה 83: בחירת כרטיס פרס אחרי רענון מגיעה לשרת', () => {
  test('המזהה והסוד נשמרים במכשיר, ואחרי רענון העדכון נשלח איתם', async () => {
    const store = memoryStore();
    render(<App env={env(store)} />);
    fireEvent.click(screen.getByRole('button', { name: /מתחילים/ }));
    await screen.findByRole('textbox', { name: 'עורך הקוד של דרך 1' });
    await submit(1, 'x => 12 - x');
    fireEvent.click(screen.getByRole('button', { name: /סיימתי/ }));
    await screen.findByRole('heading', { name: /המתמטיקאי/ });
    expect(saveResult).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(loadLastSavedRef(store)).toEqual(REF));

    cleanup(); // רענון
    render(<App env={env(store)} />);
    const prizes = screen.getByRole('region', { name: 'כרטיסי פרס' });
    fireEvent.click(within(prizes).getAllByRole('button', { name: /^כרטיס סגור/ })[0]);

    await waitFor(() => expect(updatePrizeChoices).toHaveBeenCalledTimes(1));
    const [choices, ref] = vi.mocked(updatePrizeChoices).mock.calls[0];
    expect(choices).toHaveLength(1);
    expect(ref).toEqual(REF);
    expect(loadLastSavedRef(store)).toEqual(REF); // נשאר אחרי שמירת הבחירה
  });

  test('"שוב מההתחלה" (להתחיל מחדש) מוחק גם אותם', async () => {
    const store = memoryStore();
    render(<App env={env(store)} />);
    fireEvent.click(screen.getByRole('button', { name: /מתחילים/ }));
    await screen.findByRole('textbox', { name: 'עורך הקוד של דרך 1' });
    await submit(1, 'x => 12 - x');
    fireEvent.click(screen.getByRole('button', { name: /סיימתי/ }));
    await screen.findByRole('heading', { name: /המתמטיקאי/ });
    await waitFor(() => expect(loadLastSavedRef(store)).toEqual(REF));
    fireEvent.click(screen.getByRole('button', { name: /שוב מההתחלה/ }));
    expect(loadLastSavedRef(store)).toBeNull();
  });
});
