// עורך פשוט (textarea) — לבדיקות ב-jsdom, ולגיבוי. אותו ממשק כמו CodeEditor.
import { useEffect, useRef } from 'react';
import { diffText } from '../challenge/integrity';
import type { EditorProps } from './env';

/** undo/redo של הדפדפן (Ctrl+Z / Ctrl+Y) — לא הקלדה ולא הדבקה. */
function isHistoryInput(event: Event): boolean {
  const type = (event as InputEvent).inputType;
  return type === 'historyUndo' || type === 'historyRedo';
}

export function TextareaEditor({ value, onEdit, onSubmit, label, focusToken = 0 }: EditorProps) {
  const field = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (focusToken > 0) field.current?.focus();
  }, [focusToken]);

  return (
    <textarea
      ref={field}
      className="editor-plain mono"
      dir="ltr"
      aria-label={label}
      spellCheck={false}
      value={value}
      rows={3}
      onChange={(e) => {
        const change = diffText(value, e.target.value);
        onEdit(e.target.value, [isHistoryInput(e.nativeEvent) ? { ...change, history: true } : change]);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
          e.preventDefault();
          onSubmit?.();
        }
      }}
    />
  );
}
