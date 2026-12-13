import type { ReactNode } from 'react';
import './styles/global.css';
import './App.css';

/*
 * Design preview (static). Shows the visual language on the welcome screen and
 * on the four challenge slots in each of their states. Reachable with ?design; the real flow lives in App.tsx.
 */

const BANNED = ['if', 'switch', '==', '!=', '<', '>', '? :', '&&'];

type Group = 'math' | 'bool' | 'struct' | 'break';

const GROUPS: { key: Group; name: string; families: string }[] = [
  { key: 'math', name: 'מתמטי', families: 'סכום קבוע · מכפלה · מודולו · ספרות' },
  { key: 'bool', name: 'בוליאני', families: 'XOR וביטים · הפיכת ספרה בינארית' },
  { key: 'struct', name: 'מבני נתונים', families: 'מיפוי · מערך לפי אינדקס · השלמה' },
  { key: 'break', name: 'פורץ דרך', families: 'כל מה שלא חשבנו עליו' },
];

const LEVELS = ['ישירה', 'עמוקה', 'יצירתית', 'מכלילה'];

/* Tiny hand-made highlighter for the preview; CodeMirror replaces it later. */
function Code({ children }: { children: ReactNode }) {
  return (
    <pre className="code mono" dir="ltr">
      <code>{children}</code>
    </pre>
  );
}
const K = ({ c }: { c: string }) => <span className="t-kw">{c}</span>;
const N = ({ c }: { c: string }) => <span className="t-num">{c}</span>;
const O = ({ c }: { c: string }) => <span className="t-op">{c}</span>;

function LevelMeter({ level }: { level: number }) {
  return (
    <span className="meter" aria-label={`רמה: ${LEVELS[level]}`}>
      {LEVELS.map((name, i) => (
        <span key={name} className={i <= level ? 'tick on' : 'tick'} />
      ))}
      <span className="meter-label">{LEVELS[level]}</span>
    </span>
  );
}

function Swap() {
  return (
    <figure className="swap" aria-label="5 הופך ל-7, ו-7 הופך ל-5">
      <div className="swap-row mono">
        <span className="swap-key">f(</span>
        <span className="swap-cell">
          <span className="d d-a">5</span>
          <span className="d d-b">7</span>
        </span>
        <span className="swap-key">)</span>
        <span className="swap-arrow">→</span>
        <span className="swap-cell out">
          <span className="d d-a">7</span>
          <span className="d d-b">5</span>
        </span>
      </div>
      <figcaption className="mono">x ∈ {'{'}5, 7{'}'}</figcaption>
    </figure>
  );
}

export default function DesignPreview() {
  return (
    <div className="page">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark mono" aria-hidden="true">
            4
          </span>
          <span className="brand-name">ארבע דרכים</span>
        </div>
        <span className="mono topbar-meta">אבחון סגנון חשיבה / JavaScript</span>
      </header>

      <main>
        {/* 01 — Welcome */}
        <section className="hero">
          <p className="eyebrow mono">
            <span className="idx">01</span> אתגר אחד, ארבעה פתרונות
          </p>
          <h1 className="display">ארבע דרכים</h1>

          <div className="hero-grid">
            <div className="hero-copy">
              <p className="lead">
                כתבו פונקציה שמקבלת <span className="num">5</span> או{' '}
                <span className="num">7</span> ומחזירה את השני.
                <br />
                אחר כך עוד אחת, ועוד שתיים. כל אחת בדרך אחרת.
              </p>

              <div className="banned">
                <span className="banned-label mono">אסור:</span>
                <ul>
                  {BANNED.map((r) => (
                    <li key={r} className="mono" dir="ltr">
                      {r}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="start">
                <div className="nick">
                  <span className="nick-label mono">הכינוי שלך</span>
                  <span className="nick-value">ינשוף־כתום־42</span>
                  <button type="button" className="nick-reroll mono" aria-label="כינוי אחר">
                    ↻
                  </button>
                </div>
                <button type="button" className="btn-primary">
                  <span>מתחילים</span>
                  <span className="btn-arrow" aria-hidden="true">
                    ←
                  </span>
                </button>
              </div>
            </div>

            <Swap />
          </div>
        </section>

        {/* 02 — Slots */}
        <section className="block">
          <div className="block-head">
            <span className="idx mono">02</span>
            <h2>המשבצות</h2>
            <p className="muted">משבצת נפתחת רק אחרי שהקודמת התקבלה.</p>
          </div>

          <ol className="slots">
            <li className="slot is-done" data-group="math">
              <div className="slot-head">
                <span className="slot-n mono">דרך 1</span>
                <span className="tag" data-group="math">
                  מתמטי · סכום קבוע
                </span>
              </div>
              <Code>
                <K c="const" /> swap <O c="=" /> (x) <O c="=>" /> <N c="12" /> <O c="-" /> x;
              </Code>
              <div className="slot-foot">
                <span className="status ok mono">✓ עובד</span>
                <LevelMeter level={0} />
              </div>
            </li>

            <li className="slot is-active is-warn">
              <div className="slot-head">
                <span className="slot-n mono">דרך 2</span>
                <span className="live mono">
                  <span className="live-dot" /> עורך
                </span>
              </div>
              <Code>
                <K c="const" /> swap <O c="=" /> (x) <O c="=>" /> <N c="6" /> <O c="+" /> (<N c="6" />{' '}
                <O c="-" /> x);<span className="caret" />
              </Code>
              <p className="feedback warn" role="status">
                <b>דומה מדי לדרך 1.</b> זה עדיין סכום קבוע, רק בעומק אחר. נסו כלי אחר.
              </p>
            </li>

            <li className="slot is-locked">
              <div className="slot-head">
                <span className="slot-n mono">דרך 3</span>
              </div>
              <p className="locked mono">נפתחת אחרי דרך 2</p>
            </li>

            <li className="slot is-locked">
              <div className="slot-head">
                <span className="slot-n mono">דרך 4</span>
              </div>
              <p className="locked mono">נפתחת אחרי דרך 3</p>
            </li>
          </ol>
        </section>

        {/* 03 — Feedback vocabulary */}
        <section className="block">
          <div className="block-head">
            <span className="idx mono">03</span>
            <h2>משוב</h2>
            <p className="muted">תגובה מיידית לכל פתרון.</p>
          </div>
          <ul className="feedback-list">
            <li className="feedback new">
              <b>כיוון חדש!</b> משפחה שעוד לא השתמשתם בה.
            </li>
            <li className="feedback wow">
              <b>וואו, לא חשבנו על זה!</b> פתרון שלא מתאים לאף משפחה מוכרת.
            </li>
            <li className="feedback warn">
              <b>דומה מדי.</b> אותה טכניקה כמו פתרון קודם.
            </li>
            <li className="feedback bad">
              <b>תנאי מוסווה.</b> טרנרי הוא if בתחפושת. יפה שניסיתם.
            </li>
          </ul>
        </section>

        {/* 04 — Legend */}
        <section className="block">
          <div className="block-head">
            <span className="idx mono">04</span>
            <h2>מפת החשיבה</h2>
            <p className="muted">ארבע קבוצות, ארבע רמות.</p>
          </div>
          <div className="legend">
            <ul className="groups">
              {GROUPS.map((g) => (
                <li key={g.key} data-group={g.key}>
                  <span className="swatch" />
                  <span className="g-name">{g.name}</span>
                  <span className="g-fam muted">{g.families}</span>
                </li>
              ))}
            </ul>
            <ol className="levels">
              {LEVELS.map((name, i) => (
                <li key={name}>
                  <LevelMeter level={i} />
                </li>
              ))}
            </ol>
          </div>
        </section>
      </main>

      <footer className="foot mono">
        <span>תצוגת עיצוב · שלב 0</span>
        <span dir="ltr">f(5) = 7 · f(7) = 5</span>
      </footer>
    </div>
  );
}
