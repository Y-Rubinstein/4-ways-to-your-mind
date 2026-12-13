// משבצת אחת: נעולה, פעילה (עם עורך, בדיקה ורמזים) או שהתקבלה.
import { getFamily, getGroup } from '../engine/families';
import { describeVerdict } from '../challenge/feedback';
import { HINTS_PER_SLOT, hintText } from '../challenge/hints';
import type { AcceptedSolution, AttemptVerdict, SlotState } from '../challenge/state';
import { UI_TEXTS } from '../challenge/texts';
import { LevelMeter } from './bits';
import { useEnv } from './env';
import type { EditChange } from '../challenge/integrity';

export function Feedback({ verdict }: { verdict: AttemptVerdict | null }) {
  const view = verdict ? describeVerdict(verdict) : null;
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

interface SlotProps {
  readonly index: number;
  readonly slot: SlotState;
  readonly solution: AcceptedSolution | undefined;
  readonly draft: string;
  readonly busy: boolean;
  readonly onEdit: (next: string, changes: readonly EditChange[]) => void;
  readonly onCheck: () => void;
  readonly onHint: () => void;
}

export function Slot({ index, slot, solution, draft, busy, onEdit, onCheck, onHint }: SlotProps) {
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
        <pre className="code mono" dir="ltr">
          <code>{solution.code}</code>
        </pre>
        <Feedback verdict={slot.lastVerdict} />
        <div className="slot-foot">
          <span className="status ok mono">{UI_TEXTS.works}</span>
          <LevelMeter level={solution.level} />
        </div>
      </li>
    );
  }

  const warn = slot.lastVerdict !== null && slot.lastVerdict.kind !== 'accepted';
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
      <Feedback verdict={slot.lastVerdict} />
    </li>
  );
}
