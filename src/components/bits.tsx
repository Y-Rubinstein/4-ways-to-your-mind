// רכיבים קטנים משותפים: מד רמה, איור ההחלפה, שעון שקט, פס עליון.
import { useEffect, useState, type ReactNode } from 'react';
import { LEVELS, getLevel, type LevelId } from '../engine/families';
import { UI_TEXTS } from '../challenge/texts';

export function LevelMeter({ level }: { level: LevelId }) {
  const { rank, name } = getLevel(level);
  return (
    <span className="meter" role="img" aria-label={`רמה: ${name}`}>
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
    <figure className="swap" aria-label="5 הופך ל-7, ו-7 הופך ל-5">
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

/** שעון שקט: נמדד ומוצג בקטן, בלי להלחיץ. */
export function QuietClock({ since, now }: { since: number; now: () => number }) {
  const [, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <span className="quiet-clock mono" dir="ltr" title={UI_TEXTS.elapsed}>
      <span className="visually-hidden">{UI_TEXTS.elapsed}: </span>
      {formatDuration(now() - since)}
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
        <span className="brand-name">ארבע דרכים</span>
      </div>
      <div className="topbar-side">
        {children ?? <span className="mono topbar-meta">אבחון סגנון חשיבה / JavaScript</span>}
      </div>
    </header>
  );
}
