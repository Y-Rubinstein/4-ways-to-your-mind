// מסך האתגר: ארבע משבצות, בדיקה מול המנוע, רמזים, זיהוי הדבקה וקצב, ו"סיימתי".
import { useRef, useState } from 'react';
import { analyze } from '../engine/analyze';
import {
  createIntegrity, isSuspicious, recordEdit, type EditChange, type IntegrityState,
} from '../challenge/integrity';
import {
  SLOT_COUNT, aiVerdict, createChallenge, finishChallenge, previousForEngine, recordAttempt, recordExplanation,
  revealHint, wordSlotsUsed, type ChallengeResult, type ChallengeState,
} from '../challenge/state';
import { UI_TEXTS } from '../challenge/texts';
import { MAX_WORD_SLOTS } from '../challenge/words';
import { QuietClock, Topbar } from './bits';
import { useEnv } from './env';
import { Slot, type WordsSubmission } from './Slot';

interface ChallengeProps {
  readonly nickname: string;
  readonly onFinish: (result: ChallengeResult) => void;
}

const emptyDrafts = (): string[] => Array.from({ length: SLOT_COUNT }, () => '');

export function Challenge({ nickname, onFinish }: ChallengeProps) {
  const { executor, now } = useEnv();
  const [state, setState] = useState<ChallengeState>(() => createChallenge(nickname, now()));
  const [drafts, setDrafts] = useState<string[]>(emptyDrafts);
  const [busy, setBusy] = useState(false);
  const integrity = useRef<IntegrityState[]>(Array.from({ length: SLOT_COUNT }, () => createIntegrity()));

  const ownCode = () => state.history.map((a) => a.code).join('\n');

  const handleEdit = (slot: number) => (next: string, changes: readonly EditChange[]) => {
    const before = drafts[slot];
    const at = now();
    let track = integrity.current[slot];
    for (const change of changes) track = recordEdit(track, change, `${ownCode()}\n${before}`, at);
    // מחיקה של הכול מתחילה טיוטה נקייה
    integrity.current[slot] = next.trim() === '' ? createIntegrity(track.ownText) : track;
    setDrafts((d) => d.map((v, i) => (i === slot ? next : v)));
  };

  const handleCheck = async (slot: number) => {
    const code = drafts[slot];
    if (busy || code.trim() === '') return;
    const track = integrity.current[slot];

    if (isSuspicious(track)) {
      // החלטה 4: נפסל בלי הרצה, נרשם בהיסטוריה, והטיוטה מתנקה כדי שייכתב מחדש
      setState((s) =>
        recordAttempt(s, { slot, code, verdict: aiVerdict(), paste: track.paste, inhumanSpeed: track.inhumanSpeed }, now()),
      );
      integrity.current[slot] = createIntegrity(track.ownText);
      setDrafts((d) => d.map((v, i) => (i === slot ? '' : v)));
      return;
    }

    setBusy(true);
    try {
      const verdict = await analyze(code, previousForEngine(state), executor);
      setState((s) => recordAttempt(s, { slot, code, verdict, paste: false, inhumanSpeed: false }, now()));
    } finally {
      setBusy(false);
    }
  };

  /**
   * החלטות 48, 49: המשתמש אישר קוד שנבנה מהתבנית — מריצים אותו כרגיל, כולל "דומה מדי".
   * הקוד לא עובר את זיהוי ההדבקה: הוא נבנה מהמספרים של המשתמש, לא הודבק.
   */
  const handleWords = async (slot: number, { code, words, extracted, filled }: WordsSubmission) => {
    if (busy) return;
    setBusy(true);
    try {
      const raw = await analyze(code, previousForEngine(state), executor);
      const verdict = raw.kind === 'broken' ? { ...raw, message: UI_TEXTS.wrongParams } : raw;
      const input = {
        slot, code, verdict, paste: false, inhumanSpeed: false, viaWords: true, words, wordsParams: { extracted, filled },
      };
      setState((s) => recordAttempt(s, input, now()));
    } finally {
      setBusy(false);
    }
  };

  const solved = state.accepted.length;
  const wordsLeft = Math.max(0, MAX_WORD_SLOTS - wordSlotsUsed(state));
  return (
    <div className="page">
      <Topbar>
        <span className="mono topbar-nick">{state.nickname}</span>
        <QuietClock since={state.startedAt} now={now} />
      </Topbar>

      <main>
        <section className="block challenge" aria-labelledby="challenge-title">
          <div className="block-head">
            <span className="idx mono">02</span>
            <h2 id="challenge-title">ארבע דרכים</h2>
            <p className="muted">
              פונקציה שמקבלת <span className="num">5</span> ומחזירה <span className="num">7</span>, ולהפך. בלי
              if, בלי switch ובלי השוואות. משבצת נפתחת אחרי שהקודמת התקבלה.
            </p>
          </div>

          <ol className="slots">
            {state.slots.map((slot, i) => (
              <Slot
                key={i}
                index={i}
                slot={slot}
                solution={state.accepted.find((a) => a.slot === i)}
                draft={drafts[i]}
                busy={busy}
                previousFamilies={state.accepted.filter((a) => a.slot < i).map((a) => a.family)}
                wordsLeft={wordsLeft}
                onEdit={handleEdit(i)}
                onCheck={() => void handleCheck(i)}
                onHint={() => setState((s) => revealHint(s, i))}
                onSaveExplanation={(text) => setState((s) => recordExplanation(s, i, text, now()))}
                onAcceptWords={(submission) => void handleWords(i, submission)}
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
              onClick={() => onFinish(finishChallenge(state, now()))}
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
