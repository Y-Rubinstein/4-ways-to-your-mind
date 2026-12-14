// משבצת אחת: נעולה, פעילה (עם עורך, בדיקה, רמזים, שאלת ההדבקה ו"להסביר במילים") או שהתקבלה.
// "אסביר במילים" נמצא ב-ExplainInWords.tsx.
import { Suspense, useEffect, useRef } from 'react';
import { getFamily, getGroup, type FamilyId } from '../engine/families';
import { describeVerdict } from '../challenge/feedback';
import { TEXTS } from '../engine/texts';
import { HINTS_PER_SLOT, hintText } from '../challenge/hints';
import type { AcceptedSolution, AttemptVerdict, SlotState } from '../challenge/state';
import { UI_TEXTS } from '../challenge/texts';
import { LevelMeter } from './bits';
import { ExplainInWords, type WordsSubmission } from './ExplainInWords';
import { useEnv } from './env';
import { ReportButton } from '../community/ReportButton';
import type { EditChange } from '../challenge/integrity';

/**
 * המשוב הגלוי של המשבצת. בלי role="status": ההכרזה לקורא המסך עוברת באזור אחד וקבוע
 * ב-Challenge, שלא נבנה מחדש עם התוכן (specs/stage-2/review.md, ממצא 8).
 */
export function Feedback({
  verdict,
  previousFamilies = [],
  aiDeclared = false,
  notice = null,
}: {
  verdict: AttemptVerdict | null;
  previousFamilies?: readonly FamilyId[];
  aiDeclared?: boolean;
  /** תקלה פנימית במנוע (החלטה 80): מוצגת במקום המשוב על הניסיון האחרון. */
  notice?: string | null;
}) {
  const view = verdict ? describeVerdict(verdict, previousFamilies, aiDeclared) : null;
  return (
    <div className="feedback-slot">
      {notice ? (
        <div className="feedback quiet">
          <p>{notice}</p>
        </div>
      ) : view && (
        <div className={`feedback ${view.tone}`}>
          <p>
            <b>{view.title}</b> {view.message}
          </p>
          {view.notes.map((note) => (
            <p key={note} className="feedback-note">
              {note}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

export type AiChoice = 'ai' | 'self' | 'withdraw';

/** "הקוד הגיע בבת אחת. איך הוא נוצר?": שלוש אפשרויות, בלי פסילה (החלטה 50). */
function AiQuestion({ index, onChoice }: { index: number; onChoice: (choice: AiChoice) => void }) {
  const first = useRef<HTMLButtonElement>(null);
  const titleId = `ai-question-${index}`;
  // השאלה נפתחת בעקבות לחיצה על "בדיקה" — הפוקוס עובר אליה, וקורא המסך מקריא את הכותרת.
  useEffect(() => first.current?.focus(), []);
  return (
    <div className="ai-question" role="group" aria-labelledby={titleId}>
      <p id={titleId}>
        <b>{UI_TEXTS.aiQuestion}</b> {UI_TEXTS.aiQuestionDetail}
      </p>
      <div className="ai-choices">
        <button ref={first} type="button" className="btn-hint" onClick={() => onChoice('ai')}>
          {UI_TEXTS.aiChoiceAi}
        </button>
        <button type="button" className="btn-hint" onClick={() => onChoice('self')}>
          {UI_TEXTS.aiChoiceSelf}
        </button>
        <button type="button" className="btn-hint" onClick={() => onChoice('withdraw')}>
          {UI_TEXTS.aiChoiceWithdraw}
        </button>
      </div>
    </div>
  );
}

/** ההצעה למי שנתקע: שורה שקטה, בלי חלון ובלי חסימה (החלטה 51). */
function Nudge({ onDismiss }: { onDismiss: () => void }) {
  return (
    <p className="nudge">
      <span>{UI_TEXTS.nudge}</span>
      <button type="button" className="nudge-close" aria-label={UI_TEXTS.nudgeClose} onClick={onDismiss}>
        <span aria-hidden="true">×</span>
      </button>
    </p>
  );
}

interface SlotProps {
  readonly index: number;
  readonly slot: SlotState;
  readonly solution: AcceptedSolution | undefined;
  readonly draft: string;
  /** הקוד של הניסיון האחרון במשבצת — זה שקיבל את המשוב. הדיווח שולח אותו, ולא טיוטה שלא נשלחה (החלטה 67). */
  readonly verdictCode: string;
  /** המשבצת לא מקבלת פעולות: בדיקה רצה, או שהשאלה על ההדבקה פתוחה. */
  readonly busy: boolean;
  /** בדיקה רצה עכשיו ("בודקים..."). */
  readonly checking: boolean;
  /** השאלה "איך הקוד נוצר?" פתוחה במשבצת הזו. */
  readonly choosing: boolean;
  readonly focusToken: number;
  /** הודעה גלויה על תקלה פנימית במנוע (החלטה 80). */
  readonly engineNotice: string | null;
  /** משפחות הפתרונות שלפני המשבצת — להערת "אותו רעיון, כלי אחר". */
  readonly previousFamilies: readonly FamilyId[];
  readonly onEdit: (next: string, changes: readonly EditChange[]) => void;
  readonly onCheck: () => void;
  readonly onChoice: (choice: AiChoice) => void;
  readonly onHint: () => void;
  readonly onDismissNudge: () => void;
  readonly onSaveExplanation: (text: string, message: string) => void;
  readonly onAcceptWords: (submission: WordsSubmission) => void;
}

export function Slot(props: SlotProps) {
  const { index, slot, solution, draft, busy, previousFamilies, onEdit, onCheck, onHint } = props;
  const { Editor } = useEnv();
  const way = UI_TEXTS.way(index + 1);
  const headingId = `slot-${index}-title`;

  if (slot.status === 'locked') {
    return (
      <li className="slot is-locked" aria-labelledby={headingId}>
        <div className="slot-head">
          <h3 id={headingId} className="slot-n">
            {way}
          </h3>
        </div>
        <p className="locked">{UI_TEXTS.lockedAfter(index)}</p>
      </li>
    );
  }

  if (slot.status === 'done' && solution) {
    const family = getFamily(solution.family);
    const group = getGroup(family.group);
    return (
      <li className="slot is-done" data-group={family.group} aria-labelledby={headingId}>
        <div className="slot-head">
          <h3 id={headingId} className="slot-n">
            {way}
          </h3>
          {/* חותמת דקורטיבית: ההכרזה לקורא המסך כבר עוברת באזור ה-status של Challenge. */}
          <span className="stamp slot-stamp" data-group={family.group} aria-hidden="true">
            {TEXTS.accepted}
          </span>
          <span className="tag" data-group={family.group}>
            {group.name} · {family.name}
          </span>
        </div>
        {solution.viaWords && solution.words && (
          <blockquote className="words-quote">{solution.words}</blockquote>
        )}
        <pre className="code mono" dir="ltr">
          <code>{solution.code}</code>
        </pre>
        <Feedback verdict={slot.lastVerdict} previousFamilies={previousFamilies} aiDeclared={solution.aiDeclared} />
        <ReportButton code={solution.code} verdict={slot.lastVerdict} />
        <div className="slot-foot">
          <span className="status ok">{UI_TEXTS.works}</span>
          {solution.aiDeclared ? (
            <span className="tag-quiet">{UI_TEXTS.aiDeclaredTag}</span>
          ) : solution.viaWords ? (
            <span className="tag-quiet">{UI_TEXTS.byWords}</span>
          ) : (
            <LevelMeter level={solution.level} />
          )}
        </div>
      </li>
    );
  }

  const last = slot.lastVerdict;
  const warn = last !== null && last.kind !== 'accepted' && last.kind !== 'withdrawn';
  const hintsLeft = HINTS_PER_SLOT - slot.hints.length;
  return (
    <li className={`slot is-active${warn ? ' is-warn' : ''}`} aria-labelledby={headingId}>
      <div className="slot-head">
        <h3 id={headingId} className="slot-n">
          {way}
        </h3>
        <span className="live" aria-hidden="true">
          <span className="live-dot" /> {UI_TEXTS.editorLive}
        </span>
      </div>
      {/* העורך האמיתי (CodeMirror) נטען בנפרד מהבאנדל הראשי. עד שהוא מגיע — מקום שמור בגודל העורך. */}
      <Suspense fallback={<div className="editor-loading" aria-hidden="true" />}>
        <Editor
          value={draft}
          onEdit={onEdit}
          onSubmit={onCheck}
          label={UI_TEXTS.editorLabel(index + 1)}
          focusToken={props.focusToken}
        />
      </Suspense>
      {/* aria-disabled ולא disabled בזמן בדיקה: הפוקוס לא הולך לאיבוד (specs/stage-2/review.md, ממצא 9). */}
      <div className="slot-actions">
        <button
          type="button"
          className="btn-check"
          onClick={onCheck}
          disabled={draft.trim() === ''}
          aria-disabled={busy || undefined}
        >
          {props.checking ? UI_TEXTS.checking : UI_TEXTS.check}
        </button>
        <button
          type="button"
          className="btn-hint"
          onClick={onHint}
          disabled={hintsLeft === 0}
          aria-disabled={busy || undefined}
        >
          {UI_TEXTS.hint} <span className="hint-left">({UI_TEXTS.hintsLeft(hintsLeft)})</span>
        </button>
      </div>
      {props.choosing && <AiQuestion index={index} onChoice={props.onChoice} />}
      {slot.nudge === 'shown' && <Nudge onDismiss={props.onDismissNudge} />}
      {slot.hints.length > 0 && (
        <ol className="hints" aria-label={UI_TEXTS.hintsLabel}>
          {slot.hints.map((id) => (
            <li key={id}>{hintText(id)}</li>
          ))}
        </ol>
      )}
      <Feedback verdict={last} notice={props.engineNotice} />
      <ReportButton code={props.verdictCode} verdict={last} />
      <ExplainInWords
        index={index}
        busy={busy}
        onSave={props.onSaveExplanation}
        onAccept={props.onAcceptWords}
      />
    </li>
  );
}
