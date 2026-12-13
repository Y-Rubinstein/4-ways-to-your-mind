// מסך הפרופיל (שלב 3): ארכיטיפ ותיאור, מדדים, תגים, הפתרונות והגלריה.
// מחליף את המסך הזמני של החלטה 39. גרפים עם Recharts — בשלב 4.
import { useMemo, useState, type ReactNode } from 'react';
import type { ChallengeResult } from '../challenge/state';
import { getFamily, getGroup, type GroupId } from '../engine/families';
import { galleryItems, type GalleryItem } from '../profile/gallery';
import { IDEAS } from '../profile/ideas';
import { buildProfile, type Profile } from '../profile/profile';
import {
  ARCHETYPES, BADGES, PACE_LABELS, PROFILE_TEXTS as T, TRANSITION_LABELS, describeProfile,
} from '../profile/texts';
import { LevelMeter, Topbar, formatDuration } from './bits';
import { CommunityPanel } from '../community/CommunityPanel';

const CORE: readonly GroupId[] = ['math', 'bool', 'struct'];

function Metric({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="metric" aria-label={title}>
      <h4 className="metric-title mono">{title}</h4>
      {children}
    </section>
  );
}

function Breadth({ profile }: { profile: Profile }) {
  const { count, groups } = profile.breadth;
  return (
    <Metric title={T.breadth}>
      <div className="breadth" role="img" aria-label={`${T.breadth}: ${T.breadthOf(count)}`}>
        {CORE.map((g) => (
          <span key={g} className={groups.includes(g) ? 'breadth-cell on' : 'breadth-cell'} data-group={g} aria-hidden="true">
            {getGroup(g).emoji}
          </span>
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
            <span className="mono level-path-n">{T.way(i + 1)}</span>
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
            <li key={id}>{IDEAS.find((i) => i.id === id)?.name}</li>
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
            {profile.solutions.filter((s) => !s.viaWords && !s.aiDeclared).map((s) => (
              <li key={s.slot} className={s.aided ? 'aided' : 'alone'}>
                <span className="mono">{s.slot + 1}</span> {s.aided ? T.aided : T.alone}
              </li>
            ))}
          </ul>
          <p className="metric-value">{T.independenceOf(alone, total)}</p>
        </>
      ) : (
        <p className="muted">—</p>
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
        <p className="muted">—</p>
      )}
    </Metric>
  );
}

function Persistence({ profile }: { profile: Profile }) {
  const p = profile.persistence;
  return (
    <Metric title={T.persistence}>
      <dl className="mini-stats mono">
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

function GalleryCard({ item }: { item: GalleryItem }) {
  const [open, setOpen] = useState(false);
  const id = `gallery-${item.family}`;
  return (
    <li className="gallery-card" data-group={item.group}>
      <span className="tag" data-group={item.group}>
        {getGroup(item.group).name} · {item.name}
      </span>
      <p>{item.idea}</p>
      <button
        type="button"
        className="gallery-example"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
      >
        <code className="mono" dir="ltr">{item.example}</code>
        <span className="gallery-why">{open ? 'הסתר' : 'למה זה עובד?'}</span>
      </button>
      <p id={id} className="gallery-explain" hidden={!open}>
        {item.explain}
      </p>
    </li>
  );
}

export function ProfileScreen({ result, onRestart }: { result: ChallengeResult; onRestart: () => void }) {
  const profile = useMemo(() => buildProfile(result), [result]);
  const archetype = ARCHETYPES[profile.archetype];
  const sentences = describeProfile(profile);
  const gallery = galleryItems(profile.unusedFamilies);
  const archetypeGroup = profile.solutions.find((s) => !s.aiDeclared && getGroup(s.group).isCore)?.group ?? profile.instinct?.group;

  return (
    <div className="page profile">
      <Topbar>
        <span className="mono topbar-nick">{result.nickname}</span>
        <span className="quiet-clock mono" dir="ltr">{formatDuration(result.durationMs)}</span>
      </Topbar>
      <main>
        <section className="block" aria-labelledby="profile-title">
          <div className="block-head">
            <span className="idx mono">03</span>
            <p className="eyebrow mono">{T.title}</p>
          </div>
          <div className="archetype" data-group={archetypeGroup}>
            <h2 id="profile-title" className="archetype-name">
              <span aria-hidden="true">{archetype.emoji}</span> {archetype.name}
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
            <Metric title={T.originality}>
              <p className="muted">{T.originalityLater}</p>
            </Metric>
          </div>

          {profile.badges.length > 0 && (
            <>
              <h3 className="section-title">{T.badgesTitle}</h3>
              <ul className="badges">
                {profile.badges.map((b) => (
                  <li key={b} className="badge" data-badge={b}>
                    <span className="badge-emoji" aria-hidden="true">{BADGES[b].emoji}</span>
                    <span className="badge-name">{BADGES[b].name}</span>
                    <span className="badge-detail">{BADGES[b].detail}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>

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
                    <span className="mono raw-level">{T.way(s.slot + 1)}</span>
                    <span className="tag" data-group={s.group}>
                      {getGroup(s.group).name} · {family.name}
                    </span>
                    {s.secondaryFamily && (
                      <span className="tag-quiet">{T.secondary(getFamily(s.secondaryFamily).name)}</span>
                    )}
                    {s.aiDeclared ? (
                      <span className="tag-quiet">{T.byAi}</span>
                    ) : s.viaWords ? (
                      <span className="tag-quiet">{T.byWords}</span>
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
            <p className="muted gallery-sub">{T.explanationsSub}</p>
            <ul className="explanations">
              {profile.explanations.map((e, i) => (
                <li key={i}>
                  <span className="mono raw-level">{T.way(e.slot + 1)}</span>
                  <blockquote className="words-quote">{e.text}</blockquote>
                </li>
              ))}
            </ul>
          </section>
        )}

        <CommunityPanel result={result} />

        <section className="block" aria-labelledby="gallery-title">
          <h3 id="gallery-title" className="section-title">{T.galleryTitle}</h3>
          <p className="muted gallery-sub">{gallery.length > 0 ? T.gallerySub : T.galleryEmpty}</p>
          {gallery.length > 0 && (
            <ul className="gallery">
              {gallery.map((item) => (
                <GalleryCard key={item.family} item={item} />
              ))}
            </ul>
          )}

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
