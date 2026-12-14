// מסך הפרופיל (שלב 3): כותרת סיכום, ארכיטיפ ותיאור, מדדים, תגים, הפתרונות וכרטיסי הפרס.
// מחליף את המסך הזמני של החלטה 39. בלי אימוג'י: סימני קבוצה, מד רמה וחותמות (החלטה 72).
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { ChallengeResult, PrizeChoice } from '../challenge/state';
import { CORE_GROUPS, getFamily, getGroup } from '../engine/families';
import { summaryHeadline } from '../profile/headlines';
import { getIdea } from '../profile/ideas';
import { buildInsights, pickTopInsights, type Insight } from '../profile/insights';
import { isOpened, keysLeft, openPrize, prizeCardsFor, prizeKeys, type PrizeCard } from '../profile/prizes';
import { buildProfile, isCoded, type Profile } from '../profile/profile';
import {
  ARCHETYPES, BADGES, PACE_LABELS, PROFILE_TEXTS as T, TRANSITION_LABELS, describeProfile,
} from '../profile/texts';
import { BlankMark, GroupMark, KeyMark, LevelMeter, Topbar, formatDuration } from './bits';
import { useActiveClock } from './env';
import { CommunityPanel } from '../community/CommunityPanel';

function Metric({ title, className, children }: { title: string; className?: string; children: ReactNode }) {
  return (
    <section className={className ? `metric ${className}` : 'metric'} aria-label={title}>
      <h4 className="metric-title">{title}</h4>
      {children}
    </section>
  );
}

function Breadth({ profile }: { profile: Profile }) {
  const { count, groups } = profile.breadth;
  return (
    <Metric title={T.breadth} className="metric-breadth">
      <div className="breadth" role="img" aria-label={`${T.breadth}: ${T.breadthOf(count)}`}>
        {CORE_GROUPS.map((g) => (
          <GroupMark key={g} group={g} off={!groups.includes(g)} />
        ))}
      </div>
      <p className="metric-value">{T.breadthOf(count)}</p>
    </Metric>
  );
}

function LevelPath({ profile }: { profile: Profile }) {
  return (
    <Metric title={T.levelPath}>
      <ol className="level-path">
        {profile.levelPath.map((level, i) => (
          <li key={i}>
            <span className="level-path-n">{T.way(i + 1)}</span>
            {level === 'words' ? (
              <span className="level-path-none">{T.byWords}</span>
            ) : level === 'ai' ? (
              <span className="level-path-none">{T.byAi}</span>
            ) : level ? (
              <LevelMeter level={level} />
            ) : (
              <span className="muted level-path-none">{T.unsolved}</span>
            )}
          </li>
        ))}
      </ol>
      {profile.wordsCount > 0 && <p className="muted metric-note">{T.wordsNote}</p>}
      {profile.ai.solutions > 0 && <p className="muted metric-note">{T.aiNote}</p>}
    </Metric>
  );
}

function Ideas({ profile }: { profile: Profile }) {
  const tools = profile.toolBreadth.count;
  const ideas = profile.ideaBreadth.count;
  return (
    <Metric title={T.ideas}>
      <div className="ideas-count" role="img" aria-label={T.ideasAria(tools, ideas)}>
        <span aria-hidden="true">{T.toolsOf(tools)}</span>
        <span aria-hidden="true">←</span>
        <span aria-hidden="true">{T.ideasOf(ideas)}</span>
      </div>
      {ideas > 0 && (
        <ul className="idea-chips">
          {profile.ideaBreadth.ideas.map((id) => (
            <li key={id}>{getIdea(id).name}</li>
          ))}
        </ul>
      )}
    </Metric>
  );
}

function Independence({ profile }: { profile: Profile }) {
  const { alone, total } = profile.independence;
  return (
    <Metric title={T.independence}>
      {total > 0 ? (
        <>
          <ul className="independence" aria-label={T.independenceOf(alone, total)}>
            {profile.solutions.filter(isCoded).map((s) => (
              <li key={s.slot} className={s.aided ? 'aided' : 'alone'}>
                <span className="mono">{s.slot + 1}</span> {s.aided ? T.aided : T.alone}
              </li>
            ))}
          </ul>
          <p className="metric-value">{T.independenceOf(alone, total)}</p>
        </>
      ) : (
        <p className="muted">{T.noData}</p>
      )}
    </Metric>
  );
}

function Pace({ profile }: { profile: Profile }) {
  const max = Math.max(1, ...profile.solutions.map((s) => s.msFromSlotStart));
  return (
    <Metric title={T.pace}>
      {profile.solutions.length > 0 ? (
        <ul className="pace">
          {profile.solutions.map((s) => (
            <li key={s.slot} data-pace={s.pace}>
              <span className="mono pace-n">{s.slot + 1}</span>
              <span className="pace-track" aria-hidden="true">
                <span className="pace-bar" style={{ inlineSize: `${Math.max(4, (s.msFromSlotStart / max) * 100)}%` }} />
              </span>
              <span className="mono pace-time" dir="ltr">{formatDuration(s.msFromSlotStart)}</span>
              <span className="pace-label">{PACE_LABELS[s.pace]}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">{T.noData}</p>
      )}
    </Metric>
  );
}

function Persistence({ profile }: { profile: Profile }) {
  const p = profile.persistence;
  return (
    <Metric title={T.persistence}>
      <dl className="mini-stats">
        <div><dt>{T.attempts}</dt><dd>{p.attempts}</dd></div>
        <div><dt>{T.similar}</dt><dd>{p.similar}</dd></div>
        <div><dt>{T.rejected}</dt><dd>{p.rejected}</dd></div>
        <div><dt>{T.hints}</dt><dd>{p.hints}</dd></div>
      </dl>
      <p className="metric-value">
        {T.transitions}: {TRANSITION_LABELS[profile.transitions.style]}
      </p>
    </Metric>
  );
}

/** כרטיס פרס אחד: סגור (רמז ומפתח) או פתוח (קוד, משפחה ורעיון, הסבר). החלטה 69. */
function PrizeCardView({
  card,
  open,
  canOpen,
  focus,
  onOpen,
}: {
  card: PrizeCard;
  open: boolean;
  canOpen: boolean;
  focus: boolean;
  onOpen: (card: PrizeCard) => void;
}) {
  const title = useRef<HTMLHeadingElement>(null);
  // הכפתור נעלם כשהכרטיס נפתח, ולכן הפוקוס עובר לכותרת שלו.
  useEffect(() => {
    if (open && focus) title.current?.focus();
  }, [open, focus]);

  if (!open) {
    // aria-disabled ולא disabled: גם כשנגמרו המפתחות, אפשר להגיע במקלדת לרמזים שעל הכרטיסים.
    return (
      <li className="prize is-closed">
        <button
          type="button"
          className="prize-closed"
          aria-disabled={!canOpen || undefined}
          aria-label={canOpen ? T.prizeOpenAria(card.hint) : T.prizeLockedAria(card.hint)}
          onClick={() => {
            if (canOpen) onOpen(card);
          }}
        >
          <span className="prize-hint">{card.hint}</span>
          <span className="prize-action" aria-hidden="true">
            <KeyMark /> {T.prizeOpen}
          </span>
        </button>
      </li>
    );
  }

  return (
    <li className="prize is-open" data-group={card.group}>
      <h4 ref={title} tabIndex={-1} className="prize-title">
        <GroupMark group={card.group} />
        <span>
          {getGroup(card.group).name} · {card.name}
        </span>
      </h4>
      <p className="prize-idea">{card.idea}</p>
      <pre className="code mono prize-code" dir="ltr">
        <code>{card.code}</code>
      </pre>
      <p className="prize-explain">{card.explain}</p>
      <LevelMeter level={card.level} />
    </li>
  );
}

function Prizes({
  result,
  choices,
  justOpened,
  onOpen,
}: {
  result: ChallengeResult;
  choices: readonly PrizeChoice[];
  /** הכרטיס שהמשתמש פתח עכשיו, בלחיצה. רק אליו עובר הפוקוס (לא בטעינה של בחירות קודמות). */
  justOpened: PrizeCard | null;
  onOpen: (card: PrizeCard) => void;
}) {
  const cards = useMemo(() => prizeCardsFor(result.solutions), [result.solutions]);
  const keys = prizeKeys(result.solutions);
  const left = keysLeft(keys, choices);
  const closedLeft = cards.some((c) => !isOpened(c, choices));

  return (
    <section className="block" aria-labelledby="prizes-title">
      <h3 id="prizes-title" className="section-title">{T.prizesTitle}</h3>
      {cards.length === 0 ? (
        <p className="muted section-sub">{T.prizesEmpty}</p>
      ) : (
        <>
          <p className="muted section-sub">{result.solutions.length > 0 ? T.prizesSub : T.prizesSubNone}</p>
          <p className="keys" role="status">
            <span className="keys-row" aria-hidden="true">
              {Array.from({ length: keys }, (_, i) => (
                <KeyMark key={i} used={i < choices.length} />
              ))}
            </span>
            {justOpened && <span className="visually-hidden">{T.prizeOpened(justOpened.name)}. </span>}
            {T.keysLeft(left)}
          </p>
          <ul className="prizes">
            {cards.map((card) => (
              <PrizeCardView
                key={card.id}
                card={card}
                open={isOpened(card, choices)}
                canOpen={left > 0}
                focus={justOpened?.id === card.id}
                onOpen={onOpen}
              />
            ))}
          </ul>
          {left === 0 && closedLeft && <p className="prizes-more">{T.prizesMore}</p>}
        </>
      )}
    </section>
  );
}

export function ProfileScreen({
  result,
  onRestart,
  onPrizeChoices,
}: {
  result: ChallengeResult;
  onRestart: () => void;
  /** נקרא אחרי כל כרטיס שנפתח, עם כל הבחירות עד עכשיו (החלטות 34, 69). */
  onPrizeChoices?: (choices: readonly PrizeChoice[]) => void;
}) {
  // זמן פעיל: זמן ברקע לא נספר בקצב בחירת הפרס (החלטה 76).
  const clock = useActiveClock();
  const profile = useMemo(() => buildProfile(result), [result]);
  const archetype = ARCHETYPES[profile.archetype];
  const headline = summaryHeadline(profile);
  const sentences = describeProfile(profile);
  const archetypeGroup = profile.leadGroup;

  const [openedAt] = useState(() => clock.active());
  const [prizeChoices, setPrizeChoices] = useState<readonly PrizeChoice[]>(() => result.prizeChoices);
  const [justOpened, setJustOpened] = useState<PrizeCard | null>(null);
  // תובנות הפרס תלויות בבחירות החיות, ולכן הן נלקחות מה-state ולא מ-result (specs/stage-5/insights.md).
  const insights = useMemo(
    () => pickTopInsights(buildInsights(result, { prizeChoices, profile })),
    [result, prizeChoices, profile],
  );
  const pathInsights = insights.filter((i) => !i.kind.startsWith('prize-'));
  const prizeInsights = insights.filter((i) => i.kind.startsWith('prize-'));
  const handleOpen = (card: PrizeCard) => {
    const next = openPrize(prizeChoices, card, prizeKeys(result.solutions), clock.active() - openedAt);
    if (next === prizeChoices) return;
    setPrizeChoices(next);
    setJustOpened(card);
    onPrizeChoices?.(next);
  };

  return (
    <div className="page profile">
      <Topbar>
        <span className="topbar-nick">{result.nickname}</span>
        <span className="quiet-clock mono" dir="ltr">{formatDuration(result.durationMs)}</span>
      </Topbar>
      <main>
        <section className="block" aria-labelledby="profile-title" aria-describedby="profile-headline">
          <div className="block-head">
            <span className="idx mono">03</span>
            <p className="eyebrow">{T.title}</p>
          </div>
          <p id="profile-headline" className="summary-headline">{headline}</p>
          <div className="archetype" data-group={archetypeGroup}>
            <h2 id="profile-title" className="archetype-name">
              {archetypeGroup ? <GroupMark group={archetypeGroup} /> : <BlankMark />}
              <span>{archetype.name}</span>
            </h2>
            <div className="archetype-text">
              {sentences.map((s) => (
                <p key={s}>{s}</p>
              ))}
            </div>
          </div>
        </section>

        <section className="block" aria-labelledby="metrics-title">
          <h3 id="metrics-title" className="section-title">{T.metricsTitle}</h3>
          <div className="metrics">
            <Breadth profile={profile} />
            <Ideas profile={profile} />
            <LevelPath profile={profile} />
            <Independence profile={profile} />
            <Pace profile={profile} />
            <Persistence profile={profile} />
            <Metric title={T.originality} className="is-pending">
              <p className="muted">{T.originalityLater}</p>
            </Metric>
          </div>

          {profile.badges.length > 0 && (
            <>
              <h3 className="section-title">{T.badgesTitle}</h3>
              <ul className="badges" aria-label={T.badgesTitle}>
                {profile.badges.map((b) => (
                  <li key={b} className="badge" data-badge={b}>
                    <span className="stamp">{BADGES[b].name}</span>
                    <span className="badge-detail">{BADGES[b].detail}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>

        <InsightList id="insights-title" title={T.insightsTitle} sub={T.insightsSub} items={pathInsights} />

        <section className="block" aria-labelledby="solutions-title">
          <h3 id="solutions-title" className="section-title">{T.solutionsTitle}</h3>
          {profile.solutions.length === 0 ? (
            <p className="muted">{T.noSolutions}</p>
          ) : (
            <ol className="raw-solutions">
              {profile.solutions.map((s) => {
                const family = getFamily(s.family);
                return (
                  <li key={s.slot} data-group={s.group} aria-label={T.way(s.slot + 1)}>
                    <span className="raw-level">{T.way(s.slot + 1)}</span>
                    <span className="tag" data-group={s.group}>
                      {getGroup(s.group).name} · {family.name}
                    </span>
                    {s.secondaryFamily && (
                      <span className="tag-quiet">{T.secondary(getFamily(s.secondaryFamily).name)}</span>
                    )}
                    {s.aiDeclared ? (
                      <span className="tag-quiet">{T.byAi}</span>
                    ) : s.viaWords ? (
                      <>
                        <span className="tag-quiet">{T.byWords}</span>
                        <span className="muted">{T.wordsNoLevel}</span>
                      </>
                    ) : (
                      <>
                        <LevelMeter level={s.level} />
                        <span className="tag-quiet">{s.aided ? T.aided : T.alone}</span>
                      </>
                    )}
                    {s.stringNote && <span className="tag-quiet">{T.stringNote}</span>}
                    {s.equivalentTo !== null && <span className="tag-quiet">{T.equivalentTo(s.equivalentTo + 1)}</span>}
                    <code className="mono" dir="ltr">{s.code}</code>
                    {s.words && <blockquote className="words-quote">{s.words}</blockquote>}
                  </li>
                );
              })}
            </ol>
          )}
        </section>

        {profile.explanations.length > 0 && (
          <section className="block" aria-labelledby="explanations-title">
            <h3 id="explanations-title" className="section-title">{T.explanationsTitle}</h3>
            <p className="muted section-sub">{T.explanationsSub}</p>
            <ul className="explanations">
              {profile.explanations.map((e, i) => (
                <li key={i}>
                  <span className="raw-level">{T.way(e.slot + 1)}</span>
                  <blockquote className="words-quote">{e.text}</blockquote>
                </li>
              ))}
            </ul>
          </section>
        )}

        <CommunityPanel result={result} />

        <Prizes result={result} choices={prizeChoices} justOpened={justOpened} onOpen={handleOpen} />
        <InsightList id="prize-insights-title" title={T.prizeInsightsTitle} items={prizeInsights} />

        <section className="block">
          <div className="finish-row">
            <button type="button" className="btn-secondary" onClick={onRestart}>
              {T.restart}
            </button>
          </div>
        </section>
      </main>
    </div>
  );
}

/** תובנות הן סימנים, לא אבחנות: העוצמה והנתונים שמאחוריהן נשארים פנימיים. */
function InsightList({ id, title, sub, items }: { id: string; title: string; sub?: string; items: readonly Insight[] }) {
  if (items.length === 0) return null;
  return (
    <section className="block" aria-labelledby={id}>
      <h3 id={id} className="section-title">{title}</h3>
      {sub && <p className="muted section-sub">{sub}</p>}
      <ul className="insights">
        {items.map((i) => (
          <li key={i.id} data-kind={i.kind}>{i.text}</li>
        ))}
      </ul>
    </section>
  );
}
