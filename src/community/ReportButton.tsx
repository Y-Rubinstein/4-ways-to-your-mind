// "המערכת טעתה כאן" (החלטה 67): כל משתמש יכול לשמש בודק. כפתור קטן ליד המשוב במשבצת.
import { useEffect, useId, useState } from 'react';
import type { AttemptVerdict } from '../challenge/state';
import { MAX_REPORT_NOTE, isCommunityConfigured, sendReport, type ReportInput } from './client';
import { REPORT_TEXTS as T } from './texts';
import './community.css';

type Phase = 'closed' | 'writing' | 'sending' | 'sent' | 'failed';

interface ReportButtonProps {
  readonly code: string;
  readonly verdict: AttemptVerdict | null;
  /** מוזרק בבדיקות. */
  readonly send?: (input: ReportInput) => Promise<boolean>;
  /** בלי מפתחות אין לאן לשלוח, ולכן הכפתור לא מוצג. */
  readonly configured?: boolean;
}

export function ReportButton({ code, verdict, send = sendReport, configured = isCommunityConfigured() }: ReportButtonProps) {
  const [phase, setPhase] = useState<Phase>('closed');
  const [note, setNote] = useState('');
  const fieldId = useId();

  // משוב חדש — דיווח חדש.
  useEffect(() => {
    setPhase('closed');
    setNote('');
  }, [verdict]);

  if (!configured || !verdict || verdict.kind === 'withdrawn' || code.trim() === '') return null;

  const submit = async () => {
    if (note.trim() === '' || phase === 'sending') return;
    setPhase('sending');
    const ok = await send({ code, verdict, note });
    setPhase(ok ? 'sent' : 'failed');
  };

  if (phase === 'sent') {
    return (
      <p className="report-done muted" role="status">
        {T.thanks}
      </p>
    );
  }

  if (phase === 'closed') {
    return (
      <div className="report">
        <button type="button" className="link-button report-open mono" onClick={() => setPhase('writing')}>
          {T.open}
        </button>
      </div>
    );
  }

  return (
    <form
      className="report report-form"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <label htmlFor={fieldId}>{T.label}</label>
      <textarea
        id={fieldId}
        rows={2}
        maxLength={MAX_REPORT_NOTE}
        placeholder={T.placeholder}
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />
      <div className="report-actions">
        <button type="submit" className="btn-small" disabled={note.trim() === ''} aria-disabled={phase === 'sending' || undefined}>
          {phase === 'sending' ? T.sending : T.send}
        </button>
        <button type="button" className="link-button" onClick={() => setPhase('closed')}>
          {T.cancel}
        </button>
      </div>
      {phase === 'failed' && (
        <p className="report-failed" role="status">
          {T.failed}
        </p>
      )}
    </form>
  );
}
