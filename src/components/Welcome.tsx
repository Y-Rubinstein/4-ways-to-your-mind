// מסך הפתיחה: האתגר, הכללים, הכינוי האקראי וכפתור ההתחלה.
// אם יש אתגר פתוח מהפעם הקודמת — שורה עם "להמשיך" ו"להתחיל מחדש" (החלטה 78).
import { RichText, Swap, Topbar } from './bits';
import { PrivacyNote } from '../community/PrivacyNote';
import { UI_TEXTS } from '../challenge/texts';

const BANNED = ['if', 'switch', '==', '!=', '<', '>', '? :', '&&'];

interface ResumeOffer {
  readonly onContinue: () => void;
  readonly onDiscard: () => void;
}

interface WelcomeProps {
  readonly nickname: string;
  readonly onReroll: () => void;
  readonly onStart: () => void;
  /** יש אתגר שמור שלא הסתיים. */
  readonly resume?: ResumeOffer | null;
}

function ResumeRow({ onContinue, onDiscard }: ResumeOffer) {
  return (
    <div className="resume" role="group" aria-label={UI_TEXTS.resumeOpen}>
      <p className="resume-text">{UI_TEXTS.resumeOpen}</p>
      <div className="resume-actions">
        <button type="button" className="btn-secondary" onClick={onContinue}>
          <span>{UI_TEXTS.resumeContinue}</span>
          <span className="btn-arrow" aria-hidden="true">
            ←
          </span>
        </button>
        <button type="button" className="link-button" onClick={onDiscard}>
          {UI_TEXTS.resumeDiscard}
        </button>
      </div>
    </div>
  );
}

export function Welcome({ nickname, onReroll, onStart, resume }: WelcomeProps) {
  return (
    <div className="page">
      <Topbar />
      <main>
        <section className="hero">
          <p className="eyebrow mono">
            <span className="idx">01</span> {UI_TEXTS.welcomeEyebrow}
          </p>
          <h1 className="display">{UI_TEXTS.appName}</h1>

          <div className="hero-grid">
            <div className="hero-copy">
              <p className="lead">
                <RichText parts={UI_TEXTS.welcomeLead} />
              </p>

              <div className="banned">
                <span className="banned-label mono">{UI_TEXTS.bannedLabel}</span>
                <ul aria-label={UI_TEXTS.bannedAria}>
                  {BANNED.map((r) => (
                    <li key={r} className="mono" dir="ltr">
                      {r}
                    </li>
                  ))}
                </ul>
              </div>

              {resume && <ResumeRow {...resume} />}

              <div className="start">
                <div className="nick">
                  <span className="nick-label mono">{UI_TEXTS.nicknameLabel}</span>
                  <span className="nick-value" aria-live="polite" data-testid="nickname">
                    {nickname}
                  </span>
                  <button type="button" className="nick-reroll mono" aria-label={UI_TEXTS.nicknameReroll} onClick={onReroll}>
                    ↻
                  </button>
                </div>
                <button type="button" className="btn-primary" onClick={onStart}>
                  <span>{UI_TEXTS.start}</span>
                  <span className="btn-arrow" aria-hidden="true">
                    ←
                  </span>
                </button>
              </div>
              <p className="privacy muted">{UI_TEXTS.privacy}</p>
              <PrivacyNote />
            </div>

            <Swap />
          </div>
        </section>
      </main>
    </div>
  );
}
