// משבצת אחת: נעולה, פעילה (עם עורך, בדיקה, רמזים, שאלת ההדבקה ו"להסביר במילים") או שהתקבלה.
import { useEffect, useRef, useState } from 'react';
import { getFamily, getGroup, type FamilyId } from '../engine/families';
import { describeVerdict } from '../challenge/feedback';
import { HINTS_PER_SLOT, hintText } from '../challenge/hints';
import type { AcceptedSolution, AttemptVerdict, SlotState } from '../challenge/state';
import { UI_TEXTS } from '../challenge/texts';
import { MIN_WORDS, matchWords, tokenize } from '../challenge/words';
import {
  buildCode, extractParams, isComplete, skeletonParts, templateFor, type ParamValues, type Template,
} from '../challenge/templates';
import { LevelMeter } from './bits';
import { useEnv } from './env';
import { ReportButton } from '../community/ReportButton';
import type { EditChange } from '../challenge/integrity';

/**
 * המשוב הגלוי של המשבצת. בלי role="status": ההכרזה לקורא המסך עוברת באזור אחד וקבוע
 * ב-Challenge, שלא נבנה מחדש עם התוכן (סקירה, ממצא 8).
 */
export function Feedback({
  verdict,
  previousFamilies = [],
  aiDeclared = false,
}: {
  verdict: AttemptVerdict | null;
  previousFamilies?: readonly FamilyId[];
  aiDeclared?: boolean;
}) {
  const view = verdict ? describeVerdict(verdict, previousFamilies, aiDeclared) : null;
  return (
    <div className="feedback-slot">
      {view && (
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

type WordsOption = {
  readonly family: FamilyId;
  readonly template: Template;
  readonly extracted: ParamValues;
};

type WordsPhase =
  | { name: 'closed' }
  | { name: 'writing'; error: boolean }
  | { name: 'confirm'; options: readonly WordsOption[] }
  | { name: 'saved'; message: string };

export interface WordsSubmission {
  readonly code: string;
  readonly words: string;
  readonly extracted: ParamValues;
  readonly filled: ParamValues;
}

interface WordsProps {
  readonly index: number;
  readonly busy: boolean;
  /** ההודעה ("ההסבר נשמר") מוכרזת באזור ה-status הקבוע. */
  readonly onSave: (text: string, message: string) => void;
  readonly onAccept: (submission: WordsSubmission) => void;
}

/** אפשרות אחת ב"לזה התכוונת?": קוד מלא לאישור, או שלד עם שדות לחורים החסרים (החלטה 49). */
function WordsOptionView({
  option,
  index,
  busy,
  onAccept,
}: {
  option: WordsOption;
  index: number;
  busy: boolean;
  onAccept: (code: string, filled: ParamValues) => void;
}) {
  const { template, extracted } = option;
  const complete = isComplete(template, extracted);
  const [inputs, setInputs] = useState<Record<string, string>>(() =>
    Object.fromEntries(template.params.map((p) => [p, extracted[p] === undefined ? '' : String(extracted[p])])),
  );
  const name = getFamily(option.family).name;

  if (complete) {
    const code = buildCode(template, extracted)!;
    return (
      <div className="words-option">
        <span className="tag-quiet">{name}</span>
        <code className="mono" dir="ltr">
          {code}
        </code>
        <button
          type="button"
          className="btn-check"
          aria-disabled={busy || undefined}
          onClick={() => {
            if (!busy) onAccept(code, {});
          }}
        >
          {UI_TEXTS.didYouMeanYes}
        </button>
      </div>
    );
  }

  const values: Record<string, number> = {};
  for (const p of template.params) if (inputs[p].trim() !== '') values[p] = Number(inputs[p]);
  const code = buildCode(template, values);
  const filled = Object.fromEntries(Object.entries(values).filter(([p, v]) => extracted[p] !== v));
  return (
    <form
      className="words-option"
      onSubmit={(e) => {
        e.preventDefault();
        if (code && !busy) onAccept(code, filled);
      }}
    >
      <span className="tag-quiet">{name}</span>
      <p className="words-label">{UI_TEXTS.skeletonIntro}</p>
      <code className="mono skeleton" dir="ltr">
        {skeletonParts(template).map((part, i) =>
          typeof part === 'string' ? (
            <span key={i}>{part}</span>
          ) : (
            <input
              key={i}
              type="number"
              className="skeleton-hole mono"
              aria-label={`${UI_TEXTS.skeletonParam(part.param)} (${UI_TEXTS.way(index + 1)})`}
              value={inputs[part.param]}
              onChange={(e) => setInputs((v) => ({ ...v, [part.param]: e.target.value }))}
            />
          ),
        )}
      </code>
      <button type="submit" className="btn-check" disabled={code === null} aria-disabled={busy || undefined}>
        {UI_TEXTS.skeletonCheck}
      </button>
    </form>
  );
}

/** "אסביר במילים" (החלטות 47–49): זמין בכל משבצת פעילה, מהרגע הראשון ובלי הגבלה (החלטה 71). */
function ExplainInWords({ index, busy, onSave, onAccept }: WordsProps) {
  const [phase, setPhase] = useState<WordsPhase>({ name: 'closed' });
  const [text, setText] = useState('');
  const fieldId = `words-${index}`;
  const openButton = useRef<HTMLButtonElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  /** הכפתור שנלחץ נעלם במעבר בין השלבים, ולכן הפוקוס עובר ביד: לשדה, וחזרה לכפתור. */
  const focusBack = useRef(false);
  useEffect(() => {
    if (phase.name === 'writing' && !phase.error) field.current?.focus();
    if ((phase.name === 'closed' || phase.name === 'saved') && focusBack.current) {
      focusBack.current = false;
      openButton.current?.focus();
    }
  }, [phase]);

  if (phase.name === 'closed' || phase.name === 'saved') {
    return (
      <>
        {phase.name === 'saved' && (
          <p className="words-saved">
            {phase.message}
          </p>
        )}
        <div className="words">
          <button
            ref={openButton}
            type="button"
            className="btn-hint btn-words"
            aria-disabled={busy || undefined}
            onClick={() => {
              if (busy) return;
              setText('');
              setPhase({ name: 'writing', error: false });
            }}
          >
            <span className="pen-mark" aria-hidden="true" />
            {UI_TEXTS.explainOpen}
          </button>
        </div>
      </>
    );
  }

  const save = (message: string = UI_TEXTS.explainSaved) => {
    focusBack.current = true;
    onSave(text, message);
    setPhase({ name: 'saved', message });
  };

  if (phase.name === 'confirm') {
    return (
      <fieldset className="words words-confirm">
        <legend>{UI_TEXTS.didYouMean}</legend>
        <blockquote className="words-quote">{text.trim()}</blockquote>
        {phase.options.map((option) => (
          <WordsOptionView
            key={option.family}
            option={option}
            index={index}
            busy={busy}
            onAccept={(code, filled) => {
              onAccept({ code, words: text.trim(), extracted: option.extracted, filled });
              setPhase({ name: 'closed' });
            }}
          />
        ))}
        <button type="button" className="btn-hint" onClick={() => save()}>
          {UI_TEXTS.didYouMeanOther}
        </button>
      </fieldset>
    );
  }

  return (
    <form
      className="words"
      onSubmit={(e) => {
        e.preventDefault();
        if (busy) return;
        if (tokenize(text).length < MIN_WORDS) {
          setPhase({ name: 'writing', error: true });
          return;
        }
        const candidates = matchWords(text);
        if (candidates.length === 0) {
          save();
          return;
        }
        const options = candidates.flatMap((family): WordsOption[] => {
          const template = templateFor(family);
          return template ? [{ family, template, extracted: extractParams(template, text) }] : [];
        });
        if (options.length === 0) save(UI_TEXTS.noTemplate);
        else setPhase({ name: 'confirm', options });
      }}
    >
      <label htmlFor={fieldId} className="words-label">
        {UI_TEXTS.explainLabel(index + 1)}
      </label>
      <textarea
        ref={field}
        id={fieldId}
        className="words-field"
        rows={3}
        value={text}
        placeholder={UI_TEXTS.explainPlaceholder}
        aria-invalid={phase.error || undefined}
        aria-describedby={phase.error ? `${fieldId}-error` : undefined}
        onChange={(e) => setText(e.target.value)}
      />
      {phase.error && (
        <p id={`${fieldId}-error`} className="hint-left">
          {UI_TEXTS.explainShort}
        </p>
      )}
      <div className="slot-actions">
        <button type="submit" className="btn-check" disabled={text.trim() === ''} aria-disabled={busy || undefined}>
          {UI_TEXTS.explainSubmit}
        </button>
        <button
          type="button"
          className="btn-hint"
          onClick={() => {
            focusBack.current = true;
            setPhase({ name: 'closed' });
          }}
        >
          {UI_TEXTS.explainCancel}
        </button>
      </div>
    </form>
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
  /** המשבצת לא מקבלת פעולות: בדיקה רצה, או שהשאלה על ההדבקה פתוחה. */
  readonly busy: boolean;
  /** בדיקה רצה עכשיו ("בודקים..."). */
  readonly checking: boolean;
  /** השאלה "איך הקוד נוצר?" פתוחה במשבצת הזו. */
  readonly choosing: boolean;
  readonly focusToken: number;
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
          <h3 id={headingId} className="slot-n mono">
            {way}
          </h3>
        </div>
        <p className="locked mono">{UI_TEXTS.lockedAfter(index)}</p>
      </li>
    );
  }

  if (slot.status === 'done' && solution) {
    const family = getFamily(solution.family);
    const group = getGroup(family.group);
    return (
      <li className="slot is-done" data-group={family.group} aria-labelledby={headingId}>
        <div className="slot-head">
          <h3 id={headingId} className="slot-n mono">
            {way}
          </h3>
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
          <span className="status ok mono">{UI_TEXTS.works}</span>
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
        <h3 id={headingId} className="slot-n mono">
          {way}
        </h3>
        <span className="live mono" aria-hidden="true">
          <span className="live-dot" /> עורך
        </span>
      </div>
      <Editor
        value={draft}
        onEdit={onEdit}
        onSubmit={onCheck}
        label={UI_TEXTS.editorLabel(index + 1)}
        focusToken={props.focusToken}
      />
      {/* aria-disabled ולא disabled בזמן בדיקה: הפוקוס לא הולך לאיבוד (סקירה, ממצא 9). */}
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
          className="btn-hint mono"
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
        <ol className="hints" aria-label="רמזים">
          {slot.hints.map((id) => (
            <li key={id}>{hintText(id)}</li>
          ))}
        </ol>
      )}
      <Feedback verdict={last} />
      <ReportButton code={draft} verdict={last} />
      <ExplainInWords
        index={index}
        busy={busy}
        onSave={props.onSaveExplanation}
        onAccept={props.onAcceptWords}
      />
    </li>
  );
}
