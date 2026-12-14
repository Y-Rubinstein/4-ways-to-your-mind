// מסך האתגר: ארבע משבצות, בדיקה מול המנוע, רמזים, שאלת ההדבקה, ההצעה למי שנתקע ו"סיימתי".
// הזמנים נמדדים בשעון פעיל (החלטה 76), וההתקדמות נשמרת במכשיר בלבד (החלטה 78).
import { useEffect, useRef, useState } from 'react';
import { analyze, type Verdict } from '../engine/analyze';
import { describeVerdict, feedbackText } from '../challenge/feedback';
import {
  createIntegrity, declare, freshDraft, isSuspicious, recordEdits, type EditChange, type IntegrityState,
} from '../challenge/integrity';
import type { HintId } from '../challenge/hints';
import {
  SLOT_COUNT, checkNudge, createChallenge, dismissNudge, finishChallenge, ownCode, previousForEngine, recordAttempt,
  recordExplanation, recordReturn, revealHint, withdrawnVerdict, type AttemptInput, type ChallengeResult,
  type ChallengeState, type Declaration,
} from '../challenge/state';
import { saveProgress, type SavedProgress } from '../challenge/progress';
import { UI_TEXTS } from '../challenge/texts';
import { QuietClock, Topbar } from './bits';
import { useActiveClock, useEnv } from './env';
import { Slot, type AiChoice, type WordsSubmission } from './Slot';

interface ChallengeProps {
  readonly nickname: string;
  /** אתגר שמור להמשיך ממנו (החלטה 78). */
  readonly resume?: SavedProgress | null;
  readonly onFinish: (result: ChallengeResult) => void;
}

/** כל כמה זמן בודקים אם עברו 4 דקות פעילות בלי פתרון (החלטה 51). */
export const NUDGE_CHECK_MS = 5000;
/** שמירת הטיוטה אחרי הקלדה: כשנייה אחרי השינוי האחרון (החלטה 78). */
export const SAVE_DRAFT_MS = 1000;

const emptyDrafts = (): string[] => Array.from({ length: SLOT_COUNT }, () => '');

/** ניסיון חשוד שמחכה לתשובה "איך הקוד נוצר?" (החלטה 50). הזמן והרמזים — מרגע הלחיצה. */
interface PendingChoice {
  readonly slot: number;
  readonly code: string;
  readonly paste: boolean;
  readonly inhumanSpeed: boolean;
  readonly clickedAt: number;
  readonly hintsBefore: readonly HintId[];
}

/** הכרזה לקורא המסך. המזהה עולה בכל הכרזה, כך שגם הודעה זהה מוקראת שוב (סקירה, ממצא 11). */
interface Announcement {
  readonly id: number;
  readonly text: string;
}

export function Challenge({ nickname, resume = null, onFinish }: ChallengeProps) {
  const { executor, now, storage } = useEnv();
  const clock = useActiveClock(resume?.activeMs ?? 0, {
    onReturn: (hiddenMs) => {
      commit(recordReturn(stateRef.current, hiddenMs, clock.active()));
      persist();
    },
    onLeave: () => persist(),
  });
  const [state, setState] = useState<ChallengeState>(() =>
    resume
      // הזמן מהשמירה ועד עכשיו נספר כזמן ברקע (החלטה 78).
      ? recordReturn(resume.state, now() - resume.savedAt, clock.active())
      : createChallenge(nickname, clock.active(), now()));
  const [drafts, setDrafts] = useState<string[]>(() => (resume ? [...resume.drafts] : emptyDrafts()));
  const [busy, setBusy] = useState(false);
  const [pendingChoice, setPendingChoice] = useState<PendingChoice | null>(null);
  const [announcement, setAnnouncement] = useState<Announcement>({ id: 0, text: '' });
  const [focus, setFocus] = useState({ slot: 0, token: 0 });

  // המצב העדכני, לקריאה אחרי await בלי closure ישן.
  const stateRef = useRef(state);
  const draftsRef = useRef(drafts);
  // מעקב ההדבקה לא נשמר. טיוטה ששוחזרה היא טקסט של המשתמש, ולכן העתקה ממנה אינה חשודה (החלטה 78).
  const integrity = useRef<IntegrityState[]>(
    Array.from({ length: SLOT_COUNT }, (_, i) => createIntegrity(resume?.drafts[i] ?? '')),
  );
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** בדיקה רצה — הגנה מלחיצה כפולה לפני ש-React מספיק לרנדר (סקירה, ממצא 10). */
  const inFlight = useRef(false);
  /** הבדיקה שרצה עכשיו, כדי ש"סיימתי" יחכה לה (סקירה, ממצא 6). */
  const running = useRef<Promise<void> | null>(null);
  const finishing = useRef(false);

  const commit = (next: ChallengeState) => {
    stateRef.current = next;
    setState(next);
  };
  const setDraft = (slot: number, value: string) => {
    draftsRef.current = draftsRef.current.map((v, i) => (i === slot ? value : v));
    setDrafts(draftsRef.current);
  };
  const announce = (text: string) => setAnnouncement((a) => ({ id: a.id + 1, text }));
  const focusEditor = (slot: number) => setFocus((f) => ({ slot, token: f.token + 1 }));

  /** שומר את המצב והטיוטות במכשיר (החלטה 78). אחרי "סיימתי" — לא שומרים יותר. */
  function persist() {
    if (saveTimer.current !== null) {
      clearTimeout(saveTimer.current);
      saveTimer.current = null;
    }
    if (finishing.current) return;
    saveProgress(storage, {
      savedAt: now(), activeMs: clock.active(), state: stateRef.current, drafts: draftsRef.current,
    });
  }
  const persistSoon = () => {
    if (saveTimer.current !== null) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(persist, SAVE_DRAFT_MS);
  };

  // שמירה ראשונה מיד, כך שגם אתגר בלי הקלדה אפשר להמשיך.
  useEffect(() => {
    persist();
    return () => {
      if (saveTimer.current !== null) clearTimeout(saveTimer.current);
    };
  }, []);

  // החלטה 51: 4 דקות פעילות בלי פתרון במשבצת הפעילה. זמן ברקע לא נספר (החלטה 76).
  useEffect(() => {
    const id = setInterval(() => {
      const next = checkNudge(stateRef.current, clock.active());
      if (next !== stateRef.current) {
        commit(next);
        persist();
      }
    }, NUDGE_CHECK_MS);
    return () => clearInterval(id);
  }, [clock]);

  const handleEdit = (slot: number) => (next: string, changes: readonly EditChange[]) => {
    const before = draftsRef.current[slot];
    integrity.current[slot] = recordEdits(
      integrity.current[slot], changes, ownCode(stateRef.current), before, next, now(),
    );
    // הקוד השתנה — השאלה הייתה על הקוד הקודם.
    setPendingChoice((p) => (p?.slot === slot ? null : p));
    setDraft(slot, next);
    persistSoon();
  };

  /** מריץ את המנוע ורושם את הניסיון. הזמן והרמזים נלקחו כבר ברגע הלחיצה (סקירה, ממצאים 4, 5). */
  const runAttempt = (
    input: Omit<AttemptInput, 'verdict'>,
    clickedAt: number,
    adjust: (verdict: Verdict) => Verdict = (v) => v,
  ): Promise<void> => {
    inFlight.current = true;
    setBusy(true);
    const job = (async () => {
      try {
        const verdict = adjust(await analyze(input.code, previousForEngine(stateRef.current), executor));
        const before = stateRef.current;
        const previousFamilies = before.accepted.map((a) => a.family);
        const next = checkNudge(recordAttempt(before, { ...input, verdict }, clickedAt), clickedAt);
        commit(next);
        persist();
        announce(feedbackText(describeVerdict(verdict, previousFamilies, input.declared === 'ai')));
        if (verdict.kind === 'accepted' && input.slot + 1 < SLOT_COUNT) focusEditor(input.slot + 1);
      } finally {
        inFlight.current = false;
        running.current = null;
        setBusy(false);
      }
    })();
    running.current = job;
    return job;
  };

  const handleCheck = (slot: number) => {
    const code = draftsRef.current[slot];
    if (inFlight.current || code.trim() === '' || pendingChoice?.slot === slot) return;
    const clickedAt = clock.active();
    const hintsBefore = stateRef.current.slots[slot].hints;
    const track = integrity.current[slot];

    if (isSuspicious(track)) {
      // החלטה 50: לא פוסלים ולא מוחקים — שואלים איך הקוד נוצר.
      setPendingChoice({ slot, code, paste: track.paste, inhumanSpeed: track.inhumanSpeed, clickedAt, hintsBefore });
      return;
    }
    // טיוטה שכבר נשאלה עליה שאלה ממשיכה עם אותה תשובה, עד שהיא מתרוקנת.
    const declared = track.declared ?? undefined;
    void runAttempt({ slot, code, paste: false, inhumanSpeed: false, declared, hintsBefore }, clickedAt);
  };

  const handleChoice = (choice: AiChoice) => {
    const pending = pendingChoice;
    if (!pending || inFlight.current) return;
    setPendingChoice(null);
    const { slot, code, paste, inhumanSpeed, clickedAt, hintsBefore } = pending;
    const track = integrity.current[slot];

    if (choice === 'withdraw') {
      // הטיוטה מתנקה בלי להיכנס ל-undo, והניסיון נרשם בלי קנס.
      commit(recordAttempt(
        stateRef.current, { slot, code, verdict: withdrawnVerdict(), paste, inhumanSpeed, hintsBefore }, clickedAt,
      ));
      integrity.current[slot] = freshDraft({ ...track, foreign: [...track.foreign, code.trim()] });
      setDraft(slot, '');
      persist();
      announce(feedbackText(describeVerdict(withdrawnVerdict())));
      focusEditor(slot);
      return;
    }

    const declared: Declaration = choice;
    integrity.current[slot] = declare(track, declared);
    focusEditor(slot);
    void runAttempt({ slot, code, paste, inhumanSpeed, declared, hintsBefore }, clickedAt);
  };

  /**
   * החלטות 48, 49: המשתמש אישר קוד שנבנה מהתבנית — מריצים אותו כרגיל, כולל "דומה מדי".
   * הקוד לא עובר את זיהוי ההדבקה: הוא נבנה מהמספרים של המשתמש, לא הודבק.
   */
  const handleWords = (slot: number, { code, words, extracted, filled }: WordsSubmission) => {
    if (inFlight.current) return;
    const clickedAt = clock.active();
    const hintsBefore = stateRef.current.slots[slot].hints;
    void runAttempt(
      { slot, code, paste: false, inhumanSpeed: false, viaWords: true, words, wordsParams: { extracted, filled }, hintsBefore },
      clickedAt,
      (raw) => (raw.kind === 'broken' ? { ...raw, message: UI_TEXTS.wrongParams } : raw),
    );
  };

  const handleHint = (slot: number) => {
    // ממצא 4: רמז לא נחשף בזמן בדיקה או כשהשאלה פתוחה.
    if (inFlight.current || pendingChoice?.slot === slot) return;
    commit(revealHint(stateRef.current, slot, clock.active()));
    persist();
  };

  const handleFinish = async () => {
    if (finishing.current) return;
    finishing.current = true;
    const clickedAt = clock.active();
    // ממצא 6: אם בדיקה רצה — מחכים לה, כדי שהניסיון האחרון ייכנס לתוצאה.
    while (running.current) await running.current;
    onFinish(finishChallenge(stateRef.current, clickedAt, now()));
  };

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
            <h2 id="challenge-title">ארבע דרכים</h2>
            <p className="muted">
              פונקציה שמקבלת <span className="num">5</span> ומחזירה <span className="num">7</span>, ולהפך. בלי
              if, בלי switch ובלי השוואות. משבצת נפתחת אחרי שהקודמת התקבלה.
            </p>
          </div>

          {/* אזור הכרזות אחד וקבוע (סקירה, ממצא 8). המשוב הגלוי נמצא בכל משבצת. */}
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
                busy={busy || pendingChoice?.slot === i}
                checking={busy}
                choosing={pendingChoice?.slot === i}
                focusToken={focus.slot === i ? focus.token : 0}
                previousFamilies={state.accepted.filter((a) => a.slot < i).map((a) => a.family)}
                onEdit={handleEdit(i)}
                onCheck={() => handleCheck(i)}
                onChoice={handleChoice}
                onHint={() => handleHint(i)}
                onDismissNudge={() => {
                  commit(dismissNudge(stateRef.current, i));
                  persist();
                  focusEditor(i);
                }}
                onSaveExplanation={(text, message) => {
                  commit(recordExplanation(stateRef.current, i, text, clock.active()));
                  persist();
                  announce(message);
                }}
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
