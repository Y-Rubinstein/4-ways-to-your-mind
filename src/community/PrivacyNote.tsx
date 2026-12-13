// הודעת השקיפות במסך הפתיחה: מה נשמר ולמה (החלטה 65).
import { useId, useState } from 'react';
import { PRIVACY_TEXTS as T } from './texts';
import './community.css';

export function PrivacyNote() {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className="privacy-note">
      <p className="muted">
        {T.note}{' '}
        <button
          type="button"
          className="link-button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen((o) => !o)}
        >
          {open ? T.less : T.more}
        </button>
      </p>
      <ul id={id} className="privacy-details" aria-label={T.detailsLabel} hidden={!open}>
        {T.details.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </div>
  );
}
