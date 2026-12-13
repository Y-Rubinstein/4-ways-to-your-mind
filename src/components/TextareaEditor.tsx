// עורך פשוט (textarea) — לבדיקות ב-jsdom, ולגיבוי. אותו ממשק כמו CodeEditor.
import { diffText } from '../challenge/integrity';
import type { EditorProps } from './env';

export function TextareaEditor({ value, onEdit, onSubmit, label }: EditorProps) {
  return (
    <textarea
      className="editor-plain mono"
      dir="ltr"
      aria-label={label}
      spellCheck={false}
      value={value}
      rows={3}
      onChange={(e) => onEdit(e.target.value, [diffText(value, e.target.value)])}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
          e.preventDefault();
          onSubmit?.();
        }
      }}
    />
  );
}
