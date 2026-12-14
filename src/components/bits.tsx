// רכיבים קטנים משותפים: מד רמה, סימן קבוצה, מפתח, איור ההחלפה, שעון שקט, פס עליון.
// בלי אימוג'י: סימנים טיפוגרפיים ו-SVG בקו דק, בצבעי tokens (החלטה 72).
import { Fragment, useEffect, useState, type ReactNode } from 'react';
import { LEVELS, getGroup, getLevel, type GroupId, type LevelId } from '../engine/families';
import { UI_TEXTS, type RichPart } from '../challenge/texts';

/** טקסט מקובץ הטקסטים, עם מספרים מודגשים וירידות שורה (RichPart). */
export function RichText({ parts }: { parts: readonly RichPart[] }) {
  return (
    <>
      {parts.map((part, i) => (
        <Fragment key={i}>
          {typeof part === 'string' ? part : 'num' in part ? <span className="num">{part.num}</span> : <br />}
        </Fragment>
      ))}
    </>
  );
}

/** ריבוע בצבע הקבוצה עם הסימן שלה (∑ ⊕ [ ] ✱). דקורטיבי: השם מופיע תמיד לידו. */
export function GroupMark({ group, off = false }: { group: GroupId; off?: boolean }) {
  return (
    <span className={off ? 'group-mark off' : 'group-mark'} data-group={group} dir="ltr" aria-hidden="true">
      {getGroup(group).glyph}
    </span>
  );
}

/** סימן בלי קבוצה (הסייר, המנצח): ריבוע מקווקו ריק. */
export function BlankMark() {
  return <span className="group-mark blank" aria-hidden="true" />;
}

/** מפתח בקו דק, לכרטיסי הפרס. */
export function KeyMark({ used = false }: { used?: boolean }) {
  return (
    <svg
      className={used ? 'key-mark used' : 'key-mark'}
      viewBox="0 0 24 12"
      width="24"
      height="12"
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="5" cy="6" r="4" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M9 6h13M18 6v4M21 6v3" fill="none" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

export function LevelMeter({ level }: { level: LevelId }) {
  const { rank, name } = getLevel(level);
  return (
    <span className="meter" role="img" aria-label={UI_TEXTS.levelAria(name)}>
      {LEVELS.map((l) => (
        <span key={l.id} className={l.rank <= rank ? 'tick on' : 'tick'} aria-hidden="true" />
      ))}
      <span className="meter-label" aria-hidden="true">
        {name}
      </span>
    </span>
  );
}

export function Swap() {
  return (
    <figure className="swap" aria-label={UI_TEXTS.swapAria}>
      <div className="swap-row mono" aria-hidden="true">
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

export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/** שעון שקט: נמדד ומוצג בקטן, בלי להלחיץ. `elapsed` מחזיר זמן פעיל (החלטה 76). */
export function QuietClock({ elapsed }: { elapsed: () => number }) {
  const [, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <span className="quiet-clock mono" dir="ltr" title={UI_TEXTS.elapsed}>
      <span className="visually-hidden">{UI_TEXTS.elapsed}: </span>
      {formatDuration(elapsed())}
    </span>
  );
}

export function Topbar({ children }: { children?: ReactNode }) {
  return (
    <header className="topbar">
      <div className="brand">
        <span className="brand-mark mono" aria-hidden="true">
          4
        </span>
        <span className="brand-name">{UI_TEXTS.appName}</span>
      </div>
      <div className="topbar-side">
        {children ?? <span className="mono topbar-meta">{UI_TEXTS.appMeta}</span>}
      </div>
    </header>
  );
}
