// "אסביר במילים" (החלטות 47–49, 71): הסבר בעברית ← "לזה התכוונת?" ← קוד מהתבנית, או שמירה לפרופיל.
// ההחלטה מה לעשות עם הטקסט היא פונקציה טהורה (planWords ב-templates.ts); כאן רק התצוגה והפוקוס.
import { useEffect, useRef, useState } from 'react';
import { getFamily } from '../engine/families';
import { UI_TEXTS } from '../challenge/texts';
import {
  buildCode, isComplete, planWords, skeletonParts, type ParamValues, type WordsOption,
} from '../challenge/templates';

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
  const [inputs, setInputs] = useState<Record<string, string>>(() =>
    Object.fromEntries(template.params.map((p) => [p, extracted[p] === undefined ? '' : String(extracted[p])])),
  );
  const name = getFamily(option.family).name;
  const fullCode = isComplete(template, extracted) ? buildCode(template, extracted) : null;

  if (fullCode !== null) {
    return (
      <div className="words-option">
        <span className="tag-quiet">{name}</span>
        <code className="mono" dir="ltr">
          {fullCode}
        </code>
        <button
          type="button"
          className="btn-check"
          aria-disabled={busy || undefined}
          onClick={() => {
            if (!busy) onAccept(fullCode, {});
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
export function ExplainInWords({ index, busy, onSave, onAccept }: WordsProps) {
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
        const plan = planWords(text);
        switch (plan.kind) {
          case 'too-short':
            setPhase({ name: 'writing', error: true });
            break;
          case 'no-match':
            save();
            break;
          case 'no-template':
            save(UI_TEXTS.noTemplate);
            break;
          case 'confirm':
            setPhase({ name: 'confirm', options: plan.options });
            break;
        }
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
