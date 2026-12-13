// מצב האתגר והיסטוריית הניסיונות (החלטות 1, 34).
// פונקציות טהורות: כל פעולה מקבלת מצב וזמן, ומחזירה מצב חדש. React רק מחזיק את המצב.
import type { Accepted, Verdict } from '../engine/analyze';
import { getFamily, type FamilyId, type GroupId, type LevelId } from '../engine/families';
import type { Fingerprint } from '../engine/fingerprint';
import { nextHint, type HintId } from './hints';
import { UI_TEXTS } from './texts';
import { MAX_WORD_SLOTS } from './words';

export const SLOT_COUNT = 4;

/** פסילה בגלל הדבקה או קצב לא אנושי (החלטה 4). לא מגיע מהמנוע — הקוד לא נבדק בכלל. */
export interface AiVerdict {
  readonly kind: 'ai';
  readonly message: string;
}

export type AttemptVerdict = Verdict | AiVerdict;

export interface Attempt {
  /** 0–3. */
  readonly slot: number;
  readonly code: string;
  readonly verdict: AttemptVerdict;
  /** אלפיות שנייה מפתיחת המשבצת ועד הלחיצה על "בדיקה". */
  readonly msFromSlotStart: number;
  /** אלפיות שנייה מתחילת האתגר. */
  readonly msFromStart: number;
  /** הרמזים שנחשפו במשבצת הזו לפני הניסיון. */
  readonly hintsBefore: readonly HintId[];
  readonly paste: boolean;
  readonly inhumanSpeed: boolean;
  /** הניסיון נבנה מהסבר במילים שהמשתמש אישר (החלטות 48, 49). `code` הוא הקוד שנבנה מהתבנית. */
  readonly viaWords: boolean;
  /** ההסבר המקורי, אם viaWords. */
  readonly words: string | null;
  /** מה יצא מהניסיון במילים. wrong-params: הכיוון זוהה, המספרים לא עבדו. */
  readonly wordsOutcome: WordsOutcome | null;
  /** הפרמטרים שחולצו מהטקסט, ואלה שהמשתמש מילא בשלד. */
  readonly wordsParams: WordsParams | null;
}

export type WordsOutcome = 'accepted' | 'similar' | 'wrong-params' | 'rejected';

export interface WordsParams {
  readonly extracted: Readonly<Record<string, number>>;
  readonly filled: Readonly<Record<string, number>>;
}

function wordsOutcomeOf(verdict: AttemptVerdict): WordsOutcome {
  if (verdict.kind === 'accepted') return 'accepted';
  if (verdict.kind === 'similar') return 'similar';
  if (verdict.kind === 'broken') return 'wrong-params';
  return 'rejected';
}

export interface AcceptedSolution {
  readonly slot: number;
  readonly code: string;
  readonly family: FamilyId;
  readonly group: GroupId;
  readonly level: LevelId;
  readonly fingerprint: Fingerprint;
  readonly isNewGroup: boolean;
  readonly stringNote: boolean;
  readonly equivalentTo: number | null;
  readonly msFromSlotStart: number;
  readonly hintsBefore: readonly HintId[];
  /** כמה ניסיונות היו במשבצת עד שהתקבל (כולל המתקבל). */
  readonly attempts: number;
  /** פתרון במילים (החלטה 48): נספר ברוחב, לא ברמה ולא בעצמאות. */
  readonly viaWords: boolean;
  readonly words: string | null;
  readonly wordsParams: WordsParams | null;
}

/** הסבר במילים שלא הפך לפתרון: אין התאמה, או שהמשתמש דחה את ההצעה (החלטות 47, 48). */
export interface Explanation {
  readonly slot: number;
  readonly text: string;
  readonly msFromSlotStart: number;
  readonly msFromStart: number;
  readonly hintsBefore: readonly HintId[];
}

export type SlotStatus = 'locked' | 'active' | 'done';

export interface SlotState {
  readonly status: SlotStatus;
  readonly openedAt: number | null;
  readonly hints: readonly HintId[];
  readonly lastVerdict: AttemptVerdict | null;
}

export interface ChallengeState {
  readonly nickname: string;
  readonly startedAt: number;
  readonly slots: readonly SlotState[];
  readonly accepted: readonly AcceptedSolution[];
  readonly history: readonly Attempt[];
  readonly explanations: readonly Explanation[];
}

/** מה שעובר לשלב 3 (הפרופיל). */
export interface ChallengeResult {
  readonly nickname: string;
  readonly startedAt: number;
  readonly finishedAt: number;
  readonly durationMs: number;
  /** true אם המשתמש לחץ "סיימתי" לפני 4 פתרונות. */
  readonly finishedEarly: boolean;
  readonly solutions: readonly AcceptedSolution[];
  readonly history: readonly Attempt[];
  /** כל הרמזים שנחשפו בכל משבצת, גם אם לא היה אחריהם ניסיון. */
  readonly hintsBySlot: readonly (readonly HintId[])[];
  /** הסברים במילים, לפי הסדר שבו נכתבו (החלטה 47). */
  readonly explanations: readonly Explanation[];
}

export function createChallenge(nickname: string, now: number): ChallengeState {
  return {
    nickname,
    startedAt: now,
    slots: Array.from({ length: SLOT_COUNT }, (_, i) => ({
      status: i === 0 ? 'active' : 'locked',
      openedAt: i === 0 ? now : null,
      hints: [],
      lastVerdict: null,
    })),
    accepted: [],
    history: [],
    explanations: [],
  };
}

/** המשבצת הפעילה, או null אם כל הארבע התקבלו. */
export function activeSlot(state: ChallengeState): number | null {
  const index = state.slots.findIndex((s) => s.status === 'active');
  return index === -1 ? null : index;
}

/** הפתרונות שהתקבלו, בצורה שהמנוע מצפה לה ב-analyze. */
export function previousForEngine(state: ChallengeState): Accepted[] {
  return state.accepted.map(({ code, family, level, fingerprint }) => ({ code, family, level, fingerprint }));
}

/** קבוצות שהמשתמש כבר ניסה: של פתרונות שהתקבלו ושל ניסיונות "דומה מדי". */
export function triedGroups(state: ChallengeState): Set<GroupId> {
  const groups = new Set<GroupId>(state.accepted.map((a) => a.group));
  for (const attempt of state.history) {
    if (attempt.verdict.kind === 'similar') groups.add(getFamily(attempt.verdict.family).group);
  }
  return groups;
}

function replaceSlot(slots: readonly SlotState[], index: number, slot: SlotState): SlotState[] {
  return slots.map((s, i) => (i === index ? slot : s));
}

export interface AttemptInput {
  readonly slot: number;
  readonly code: string;
  readonly verdict: AttemptVerdict;
  readonly paste: boolean;
  readonly inhumanSpeed: boolean;
  /** ניסיון שנבנה מהסבר במילים (החלטה 48). */
  readonly viaWords?: boolean;
  readonly words?: string;
  readonly wordsParams?: WordsParams;
}

/** כמה משבצות כבר מולאו במילים (החלטה 48: עד MAX_WORD_SLOTS). */
export function wordSlotsUsed(state: ChallengeState): number {
  return state.accepted.filter((a) => a.viaWords).length;
}

/** רושם ניסיון בהיסטוריה. פתרון שהתקבל סוגר את המשבצת ופותח את הבאה (החלטה 1). */
export function recordAttempt(state: ChallengeState, input: AttemptInput, now: number): ChallengeState {
  const slot = state.slots[input.slot];
  if (!slot || slot.status !== 'active') return state;
  const viaWords = input.viaWords === true;
  if (viaWords && wordSlotsUsed(state) >= MAX_WORD_SLOTS) return state;

  const msFromSlotStart = now - (slot.openedAt ?? now);
  const attempt: Attempt = {
    slot: input.slot,
    code: input.code,
    verdict: input.verdict,
    msFromSlotStart,
    msFromStart: now - state.startedAt,
    hintsBefore: slot.hints,
    paste: input.paste,
    inhumanSpeed: input.inhumanSpeed,
    viaWords,
    words: viaWords ? (input.words ?? null) : null,
    wordsOutcome: viaWords ? wordsOutcomeOf(input.verdict) : null,
    wordsParams: viaWords ? (input.wordsParams ?? { extracted: {}, filled: {} }) : null,
  };
  const history = [...state.history, attempt];
  const { verdict } = input;

  if (verdict.kind !== 'accepted') {
    return { ...state, history, slots: replaceSlot(state.slots, input.slot, { ...slot, lastVerdict: verdict }) };
  }

  const solution: AcceptedSolution = {
    slot: input.slot,
    code: input.code,
    family: verdict.family,
    group: getFamily(verdict.family).group,
    level: verdict.level,
    fingerprint: verdict.fingerprint,
    isNewGroup: verdict.isNewGroup,
    stringNote: verdict.stringNote,
    equivalentTo: verdict.equivalentTo,
    msFromSlotStart,
    hintsBefore: slot.hints,
    attempts: history.filter((a) => a.slot === input.slot).length,
    viaWords,
    words: attempt.words,
    wordsParams: attempt.wordsParams,
  };
  let slots = replaceSlot(state.slots, input.slot, { ...slot, status: 'done', lastVerdict: verdict });
  const next = input.slot + 1;
  if (next < SLOT_COUNT) {
    slots = replaceSlot(slots, next, { ...slots[next], status: 'active', openedAt: now });
  }
  return { ...state, history, slots, accepted: [...state.accepted, solution] };
}

/** חושף את הרמז הבא במשבצת הפעילה. אחרי שלושה — אין שינוי. */
export function revealHint(state: ChallengeState, slotIndex: number): ChallengeState {
  const slot = state.slots[slotIndex];
  if (!slot || slot.status !== 'active') return state;
  const hint = nextHint(slot.hints, triedGroups(state));
  if (!hint) return state;
  return { ...state, slots: replaceSlot(state.slots, slotIndex, { ...slot, hints: [...slot.hints, hint] }) };
}

/** שומר הסבר במילים במשבצת הפעילה. טקסט ריק או משבצת לא פעילה — אין שינוי. */
export function recordExplanation(state: ChallengeState, slotIndex: number, text: string, now: number): ChallengeState {
  const slot = state.slots[slotIndex];
  const trimmed = text.trim();
  if (!slot || slot.status !== 'active' || trimmed === '') return state;
  const explanation: Explanation = {
    slot: slotIndex,
    text: trimmed,
    msFromSlotStart: now - (slot.openedAt ?? now),
    msFromStart: now - state.startedAt,
    hintsBefore: slot.hints,
  };
  return { ...state, explanations: [...state.explanations, explanation] };
}

export function aiVerdict(): AiVerdict {
  return { kind: 'ai', message: UI_TEXTS.ai };
}

export function finishChallenge(state: ChallengeState, now: number): ChallengeResult {
  return {
    nickname: state.nickname,
    startedAt: state.startedAt,
    finishedAt: now,
    durationMs: now - state.startedAt,
    finishedEarly: state.accepted.length < SLOT_COUNT,
    solutions: state.accepted,
    history: state.history,
    hintsBySlot: state.slots.map((s) => s.hints),
    explanations: state.explanations,
  };
}
