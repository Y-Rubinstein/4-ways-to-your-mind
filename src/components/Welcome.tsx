// מסך הפתיחה: האתגר, הכללים, הכינוי האקראי וכפתור ההתחלה.
// אם יש אתגר פתוח מהפעם הקודמת — שורה עם "להמשיך" ו"להתחיל מחדש" (החלטה 78).
import { Swap, Topbar } from './bits';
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
            <span className="idx">01</span> אתגר אחד, ארבעה פתרונות
          </p>
          <h1 className="display">ארבע דרכים</h1>

          <div className="hero-grid">
            <div className="hero-copy">
              <p className="lead">
                כתבו פונקציה שמקבלת <span className="num">5</span> או <span className="num">7</span> ומחזירה את
                השני.
                <br />
                אחר כך עוד אחת, ועוד שתיים. כל אחת בדרך אחרת.
              </p>

              <div className="banned">
                <span className="banned-label mono">אסור:</span>
                <ul aria-label="אסור להשתמש">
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
                  <span className="nick-label mono">הכינוי שלך</span>
                  <span className="nick-value" aria-live="polite" data-testid="nickname">
                    {nickname}
                  </span>
                  <button type="button" className="nick-reroll mono" aria-label="כינוי אחר" onClick={onReroll}>
                    ↻
                  </button>
                </div>
                <button type="button" className="btn-primary" onClick={onStart}>
                  <span>מתחילים</span>
                  <span className="btn-arrow" aria-hidden="true">
                    ←
                  </span>
                </button>
              </div>
              <p className="privacy muted">בלי שם, בלי מייל. רק כינוי, והוא מוגרל.</p>
              <PrivacyNote />
            </div>

            <Swap />
          </div>
        </section>
      </main>
    </div>
  );
}
