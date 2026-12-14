// הלוגיקה של מסך האתגר: המצב, הטיוטות, מעקב ההדבקה, השמירה במכשיר וההרצה מול המנוע (כולל תקלה פנימית בו, החלטה 80).
// הזמנים נמדדים בשעון פעיל (החלטה 76), וההתקדמות נשמרת במכשיר בלבד (החלטה 78).
// Challenge.tsx רק מציג את מה שה-hook מחזיר.
import { useEffect, useRef, useState } from 'react';
import { analyze as engineAnalyze, type Verdict } from '../engine/analyze';
import { describeVerdict, feedbackText } from '../challenge/feedback';
import {
  createIntegrity, declare, freshDraft, isSuspicious, recordEdits, type EditChange, type IntegrityState,
} from '../challenge/integrity';
import type { HintId } from '../challenge/hints';
import {
  SLOT_COUNT, checkNudge, createChallenge, dismissNudge, finishChallenge, isRepeatedEngineError, previousForEngine,
  recordAttempt, recordEngineError, recordExplanation, recordReturn, revealHint, selfWrittenCode,
  withdrawnVerdict, type AttemptInput,
  type ChallengeResult, type ChallengeState, type Declaration,
} from '../challenge/state';
import { saveProgress, type SavedProgress } from '../challenge/progress';
import { UI_TEXTS } from '../challenge/texts';
import type { ActiveClock } from '../challenge/activeClock';
import { useActiveClock, useEnv } from './env';
import type { WordsSubmission } from './ExplainInWords';
import type { AiChoice } from './Slot';

/** כל כמה זמן בודקים אם עברו 4 דקות פעילות בלי פתרון (החלטה 51). */
export const NUDGE_CHECK_MS = 5000;
/** שמירת הטיוטה אחרי הקלדה: כשנייה אחרי השינוי האחרון (החלטה 78). */
export const SAVE_DRAFT_MS = 1000;

const emptyDrafts = (): string[] => Array.from({ length: SLOT_COUNT }, () => '');

/** ניסיון חשוד שמחכה לתשובה "איך הקוד נוצר?" (החלטה 50). הזמן והרמזים — מרגע הלחיצה. */
export interface PendingChoice {
  readonly slot: number;
  readonly code: string;
  readonly paste: boolean;
  readonly inhumanSpeed: boolean;
  readonly clickedAt: number;
  readonly hintsBefore: readonly HintId[];
}

/** הכרזה לקורא המסך. המזהה עולה בכל הכרזה, כך שגם הודעה זהה מוקראת שוב (specs/stage-2/review.md, ממצא 11). */
export interface Announcement {
  readonly id: number;
  readonly text: string;
}

/** הודעה גלויה על תקלה פנימית במנוע (החלטה 80). */
export interface EngineNotice {
  readonly slot: number;
  readonly text: string;
}

export interface ChallengeControllerOptions {
  readonly nickname: string;
  /** אתגר שמור להמשיך ממנו (החלטה 78). */
  readonly resume: SavedProgress | null;
  readonly onFinish: (result: ChallengeResult) => void;
}

export interface ChallengeController {
  readonly state: ChallengeState;
  readonly drafts: readonly string[];
  readonly busy: boolean;
  readonly pendingChoice: PendingChoice | null;
  readonly announcement: Announcement;
  /** ההודעה הגלויה על תקלה פנימית במנוע, במשבצת שבה קרתה (החלטה 80). לא Verdict ולא נשמרת. */
  readonly engineNotice: EngineNotice | null;
  readonly focus: { readonly slot: number; readonly token: number };
  readonly clock: ActiveClock;
  readonly handleEdit: (slot: number) => (next: string, changes: readonly EditChange[]) => void;
  readonly handleCheck: (slot: number) => void;
  readonly handleChoice: (choice: AiChoice) => void;
  readonly handleWords: (slot: number, submission: WordsSubmission) => void;
  readonly handleHint: (slot: number) => void;
  readonly handleDismissNudge: (slot: number) => void;
  readonly handleSaveExplanation: (slot: number, text: string, message: string) => void;
  readonly handleFinish: () => Promise<void>;
}

export function useChallengeController({ nickname, resume, onFinish }: ChallengeControllerOptions): ChallengeController {
  const { analyze = engineAnalyze, executor, now, storage } = useEnv();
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
  const [engineNotice, setEngineNotice] = useState<EngineNotice | null>(null);
  const [focus, setFocus] = useState({ slot: 0, token: 0 });

  // המצב העדכני, לקריאה אחרי await בלי closure ישן.
  const stateRef = useRef(state);
  const draftsRef = useRef(drafts);
  // מעקב ההדבקה לא נשמר. טיוטה ששוחזרה היא טקסט של המשתמש, ולכן העתקה ממנה אינה חשודה (החלטה 78).
  const integrity = useRef<IntegrityState[]>(
    Array.from({ length: SLOT_COUNT }, (_, i) => createIntegrity(resume?.drafts[i] ?? '')),
  );
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** בדיקה רצה — הגנה מלחיצה כפולה לפני ש-React מספיק לרנדר (specs/stage-2/review.md, ממצא 10). */
  const inFlight = useRef(false);
  /** הבדיקה שרצה עכשיו, כדי ש"סיימתי" יחכה לה (specs/stage-2/review.md, ממצא 6). */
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
  /** ההודעה על תקלה במנוע נעלמת בניסיון הבא במשבצת, בהחלפת פתרון ובהסבר במילים (החלטה 80). */
  const clearEngineNotice = (slot: number) => setEngineNotice((n) => (n?.slot === slot ? null : n));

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
      integrity.current[slot], changes, () => selfWrittenCode(stateRef.current), before, next, now(),
    );
    // הקוד השתנה — השאלה הייתה על הקוד הקודם.
    setPendingChoice((p) => (p?.slot === slot ? null : p));
    setDraft(slot, next);
    persistSoon();
  };

  /** מריץ את המנוע ורושם את הניסיון. הזמן והרמזים נלקחו כבר ברגע הלחיצה (specs/stage-2/review.md, ממצאים 4, 5). */
  const runAttempt = (
    input: Omit<AttemptInput, 'verdict'>,
    clickedAt: number,
    adjust: (verdict: Verdict) => Verdict = (v) => v,
  ): Promise<void> => {
    inFlight.current = true;
    setBusy(true);
    const job = (async () => {
      try {
        let raw: Verdict;
        try {
          raw = await analyze(input.code, previousForEngine(stateRef.current), executor);
        } catch (error) {
          // החלטה 80: תקלה פנימית במנוע. שגיאות בקוד של המשתמש מגיעות כ-Verdict ולא כחריגה.
          const repeated = isRepeatedEngineError(stateRef.current, input.slot, input.code);
          const message = error instanceof Error ? error.message : String(error);
          commit(recordEngineError(stateRef.current, { slot: input.slot, code: input.code, message }));
          persist();
          // הפוקוס לא זז: "אסביר במילים" כבר נמצא במשבצת.
          const text = repeated ? UI_TEXTS.engineErrorAgain : UI_TEXTS.engineError;
          setEngineNotice({ slot: input.slot, text });
          announce(text);
          return;
        }
        const verdict = adjust(raw);
        const before = stateRef.current;
        const previousFamilies = before.accepted.map((a) => a.family);
        const next = checkNudge(recordAttempt(before, { ...input, verdict }, clickedAt), clickedAt);
        clearEngineNotice(input.slot);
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
      clearEngineNotice(slot);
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

  const handleDismissNudge = (slot: number) => {
    commit(dismissNudge(stateRef.current, slot));
    persist();
    focusEditor(slot);
  };

  const handleSaveExplanation = (slot: number, text: string, message: string) => {
    commit(recordExplanation(stateRef.current, slot, text, clock.active()));
    clearEngineNotice(slot);
    persist();
    announce(message);
  };

  return {
    state, drafts, busy, pendingChoice, announcement, engineNotice, focus, clock,
    handleEdit, handleCheck, handleChoice, handleWords, handleHint, handleDismissNudge, handleSaveExplanation,
    handleFinish,
  };
}
