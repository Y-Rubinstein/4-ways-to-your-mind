// "המערכת טעתה כאן" (החלטה 67) והודעת השקיפות (החלטה 65).
import { fireEvent, render, screen } from '@testing-library/react';
import type { AttemptVerdict } from '../challenge/state';
import { PrivacyNote } from './PrivacyNote';
import { ReportButton } from './ReportButton';

const verdict: AttemptVerdict = { kind: 'similar', family: 'constant-sum', level: 'direct', similarTo: 0, message: 'דומה מדי' };

describe('החלטה 67: דיווח על טעות', () => {
  test('פותח שדה, שולח את הקוד, ה-Verdict וההערה, ומודה', async () => {
    const send = vi.fn(async () => true);
    render(<ReportButton code="35 / x" verdict={verdict} send={send} configured />);
    fireEvent.click(screen.getByRole('button', { name: 'המערכת טעתה כאן' }));
    const field = screen.getByLabelText('מה לדעתך היה צריך לקרות?');
    const submit = screen.getByRole('button', { name: 'שליחה' });
    expect(submit).toBeDisabled();
    fireEvent.change(field, { target: { value: 'זו מכפלה, לא סכום' } });
    fireEvent.click(submit);
    expect(await screen.findByText('תודה! כל דיווח עוזר לנו לשפר את המערכת.')).toBeInTheDocument();
    expect(send).toHaveBeenCalledWith({ code: '35 / x', verdict, note: 'זו מכפלה, לא סכום' });
  });

  test('שליחה שנכשלה — הודעה עדינה, והשדה נשאר', async () => {
    render(<ReportButton code="35 / x" verdict={verdict} send={async () => false} configured />);
    fireEvent.click(screen.getByRole('button', { name: 'המערכת טעתה כאן' }));
    fireEvent.change(screen.getByLabelText('מה לדעתך היה צריך לקרות?'), { target: { value: 'טעות' } });
    fireEvent.click(screen.getByRole('button', { name: 'שליחה' }));
    expect(await screen.findByText(/לא הצלחנו לשלוח כרגע/)).toBeInTheDocument();
    expect(screen.getByLabelText('מה לדעתך היה צריך לקרות?')).toHaveValue('טעות');
  });

  test('ביטול סוגר בלי לשלוח', () => {
    const send = vi.fn(async () => true);
    render(<ReportButton code="35 / x" verdict={verdict} send={send} configured />);
    fireEvent.click(screen.getByRole('button', { name: 'המערכת טעתה כאן' }));
    fireEvent.click(screen.getByRole('button', { name: 'ביטול' }));
    expect(screen.queryByLabelText('מה לדעתך היה צריך לקרות?')).not.toBeInTheDocument();
    expect(send).not.toHaveBeenCalled();
  });

  test('לא מוצג: בלי מפתחות, בלי משוב, או אחרי "אני רוצה להחליף פתרון"', () => {
    const { rerender } = render(<ReportButton code="35 / x" verdict={verdict} configured={false} />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    rerender(<ReportButton code="35 / x" verdict={null} configured />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    rerender(<ReportButton code="35 / x" verdict={{ kind: 'withdrawn', message: '' }} configured />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});

describe('החלטה 65: הודעת שקיפות', () => {
  test('שורה קצרה, ו"מה נשמר?" פותח פירוט', () => {
    render(<PrivacyNote />);
    expect(screen.getByText(/הפתרונות נשמרים באופן אנונימי/)).toBeInTheDocument();
    const more = screen.getByRole('button', { name: 'מה נשמר?' });
    expect(more).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(more);
    expect(screen.getByRole('button', { name: 'הסתרה' })).toHaveAttribute('aria-expanded', 'true');
    const details = screen.getByRole('list', { name: 'מה נשמר' });
    expect(details.textContent).toContain('גם ניסיונות שנפסלו');
    expect(details.textContent).toContain('לא נשמרים שם, מייל או כתובת IP');
  });
});
