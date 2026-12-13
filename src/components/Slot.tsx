// משבצת אחת: נעולה, פעילה (עם עורך, בדיקה, רמזים ו"להסביר במילים") או שהתקבלה.
import { useState } from 'react';
import { getFamily, getGroup, type FamilyId } from '../engine/families';
import { describeVerdict } from '../challenge/feedback';
import { HINTS_PER_SLOT, hintText } from '../challenge/hints';
import type { AcceptedSolution, AttemptVerdict, SlotState } from '../challenge/state';
import { UI_TEXTS } from '../challenge/texts';
import { MAX_WORD_SLOTS, MIN_WORDS, matchWords, tokenize } from '../challenge/words';
import {
  buildCode, extractParams, isComplete, skeletonParts, templateFor, type ParamValues, type Template,
} from '../challenge/templates';
import { LevelMeter } from './bits';
import { useEnv } from './env';
import type { EditChange } from '../challenge/integrity';

export function Feedback({
  verdict,
  previousFamilies = [],
}: {
  verdict: AttemptVerdict | null;
  previousFamilies?: readonly FamilyId[];
}) {
  const view = verdict ? describeVerdict(verdict, previousFamilies) : null;
  return (
    <div role="status" aria-live="polite" className="feedback-slot">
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
  readonly wordsLeft: number;
  readonly busy: boolean;
  /** האם הניסיון האחרון הסתיים בשגיאת תחביר או ב"לא עובד". */
  readonly offered: boolean;
  readonly onSave: (text: string) => void;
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
        <button type="button" className="btn-check" disabled={busy} onClick={() => onAccept(code, {})}>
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
        if (code) onAccept(code, filled);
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
      <button type="submit" className="btn-check" disabled={busy || code === null}>
        {UI_TEXTS.skeletonCheck}
      </button>
    </form>
  );
}

/** "לא מסתדר לי עם התחביר — אסביר במילים" (החלטות 47–49). */
function ExplainInWords({ index, wordsLeft, busy, offered, onSave, onAccept }: WordsProps) {
  const [phase, setPhase] = useState<WordsPhase>({ name: 'closed' });
  const [text, setText] = useState('');
  const fieldId = `words-${index}`;

  if (phase.name === 'closed' || phase.name === 'saved') {
    return (
      <>
        {phase.name === 'saved' && (
          <p className="words-saved" aria-live="polite">
            {phase.message}
          </p>
        )}
        {offered && (
          <div className="words">
            <button
              type="button"
              className="btn-hint"
              disabled={wordsLeft === 0}
              aria-describedby={wordsLeft === 0 ? `${fieldId}-limit` : undefined}
              onClick={() => {
                setText('');
                setPhase({ name: 'writing', error: false });
              }}
            >
              ✍️ {UI_TEXTS.explainOpen}
            </button>
            {wordsLeft === 0 && (
              <p id={`${fieldId}-limit`} className="hint-left">
                {UI_TEXTS.explainLimit(MAX_WORD_SLOTS)}
              </p>
            )}
          </div>
        )}
      </>
    );
  }

  const save = (message: string = UI_TEXTS.explainSaved) => {
    onSave(text);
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
        <button type="submit" className="btn-check" disabled={text.trim() === ''}>
          {UI_TEXTS.explainSubmit}
        </button>
        <button type="button" className="btn-hint" onClick={() => setPhase({ name: 'closed' })}>
          {UI_TEXTS.explainCancel}
        </button>
      </div>
    </form>
  );
}

interface SlotProps {
  readonly index: number;
  readonly slot: SlotState;
  readonly solution: AcceptedSolution | undefined;
  readonly draft: string;
  readonly busy: boolean;
  /** משפחות הפתרונות שלפני המשבצת — להערת "אותו רעיון, כלי אחר". */
  readonly previousFamilies: readonly FamilyId[];
  readonly wordsLeft: number;
  readonly onEdit: (next: string, changes: readonly EditChange[]) => void;
  readonly onCheck: () => void;
  readonly onHint: () => void;
  readonly onSaveExplanation: (text: string) => void;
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
        <Feedback verdict={slot.lastVerdict} previousFamilies={previousFamilies} />
        <div className="slot-foot">
          <span className="status ok mono">{UI_TEXTS.works}</span>
          {solution.viaWords ? (
            <span className="tag-quiet">{UI_TEXTS.byWords}</span>
          ) : (
            <LevelMeter level={solution.level} />
          )}
        </div>
      </li>
    );
  }

  const last = slot.lastVerdict;
  const warn = last !== null && last.kind !== 'accepted';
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
      <Editor value={draft} onEdit={onEdit} onSubmit={onCheck} label={UI_TEXTS.editorLabel(index + 1)} />
      <div className="slot-actions">
        <button type="button" className="btn-check" onClick={onCheck} disabled={busy || draft.trim() === ''}>
          {busy ? UI_TEXTS.checking : UI_TEXTS.check}
        </button>
        <button type="button" className="btn-hint mono" onClick={onHint} disabled={hintsLeft === 0}>
          {UI_TEXTS.hint} <span className="hint-left">({UI_TEXTS.hintsLeft(hintsLeft)})</span>
        </button>
      </div>
      {slot.hints.length > 0 && (
        <ol className="hints" aria-label="רמזים">
          {slot.hints.map((id) => (
            <li key={id}>{hintText(id)}</li>
          ))}
        </ol>
      )}
      <Feedback verdict={last} />
      <ExplainInWords
        index={index}
        wordsLeft={props.wordsLeft}
        busy={busy}
        offered={last !== null && (last.kind === 'syntax' || last.kind === 'broken')}
        onSave={props.onSaveExplanation}
        onAccept={props.onAcceptWords}
      />
    </li>
  );
}
