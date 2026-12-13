// עורך CodeMirror 6 עם הדגשת JavaScript, בצבעי tokens.css.
import { useEffect, useRef } from 'react';
import { EditorView, minimalSetup } from 'codemirror';
import { keymap, placeholder } from '@codemirror/view';
import { EditorState, Prec, Annotation } from '@codemirror/state';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { javascript } from '@codemirror/lang-javascript';
import { tags } from '@lezer/highlight';
import type { EditChange } from '../challenge/integrity';
import type { EditorProps } from './env';

const highlight = HighlightStyle.define([
  { tag: [tags.keyword, tags.definitionKeyword, tags.modifier, tags.controlKeyword], color: 'var(--code-kw)' },
  { tag: [tags.number, tags.string, tags.bool, tags.null], color: 'var(--code-num)' },
  { tag: [tags.operator, tags.arithmeticOperator, tags.bitwiseOperator, tags.punctuation], color: 'var(--code-op)' },
  { tag: tags.comment, color: 'var(--code-dim)', fontStyle: 'italic' },
]);

const theme = EditorView.theme(
  {
    '&': { backgroundColor: 'var(--code-bg)', color: 'var(--code-fg)', fontSize: '15px' },
    '.cm-content': { fontFamily: 'var(--font-mono)', padding: '14px 0', caretColor: 'var(--signal)' },
    '.cm-line': { padding: '0 18px' },
    '.cm-cursor': { borderLeftColor: 'var(--signal)', borderLeftWidth: '2px' },
    '&.cm-focused': { outline: '2px solid var(--signal)', outlineOffset: '3px' },
    '.cm-selectionBackground, &.cm-focused .cm-selectionBackground': { backgroundColor: 'var(--ink-2)' },
    '.cm-placeholder': { color: 'var(--code-dim)' },
  },
  { dark: true },
);

/** מסמן שינוי שהגיע מבחוץ (למשל ניקוי אחרי חשד AI), כדי שלא ידווח כהקלדה. */
const external = Annotation.define<boolean>();

export function CodeEditor({ value, onEdit, onSubmit, label }: EditorProps) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const callbacks = useRef({ onEdit, onSubmit });
  callbacks.current = { onEdit, onSubmit };

  useEffect(() => {
    const listener = EditorView.updateListener.of((update) => {
      if (!update.docChanged) return;
      if (update.transactions.some((tr) => tr.annotation(external))) return;
      const changes: EditChange[] = [];
      update.changes.iterChanges((fromA, toA, _fromB, _toB, inserted) => {
        changes.push({ inserted: inserted.toString(), removed: update.startState.doc.sliceString(fromA, toA) });
      });
      callbacks.current.onEdit(update.state.doc.toString(), changes);
    });
    const submit = Prec.highest(
      keymap.of([{ key: 'Mod-Enter', run: () => { callbacks.current.onSubmit?.(); return true; } }]),
    );
    view.current = new EditorView({
      parent: host.current!,
      state: EditorState.create({
        doc: value,
        extensions: [
          minimalSetup,
          javascript(),
          syntaxHighlighting(highlight),
          theme,
          submit,
          listener,
          placeholder('x => ...'),
          EditorView.lineWrapping,
          EditorView.contentAttributes.of({ 'aria-label': label, 'aria-multiline': 'true' }),
        ],
      }),
    });
    return () => {
      view.current?.destroy();
      view.current = null;
    };
    // העורך נבנה פעם אחת; ערך חיצוני מסונכרן באפקט הבא.
  }, []);

  useEffect(() => {
    const current = view.current;
    if (!current) return;
    const doc = current.state.doc.toString();
    if (doc !== value) {
      current.dispatch({ changes: { from: 0, to: doc.length, insert: value }, annotations: external.of(true) });
    }
  }, [value]);

  return <div ref={host} className="editor" dir="ltr" />;
}
