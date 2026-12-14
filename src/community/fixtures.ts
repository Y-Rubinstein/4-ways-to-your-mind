// תוצאת אתגר לדוגמה לבדיקות של src/community (לא נכנסת לבנייה של האתר — רק הבדיקות מייבאות אותה).
import type { AcceptedSolution, Attempt, AttemptVerdict, ChallengeResult } from '../challenge/state';
import type { FamilyId, GroupId, LevelId } from '../engine/families';

const FINGERPRINT = Array.from({ length: 21 }, (_, i) => 12 - i);

function solution(slot: number, code: string, family: FamilyId, group: GroupId, level: LevelId): AcceptedSolution {
  return {
    slot, code, family, group, level, fingerprint: FINGERPRINT, isNewGroup: true, stringNote: false,
    equivalentTo: null, msFromSlotStart: 20_000, msHidden: 0, hintsBefore: [], attempts: 1, viaWords: false, words: null,
    wordsParams: null, aiDeclared: false,
  };
}

function attempt(slot: number, code: string, verdict: AttemptVerdict, msFromStart: number): Attempt {
  return {
    slot, code, verdict, msFromSlotStart: 10_000, msFromStart, hintsBefore: [], afterReturn: false, paste: false,
    inhumanSpeed: false,
    aiDeclared: false, selfDeclared: false, nudgeShown: false, viaWords: false, words: null, wordsOutcome: null,
    wordsParams: null,
  };
}

function accepted(s: AcceptedSolution): AttemptVerdict {
  return {
    kind: 'accepted', family: s.family, level: s.level, secondaryFamily: null, isNewGroup: true, stringNote: false,
    equivalentTo: null, fingerprint: s.fingerprint, message: 'כיוון חדש!',
  };
}

/** שלושה פתרונות (סכום קבוע, מיפוי, פורץ דרך) וניסיון אחד שנפסל כתנאי מוסווה. */
export function makeResult(overrides: Partial<ChallengeResult> = {}): ChallengeResult {
  const solutions = [
    solution(0, '12 - x', 'constant-sum', 'math', 'direct'),
    solution(1, '({5: 7, 7: 5})[x]', 'mapping', 'struct', 'direct'),
    solution(2, '"-----7-5".indexOf(x)', 'breakthrough', 'break', 'creative'),
  ];
  const history = [
    attempt(0, 'x == 5 ? 7 : 5', { kind: 'disguised', message: 'תנאי מוסווה', what: '? :' }, 10_000),
    ...solutions.map((s, i) => attempt(s.slot, s.code, accepted(s), 30_000 * (i + 1))),
  ];
  // prizeChoices נוסף ל-ChallengeResult בשלב 3; ה-cast שומר על הבדיקות גם אם הצורה שלו תשתנה.
  return {
    prizeChoices: [],
    nickname: 'ינשוף־כתום־42',
    startedAt: 1_000,
    finishedAt: 126_000,
    durationMs: 125_000,
    backgroundMs: 0,
    returns: 0,
    msHiddenBySlot: [0, 0, 0, 0],
    finishedEarly: true,
    solutions,
    history,
    hintsBySlot: [[], [], [], []],
    explanations: [],
    nudges: [],
    ...overrides,
  } as ChallengeResult;
}
