// מסך זמני אחרי "סיימתי": "הפרופיל בדרך" וסיכום גולמי של ChallengeResult. שלב 3 יחליף אותו.
import { getFamily, getGroup, getLevel } from '../engine/families';
import type { ChallengeResult } from '../challenge/state';
import { Topbar, formatDuration } from './bits';

export function summarize(result: ChallengeResult) {
  const count = (kind: string) => result.history.filter((a) => a.verdict.kind === kind).length;
  return {
    attempts: result.history.length,
    similar: count('similar'),
    disguised: count('disguised'),
    ai: count('ai'),
    hints: result.hintsBySlot.reduce((sum, hints) => sum + hints.length, 0),
  };
}

export function ResultScreen({ result, onRestart }: { result: ChallengeResult; onRestart: () => void }) {
  const s = summarize(result);
  return (
    <div className="page">
      <Topbar>
        <span className="mono topbar-nick">{result.nickname}</span>
      </Topbar>
      <main>
        <section className="block" aria-labelledby="result-title">
          <div className="block-head">
            <span className="idx mono">03</span>
            <h2 id="result-title">הפרופיל בדרך</h2>
            <p className="muted">בינתיים, הסיכום הגולמי של המסלול שלכם.</p>
          </div>

          <dl className="raw-stats mono">
            <div><dt>זמן</dt><dd dir="ltr">{formatDuration(result.durationMs)}</dd></div>
            <div><dt>פתרונות</dt><dd>{result.solutions.length} / 4</dd></div>
            <div><dt>ניסיונות</dt><dd>{s.attempts}</dd></div>
            <div><dt>דומה מדי</dt><dd>{s.similar}</dd></div>
            <div><dt>רמזים</dt><dd>{s.hints}</dd></div>
            <div><dt>🦁 תנאי מוסווה</dt><dd>{s.disguised}</dd></div>
            <div><dt>🤖 סימני AI</dt><dd>{s.ai}</dd></div>
          </dl>

          {result.solutions.length > 0 && (
            <ol className="raw-solutions">
              {result.solutions.map((sol) => {
                const family = getFamily(sol.family);
                return (
                  <li key={sol.slot} data-group={family.group}>
                    <span className="tag" data-group={family.group}>
                      {getGroup(family.group).name} · {family.name}
                    </span>
                    <span className="mono raw-level">{getLevel(sol.level).name}</span>
                    <code className="mono" dir="ltr">{sol.code}</code>
                  </li>
                );
              })}
            </ol>
          )}

          <button type="button" className="btn-secondary" onClick={onRestart}>
            מתחילים מחדש
          </button>
        </section>
      </main>
    </div>
  );
}
