// מסך האתגר: ארבע משבצות, בדיקה מול המנוע, רמזים, שאלת ההדבקה, ההצעה למי שנתקע ו"סיימתי".
// הלוגיקה והמצב נמצאים ב-useChallengeController; כאן רק התצוגה.
import type { SavedProgress } from '../challenge/progress';
import { SLOT_COUNT, type ChallengeResult } from '../challenge/state';
import { UI_TEXTS } from '../challenge/texts';
import { QuietClock, RichText, Topbar } from './bits';
import { Slot } from './Slot';
import { useChallengeController } from './useChallengeController';

export { NUDGE_CHECK_MS, SAVE_DRAFT_MS } from './useChallengeController';

interface ChallengeProps {
  readonly nickname: string;
  /** אתגר שמור להמשיך ממנו (החלטה 78). */
  readonly resume?: SavedProgress | null;
  readonly onFinish: (result: ChallengeResult) => void;
}

export function Challenge({ nickname, resume = null, onFinish }: ChallengeProps) {
  const {
    state, drafts, busy, pendingChoice, announcement, engineNotice, focus, clock,
    handleEdit, handleCheck, handleChoice, handleWords, handleHint, handleDismissNudge, handleSaveExplanation,
    handleFinish,
  } = useChallengeController({ nickname, resume, onFinish });

  const solved = state.accepted.length;
  return (
    <div className="page">
      <Topbar>
        <span className="mono topbar-nick">{state.nickname}</span>
        <QuietClock elapsed={() => clock.active() - state.activeStart} />
      </Topbar>

      <main>
        <section className="block challenge" aria-labelledby="challenge-title">
          <div className="block-head">
            <span className="idx mono">02</span>
            <h2 id="challenge-title">{UI_TEXTS.appName}</h2>
            <p className="muted">
              <RichText parts={UI_TEXTS.challengeRules} />
            </p>
          </div>

          {/* אזור הכרזות אחד וקבוע (specs/stage-2/review.md, ממצא 8). המשוב הגלוי נמצא בכל משבצת. */}
          <div role="status" aria-live="polite" className="visually-hidden" data-seq={announcement.id}>
            {announcement.text && <p key={announcement.id}>{announcement.text}</p>}
          </div>

          <ol className="slots">
            {state.slots.map((slot, i) => (
              <Slot
                key={i}
                index={i}
                slot={slot}
                solution={state.accepted.find((a) => a.slot === i)}
                draft={drafts[i]}
                verdictCode={state.history.filter((a) => a.slot === i).at(-1)?.code ?? ''}
                busy={busy || pendingChoice?.slot === i}
                checking={busy}
                choosing={pendingChoice?.slot === i}
                focusToken={focus.slot === i ? focus.token : 0}
                engineNotice={engineNotice?.slot === i ? engineNotice.text : null}
                previousFamilies={state.accepted.filter((a) => a.slot < i).map((a) => a.family)}
                onEdit={handleEdit(i)}
                onCheck={() => handleCheck(i)}
                onChoice={handleChoice}
                onHint={() => handleHint(i)}
                onDismissNudge={() => handleDismissNudge(i)}
                onSaveExplanation={(text, message) => handleSaveExplanation(i, text, message)}
                onAcceptWords={(submission) => handleWords(i, submission)}
              />
            ))}
          </ol>

          <div className="finish-row">
            <p className="muted mono finish-count">
              {solved} / {SLOT_COUNT}
            </p>
            <button
              type="button"
              className={solved === SLOT_COUNT ? 'btn-primary' : 'btn-secondary'}
              onClick={() => void handleFinish()}
            >
              <span>{solved === SLOT_COUNT ? UI_TEXTS.finishAll : UI_TEXTS.finish}</span>
              <span className="btn-arrow" aria-hidden="true">
                ←
              </span>
            </button>
          </div>
        </section>
      </main>
    </div>
  );
}
