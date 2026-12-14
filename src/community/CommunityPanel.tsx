// ההשוואה לקהילה בפרופיל (החלטות 13, 66): מקוריות אמיתית ואחוזון, רוחב מול מקוריות,
// מי מצא כל משפחה, ופילוח. רק סטטיסטיקה מצטברת — בלי קוד ובלי כינויים של אחרים.
import { lazy, memo, Suspense, useEffect, useMemo, useState } from 'react';
import type { ChallengeResult } from '../challenge/state';
import { LEVELS, getFamily } from '../engine/families';
import { ARCHETYPES } from '../profile/texts';
import { fetchCommunityStats, isCommunityConfigured } from './client';
import {
  IDEA_KEYS, MIN_PARTICIPANTS, distribution, familyShares, formatPercent, originalityPercentile,
  originalityScore, scatterPoints, shareOf, type CommunityStats, type DistributionRow,
} from './stats';
import { summarize } from './summary';
import { COMMUNITY_TEXTS as T } from './texts';
import { getIdea } from '../profile/ideas';
import './community.css';

// Recharts נטען רק כשיש מה להציג.
const BreadthOriginalityChart = lazy(() => import('./charts').then((m) => ({ default: m.BreadthOriginalityChart })));
const FamiliesChart = lazy(() => import('./charts').then((m) => ({ default: m.FamiliesChart })));

type Load = 'loading' | 'unavailable' | CommunityStats;

interface CommunityPanelProps {
  readonly result: ChallengeResult;
  /** מוזרקים בבדיקות. */
  readonly load?: () => Promise<CommunityStats | null>;
  readonly configured?: boolean;
}

/** ב-memo: פתיחת כרטיס פרס מרנדרת את הפרופיל מחדש, אבל ההשוואה לקהילה לא תלויה בבחירות. */
export const CommunityPanel = memo(function CommunityPanel({
  result, load = fetchCommunityStats, configured = isCommunityConfigured(),
}: CommunityPanelProps) {
  const [state, setState] = useState<Load>('loading');

  useEffect(() => {
    if (!configured) return;
    let alive = true;
    load()
      .catch(() => null)
      .then((stats) => {
        if (alive) setState(stats ?? 'unavailable');
      });
    return () => {
      alive = false;
    };
  }, [configured, load]);

  return (
    <section className="block community" aria-labelledby="community-title">
      <h3 id="community-title" className="section-title">{T.title}</h3>
      {!configured ? (
        <p className="muted">{T.offline}</p>
      ) : state === 'loading' ? (
        <p className="muted" role="status">{T.loading}</p>
      ) : state === 'unavailable' ? (
        <p className="muted">{T.unavailable}</p>
      ) : state.total === 0 ? (
        <p className="muted">{T.empty}</p>
      ) : state.total < MIN_PARTICIPANTS ? (
        <p className="muted">{T.few(state.total, MIN_PARTICIPANTS)}</p>
      ) : (
        <Comparison result={result} stats={state} />
      )}
    </section>
  );
});

function Comparison({ result, stats }: { result: ChallengeResult; stats: CommunityStats }) {
  const mine = useMemo(() => summarize(result), [result]);
  const score = originalityScore(mine.families, mine.ideas, stats);
  const percentile = score === null ? null : originalityPercentile(score, stats);
  const points = scatterPoints(stats);
  const families = familyShares(stats, mine.families);

  // המשפחות והרעיונות של המשתמש, מהנדיר לנפוץ.
  const familySentences = mine.families
    .map((id) => ({ id, share: shareOf(stats.families[id], stats.total) }))
    .sort((a, b) => a.share - b.share)
    .map(({ id, share }) => T.familySentence(formatPercent(share), getFamily(id).name));
  const ideaSentences = mine.ideas
    .filter((id) => id !== 'breakthrough')
    .map((id) => ({ id, share: shareOf(stats.ideas[id], stats.total) }))
    .sort((a, b) => a.share - b.share)
    .map(({ id, share }) => T.ideaSentence(formatPercent(share), getIdea(id).name));

  const archetypeRows = distribution(
    stats.archetypes,
    Object.entries(ARCHETYPES).map(([key, a]) => ({ key, label: a.name })),
    stats.total,
    [mine.archetype],
  );
  const ideaRows = distribution(stats.ideas, IDEA_KEYS, stats.total, mine.ideas);
  const levelRows = distribution(
    stats.peakLevels,
    [...LEVELS.map((l) => ({ key: l.id as string, label: l.name })), { key: 'none', label: T.noPeak }],
    stats.total,
    [mine.peak_level ?? 'none'],
  );

  return (
    <>
      <p className="muted community-sub">{T.basedOn(stats.total)}</p>

      <div className="community-originality">
        <div className="originality-figure">
          <h4 className="metric-title mono">{T.originality}</h4>
          {percentile !== null && score !== null ? (
            <>
              <p className="originality-number mono" aria-hidden="true">{percentile}</p>
              <p className="mono originality-unit" aria-hidden="true">{T.percentileLabel}</p>
              <p className="metric-value">{T.percentile(percentile)}</p>
              <p className="muted originality-score">{T.score(score)}</p>
            </>
          ) : (
            <p className="muted">{T.noOriginality}</p>
          )}
        </div>
        {familySentences.length + ideaSentences.length > 0 && (
          <ul className="rarity-list">
            {[...familySentences, ...ideaSentences].map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        )}
      </div>

      {score !== null && (
        <figure className="chart" aria-label={T.scatterAria(mine.groups_count, Math.round(score), stats.total)}>
          <figcaption>
            <h4 className="chart-title">{T.scatterTitle}</h4>
            <p className="muted">{T.scatterSub}</p>
          </figcaption>
          <div className="chart-plot" dir="ltr" aria-hidden="true">
            <Suspense fallback={null}>
              <BreadthOriginalityChart points={points} you={{ x: mine.groups_count, y: Math.round(score) }} />
            </Suspense>
          </div>
          <details className="chart-table">
            <summary>{T.table}</summary>
            <table>
              <caption className="visually-hidden">{T.scatterTitle}</caption>
              <thead>
                <tr><th scope="col">{T.colBreadth}</th><th scope="col">{T.colOriginality}</th><th scope="col">{T.colCount}</th></tr>
              </thead>
              <tbody>
                {points.map((p) => (
                  <tr key={`${p.x}:${p.y}`}><td className="mono">{p.x}</td><td className="mono">{p.y}</td><td className="mono">{p.n}</td></tr>
                ))}
              </tbody>
            </table>
          </details>
        </figure>
      )}

      <figure className="chart" aria-label={T.familiesAria}>
        <figcaption>
          <h4 className="chart-title">{T.familiesTitle}</h4>
          <p className="muted">{T.familiesSub}</p>
        </figcaption>
        <div className="chart-plot" dir="ltr" aria-hidden="true">
          <Suspense fallback={null}>
            <FamiliesChart rows={families} />
          </Suspense>
        </div>
        <details className="chart-table">
          <summary>{T.table}</summary>
          <table>
            <caption className="visually-hidden">{T.familiesTitle}</caption>
            <thead>
              <tr><th scope="col">{T.colFamily}</th><th scope="col">{T.colShare}</th><th scope="col">{T.colMine}</th></tr>
            </thead>
            <tbody>
              {families.map((f) => (
                <tr key={f.id} data-group={f.group}>
                  <td>{f.name}</td>
                  <td className="mono">{formatPercent(f.share)}</td>
                  <td>{f.mine ? T.yes : T.no}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      </figure>

      <h4 className="chart-title">{T.breakdownTitle}</h4>
      <div className="breakdown">
        <Distribution title={T.archetypes} rows={archetypeRows} />
        <Distribution title={T.ideas} rows={ideaRows} />
        <Distribution title={T.peakLevels} rows={levelRows} />
      </div>
    </>
  );
}

/** התפלגות כפסים ב-HTML: כל שורה היא טקסט מלא, כך שאין צורך בטבלה נפרדת. */
function Distribution({ title, rows }: { title: string; rows: readonly DistributionRow[] }) {
  return (
    <section className="metric" aria-label={title}>
      <h5 className="metric-title mono">{title}</h5>
      <ul className="dist">
        {rows.map((r) => (
          <li key={r.key} className={r.mine ? 'dist-row mine' : 'dist-row'}>
            <span className="dist-label">
              {r.label}
              {r.mine && <span className="tag-quiet dist-mine">{T.mine}</span>}
            </span>
            <span className="dist-track" aria-hidden="true">
              <span className="dist-bar" style={{ inlineSize: `${Math.round(r.share * 100)}%` }} />
            </span>
            <span className="mono dist-pct">{formatPercent(r.share)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
