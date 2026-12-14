// מצב האתגר והיסטוריית הניסיונות (החלטות 1, 34, 50, 51).
// פונקציות טהורות: כל פעולה מקבלת מצב וזמן, ומחזירה מצב חדש. React רק מחזיק את המצב.
// הזמן (`now`) הוא זמן פעיל: רק הזמן שבו הכרטיסייה גלויה (החלטה 76). זמן ברקע נרשם בנפרד.
import type { Accepted, Verdict } from '../engine/analyze';
import { getFamily, type FamilyId, type GroupId, type LevelId } from '../engine/families';
import type { Fingerprint } from '../engine/fingerprint';
import { nextHint, type HintId } from './hints';
import type { Declaration } from './integrity';
import { UI_TEXTS } from './texts';

export const SLOT_COUNT = 4;

/**
 * "אני רוצה להחליף פתרון" אחרי שאלת ההדבקה (החלטה 50). לא מגיע מהמנוע — הקוד לא נבדק,
 * הטיוטה מתנקה, ואין קנס.
 */
export interface WithdrawnVerdict {
  readonly kind: 'withdrawn';
  readonly message: string;
}

export type AttemptVerdict = Verdict | WithdrawnVerdict;

export type { Declaration };

export interface Attempt {
  /** 0–3. */
  readonly slot: number;
  readonly code: string;
  readonly verdict: AttemptVerdict;
  /** אלפיות שנייה פעילות מפתיחת המשבצת ועד הלחיצה על "בדיקה" (החלטה 76). */
  readonly msFromSlotStart: number;
  /** אלפיות שנייה פעילות מתחילת האתגר. */
  readonly msFromStart: number;
  /** הרמזים שנחשפו במשבצת הזו לפני הלחיצה על "בדיקה". */
  readonly hintsBefore: readonly HintId[];
  /**
   * "פריצה אחרי הפסקה" (החלטה 77): הניסיון נשלח תוך 60 שניות פעילות מחזרה לכרטיסייה
   * אחרי היעדרות של יותר מ-2 דקות.
   */
  readonly afterReturn: boolean;
  readonly paste: boolean;
  readonly inhumanSpeed: boolean;
  /** המשתמש ענה "כן, השתמשתי ב-AI" (החלטה 50). */
  readonly aiDeclared: boolean;
  /** המשתמש ענה "לא, כתבתי בעצמי" (החלטה 50). לא מוריד ניקוד. */
  readonly selfDeclared: boolean;
  /** ההצעה למי שנתקע כבר הוצגה במשבצת לפני הניסיון (החלטה 51). */
  readonly nudgeShown: boolean;
  /** הניסיון נבנה מהסבר במילים שהמשתמש אישר (החלטות 48, 49). `code` הוא הקוד שנבנה מהתבנית. */
  readonly viaWords: boolean;
  /** ההסבר המקורי, אם viaWords. */
  readonly words: string | null;
  /** מה יצא מהניסיון במילים. wrong-params: הכיוון זוהה, המספרים לא עבדו. */
  readonly wordsOutcome: WordsOutcome | null;
  /** הפרמטרים שחולצו מהטקסט, ואלה שהמשתמש מילא בשלד. */
  readonly wordsParams: WordsParams | null;
}

/** ניסיון שהמשתמש בחר להחליף אחרי שאלת ההדבקה (החלטה 50). לא נספר כניסיון ולא ככישלון. */
export function isWithdrawn(a: Attempt): boolean {
  return a.verdict.kind === 'withdrawn';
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
  /** כמה זמן (שעון קיר) הכרטיסייה הייתה ברקע בזמן שהמשבצת הייתה פתוחה (החלטה 76). */
  readonly msHidden: number;
  readonly hintsBefore: readonly HintId[];
  /** כמה ניסיונות היו במשבצת עד שהתקבל (כולל המתקבל, בלי ניסיונות שהוחלפו). */
  readonly attempts: number;
  /** פתרון במילים (החלטה 48): נספר ברוחב, לא ברמה ולא בעצמאות. */
  readonly viaWords: boolean;
  readonly words: string | null;
  readonly wordsParams: WordsParams | null;
  /** פתרון בעבודה משותפת עם AI (החלטה 50): נספר ברוחב, לא ברמה ולא בעצמאות. */
  readonly aiDeclared: boolean;
}

/** הסבר במילים שלא הפך לפתרון: אין התאמה, או שהמשתמש דחה את ההצעה (החלטות 47, 48). */
export interface Explanation {
  readonly slot: number;
  readonly text: string;
  readonly msFromSlotStart: number;
  readonly msFromStart: number;
  readonly hintsBefore: readonly HintId[];
}

/** רמז שנחשף, ומתי: אלפיות שנייה פעילות מפתיחת המשבצת (החלטה 79). null — הזמן לא ידוע. */
export interface HintReveal {
  readonly id: HintId;
  readonly msFromSlotStart: number | null;
}

/** היעדרות ארוכה מהכרטיסייה: יותר מ-2 דקות (החלטה 77). */
export const LONG_ABSENCE_MS = 120_000;
/** ניסיון "אחרי חזרה": תוך 60 שניות פעילות מחזרה אחרי היעדרות ארוכה (החלטה 77). */
export const AFTER_RETURN_MS = 60_000;

/** ההצעה למי שנתקע (החלטה 51): אחרי 3 ניסיונות כושלים במשבצת, או 4 דקות פעילות בלי פתרון. */
export const NUDGE_FAILURES = 3;
export const NUDGE_MS = 240_000;

export type NudgeReason = 'failures' | 'time';

export interface Nudge {
  readonly slot: number;
  readonly reason: NudgeReason;
  readonly msFromSlotStart: number;
  readonly msFromStart: number;
  /** המשתמש סגר את ההצעה. */
  readonly dismissed: boolean;
}

export type SlotStatus = 'locked' | 'active' | 'done';

export interface SlotState {
  readonly status: SlotStatus;
  /** הזמן הפעיל שבו המשבצת נפתחה. */
  readonly openedAt: number | null;
  readonly hints: readonly HintId[];
  /** אותם רמזים, עם זמן החשיפה (החלטה 79). */
  readonly hintReveals: readonly HintReveal[];
  /** זמן ברקע (שעון קיר) בזמן שהמשבצת הייתה פתוחה (החלטה 76). */
  readonly msHidden: number;
  readonly lastVerdict: AttemptVerdict | null;
  /** ההצעה למי שנתקע: לא הוצגה, מוצגת, או נסגרה. מוצגת פעם אחת לכל משבצת. */
  readonly nudge: 'none' | 'shown' | 'dismissed';
}

export interface ChallengeState {
  readonly nickname: string;
  /** שעון קיר: מתי האתגר התחיל. */
  readonly startedAt: number;
  /** הזמן הפעיל ברגע ההתחלה. כל הזמנים בהיסטוריה נמדדים ממנו (החלטה 76). */
  readonly activeStart: number;
  /** סך הזמן שהכרטיסייה הייתה ברקע, בשעון קיר (החלטה 76). */
  readonly backgroundMs: number;
  /** כמה פעמים המשתמש חזר לכרטיסייה, כולל המשך של אתגר שמור (החלטה 76). */
  readonly returns: number;
  /** הזמן הפעיל של החזרה האחרונה אחרי היעדרות ארוכה, או null (החלטה 77). */
  readonly lastLongReturnAt: number | null;
  readonly slots: readonly SlotState[];
  readonly accepted: readonly AcceptedSolution[];
  readonly history: readonly Attempt[];
  readonly explanations: readonly Explanation[];
  readonly nudges: readonly Nudge[];
  /** תקלות פנימיות במנוע (החלטה 80). אינן ניסיונות. */
  readonly engineErrors: readonly EngineError[];
}

/**
 * תקלה פנימית במנוע: `analyze` זרק חריגה (החלטה 80). לא שגיאה בקוד של המשתמש,
 * ולכן לא נרשמת בהיסטוריה ולא נספרת בפרופיל. הקוד נשמר כדי לאתר את הבאג.
 */
export interface EngineError {
  /** 0–3. */
  readonly slot: number;
  readonly code: string;
  readonly message: string;
}

/** מה שעובר לשלב 3 (הפרופיל). */
export interface ChallengeResult {
  readonly nickname: string;
  readonly startedAt: number;
  readonly finishedAt: number;
  /** זמן פעיל: רק הזמן שבו הכרטיסייה הייתה גלויה (החלטה 76). */
  readonly durationMs: number;
  /** זמן ברקע, בשעון קיר (החלטה 76). */
  readonly backgroundMs: number;
  /** כמה פעמים המשתמש חזר לכרטיסייה (החלטה 76). */
  readonly returns: number;
  /** זמן ברקע בכל משבצת, בזמן שהייתה פתוחה (החלטה 76). */
  readonly msHiddenBySlot: readonly number[];
  /** true אם המשתמש לחץ "סיימתי" לפני 4 פתרונות. */
  readonly finishedEarly: boolean;
  readonly solutions: readonly AcceptedSolution[];
  readonly history: readonly Attempt[];
  /** כל הרמזים שנחשפו בכל משבצת, גם אם לא היה אחריהם ניסיון, עם זמן החשיפה (החלטה 79). */
  readonly hintsBySlot: readonly (readonly HintReveal[])[];
  /** הסברים במילים, לפי הסדר שבו נכתבו (החלטה 47). */
  readonly explanations: readonly Explanation[];
  /** ההצעות למי שנתקע שהוצגו (החלטה 51). */
  readonly nudges: readonly Nudge[];
  /** תקלות פנימיות במנוע (החלטה 80). נשלחות עם התוצאה, ולא משפיעות על הפרופיל. */
  readonly engineErrors: readonly EngineError[];
  /**
   * כרטיסי הפרס שהמשתמש פתח במסך הפרופיל, לפי הסדר (החלטות 34, 69).
   * ריק כשהאתגר מסתיים, ומתמלא במסך הפרופיל.
   */
  readonly prizeChoices: readonly PrizeChoice[];
}

/** כרטיס פרס שנפתח: איזה (משפחה ורמה), באיזה סדר, וכמה זמן אחרי שהפרופיל נפתח (החלטה 69). */
export interface PrizeChoice {
  readonly familyId: FamilyId;
  readonly level: LevelId;
  /** 1, 2, 3... */
  readonly order: number;
  readonly msFromProfileOpen: number;
}

/** מחזיר תוצאה עם רשימת בחירות חדשה. */
export function withPrizeChoices(result: ChallengeResult, prizeChoices: readonly PrizeChoice[]): ChallengeResult {
  return { ...result, prizeChoices };
}

/**
 * @param now הזמן הפעיל ברגע ההתחלה.
 * @param wallNow שעון קיר. בלי — כמו `now`.
 */
export function createChallenge(nickname: string, now: number, wallNow: number = now): ChallengeState {
  return {
    nickname,
    startedAt: wallNow,
    activeStart: now,
    backgroundMs: 0,
    returns: 0,
    lastLongReturnAt: null,
    slots: Array.from({ length: SLOT_COUNT }, (_, i) => ({
      status: i === 0 ? 'active' : 'locked',
      openedAt: i === 0 ? now : null,
      hints: [],
      hintReveals: [],
      msHidden: 0,
      lastVerdict: null,
      nudge: 'none',
    })),
    accepted: [],
    history: [],
    explanations: [],
    nudges: [],
    engineErrors: [],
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
  /** התשובה לשאלת ההדבקה (החלטה 50). */
  readonly declared?: Declaration;
  /**
   * הרמזים שנחשפו ברגע הלחיצה על "בדיקה" (specs/stage-2/review.md, ממצא 4). בלי — הרמזים של המשבצת עכשיו.
   * הזמן של הניסיון הוא ה-now שמועבר ל-recordAttempt, ולכן גם הוא נלקח ברגע הלחיצה.
   */
  readonly hintsBefore?: readonly HintId[];
}

/** הניסיון נשלח תוך 60 שניות פעילות מחזרה אחרי היעדרות ארוכה (החלטה 77). */
export function isAfterReturn(state: ChallengeState, now: number): boolean {
  const at = state.lastLongReturnAt;
  return at !== null && now >= at && now - at <= AFTER_RETURN_MS;
}

/**
 * המשתמש חזר לכרטיסייה אחרי `hiddenMs` (שעון קיר) ברקע, או המשיך אתגר שמור (החלטות 76, 78).
 * הזמן נזקף למשבצת הפעילה ולסך הזמן ברקע. היעדרות של יותר מ-2 דקות פותחת חלון "אחרי חזרה".
 * @param now הזמן הפעיל ברגע החזרה.
 */
export function recordReturn(state: ChallengeState, hiddenMs: number, now: number): ChallengeState {
  const ms = Math.max(0, hiddenMs);
  const index = activeSlot(state);
  const slots = index === null
    ? state.slots
    : replaceSlot(state.slots, index, { ...state.slots[index], msHidden: state.slots[index].msHidden + ms });
  return {
    ...state,
    slots,
    backgroundMs: state.backgroundMs + ms,
    returns: state.returns + 1,
    lastLongReturnAt: ms > LONG_ABSENCE_MS ? now : state.lastLongReturnAt,
  };
}

/** רושם ניסיון בהיסטוריה. פתרון שהתקבל סוגר את המשבצת ופותח את הבאה (החלטה 1). */
export function recordAttempt(state: ChallengeState, input: AttemptInput, now: number): ChallengeState {
  const slot = state.slots[input.slot];
  if (!slot || slot.status !== 'active') return state;
  const viaWords = input.viaWords === true;

  const msFromSlotStart = now - (slot.openedAt ?? now);
  const hintsBefore = input.hintsBefore ?? slot.hints;
  const aiDeclared = input.declared === 'ai';
  const attempt: Attempt = {
    slot: input.slot,
    code: input.code,
    verdict: input.verdict,
    msFromSlotStart,
    msFromStart: now - state.activeStart,
    hintsBefore,
    afterReturn: isAfterReturn(state, now),
    paste: input.paste,
    inhumanSpeed: input.inhumanSpeed,
    aiDeclared,
    selfDeclared: input.declared === 'self',
    nudgeShown: slot.nudge !== 'none',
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
    msHidden: slot.msHidden,
    hintsBefore,
    attempts: history.filter((a) => a.slot === input.slot && !isWithdrawn(a)).length,
    viaWords,
    words: attempt.words,
    wordsParams: attempt.wordsParams,
    aiDeclared,
  };
  let slots = replaceSlot(state.slots, input.slot, { ...slot, status: 'done', lastVerdict: verdict });
  const next = input.slot + 1;
  if (next < SLOT_COUNT) {
    slots = replaceSlot(slots, next, { ...slots[next], status: 'active', openedAt: now });
  }
  return { ...state, history, slots, accepted: [...state.accepted, solution] };
}

/**
 * חושף את הרמז הבא במשבצת הפעילה. אחרי שלושה — אין שינוי.
 * @param now הזמן הפעיל ברגע החשיפה (החלטה 79). בלי — הזמן נשמר כ-null.
 */
export function revealHint(state: ChallengeState, slotIndex: number, now?: number): ChallengeState {
  const slot = state.slots[slotIndex];
  if (!slot || slot.status !== 'active') return state;
  const hint = nextHint(slot.hints, triedGroups(state));
  if (!hint) return state;
  const msFromSlotStart = now === undefined ? null : Math.max(0, now - (slot.openedAt ?? now));
  return {
    ...state,
    slots: replaceSlot(state.slots, slotIndex, {
      ...slot,
      hints: [...slot.hints, hint],
      hintReveals: [...slot.hintReveals, { id: hint, msFromSlotStart }],
    }),
  };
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
    msFromStart: now - state.activeStart,
    hintsBefore: slot.hints,
  };
  return { ...state, explanations: [...state.explanations, explanation] };
}

export function withdrawnVerdict(): WithdrawnVerdict {
  return { kind: 'withdrawn', message: UI_TEXTS.withdrawn };
}

/** קוד שהמשתמש הגיש כשלו: בלי ניסיונות שהוחלפו ובלי קוד שהוצהר כ-AI (specs/stage-2/review.md, ממצא 1). */
export function selfWrittenCode(state: ChallengeState): string {
  return state.history
    .filter((a) => !isWithdrawn(a) && !a.aiDeclared)
    .map((a) => a.code)
    .join('\n');
}

/** למה להציג עכשיו את ההצעה למי שנתקע, או null (החלטה 51). הזמן פעיל (החלטה 76). */
export function nudgeReason(state: ChallengeState, slotIndex: number, now: number): NudgeReason | null {
  const slot = state.slots[slotIndex];
  if (!slot || slot.status !== 'active' || slot.nudge !== 'none') return null;
  // המשבצת פעילה, ולכן כל ניסיון בה נכשל. ניסיון שהוחלף אינו כישלון.
  const failures = state.history.filter((a) => a.slot === slotIndex && !isWithdrawn(a)).length;
  if (failures >= NUDGE_FAILURES) return 'failures';
  if (slot.openedAt !== null && now - slot.openedAt >= NUDGE_MS) return 'time';
  return null;
}

/** מציג את ההצעה במשבצת הפעילה אם הגיע הזמן. אחרת מחזיר את אותו מצב. */
export function checkNudge(state: ChallengeState, now: number): ChallengeState {
  const index = activeSlot(state);
  if (index === null) return state;
  const reason = nudgeReason(state, index, now);
  if (!reason) return state;
  const slot = state.slots[index];
  const nudge: Nudge = {
    slot: index,
    reason,
    msFromSlotStart: now - (slot.openedAt ?? now),
    msFromStart: now - state.activeStart,
    dismissed: false,
  };
  return {
    ...state,
    slots: replaceSlot(state.slots, index, { ...slot, nudge: 'shown' }),
    nudges: [...state.nudges, nudge],
  };
}

/** המשתמש סגר את ההצעה. היא לא תחזור באותה משבצת. */
export function dismissNudge(state: ChallengeState, slotIndex: number): ChallengeState {
  const slot = state.slots[slotIndex];
  if (!slot || slot.nudge !== 'shown') return state;
  return {
    ...state,
    slots: replaceSlot(state.slots, slotIndex, { ...slot, nudge: 'dismissed' }),
    nudges: state.nudges.map((n) => (n.slot === slotIndex ? { ...n, dismissed: true } : n)),
  };
}

/** רושם תקלה פנימית במנוע (החלטה 80). לא נוגע בהיסטוריה ובמשבצת. משבצת שאינה פעילה — מתעלם. */
export function recordEngineError(state: ChallengeState, error: EngineError): ChallengeState {
  if (state.slots[error.slot]?.status !== 'active') return state;
  return { ...state, engineErrors: [...state.engineErrors, error] };
}

/** אותו קוד (אחרי trim) כבר הפיל את המנוע באותה משבצת (החלטה 80). */
export function isRepeatedEngineError(state: ChallengeState, slot: number, code: string): boolean {
  const trimmed = code.trim();
  return state.engineErrors.some((e) => e.slot === slot && e.code.trim() === trimmed);
}

/**
 * @param now הזמן הפעיל ברגע הלחיצה על "סיימתי".
 * @param wallNow שעון קיר. בלי — ההתחלה ועוד הזמן הפעיל והזמן ברקע.
 */
export function finishChallenge(state: ChallengeState, now: number, wallNow?: number): ChallengeResult {
  const durationMs = now - state.activeStart;
  return {
    nickname: state.nickname,
    startedAt: state.startedAt,
    finishedAt: wallNow ?? state.startedAt + durationMs + state.backgroundMs,
    durationMs,
    backgroundMs: state.backgroundMs,
    returns: state.returns,
    msHiddenBySlot: state.slots.map((s) => s.msHidden),
    finishedEarly: state.accepted.length < SLOT_COUNT,
    solutions: state.accepted,
    history: state.history,
    hintsBySlot: state.slots.map((s) => s.hintReveals),
    explanations: state.explanations,
    nudges: state.nudges,
    engineErrors: state.engineErrors,
    prizeChoices: [],
  };
}
