import { act, render, screen } from '@testing-library/react';
import { undo } from '@codemirror/commands';
import { EditorView } from 'codemirror';
import { CodeEditor } from './CodeEditor';

const viewOf = (container: HTMLElement) => EditorView.findFromDOM(container.querySelector('.cm-editor') as HTMLElement)!;

describe('CodeEditor (CodeMirror 6)', () => {
  test('נטען ב-jsdom, עם תווית נגישה וכיוון ltr', () => {
    const { container } = render(<CodeEditor value="x => 12 - x" onEdit={() => {}} label="עורך הקוד של דרך 1" />);
    const box = screen.getByRole('textbox', { name: 'עורך הקוד של דרך 1' });
    expect(box).toHaveTextContent('x => 12 - x');
    expect(container.firstElementChild).toHaveAttribute('dir', 'ltr');
  });

  test('ערך חיצוני חדש מחליף את התוכן בלי לדווח עליו כהקלדה', () => {
    const onEdit = vi.fn();
    const { rerender } = render(<CodeEditor value="x => 12 - x" onEdit={onEdit} label="e" />);
    rerender(<CodeEditor value="" onEdit={onEdit} label="e" />);
    expect(screen.getByRole('textbox', { name: 'e' })).not.toHaveTextContent('12');
    expect(onEdit).not.toHaveBeenCalled();
  });

  test('סקירה, ממצא 2: ניקוי מבחוץ לא נכנס להיסטוריית ה-undo', () => {
    const onEdit = vi.fn();
    const { container, rerender } = render(<CodeEditor value="" onEdit={onEdit} label="e" />);
    const view = viewOf(container);
    const pasted = 'const swap = (x) => 12 - x;';
    act(() => view.dispatch({ changes: { from: 0, insert: pasted }, userEvent: 'input.paste' }));
    rerender(<CodeEditor value={pasted} onEdit={onEdit} label="e" />);
    rerender(<CodeEditor value="" onEdit={onEdit} label="e" />);
    expect(view.state.doc.toString()).toBe('');
    act(() => {
      undo(view);
    });
    expect(view.state.doc.toString()).toBe('');
  });

  test('סקירה, ממצא 7: שינוי מ-undo מדווח עם history', () => {
    const onEdit = vi.fn();
    const { container } = render(<CodeEditor value="" onEdit={onEdit} label="e" />);
    const view = viewOf(container);
    act(() => view.dispatch({ changes: { from: 0, insert: 'x => 12 - x' }, userEvent: 'input.type' }));
    expect(onEdit.mock.calls[0][1][0]).not.toHaveProperty('history');
    act(() => {
      undo(view);
    });
    expect(onEdit).toHaveBeenLastCalledWith('', [{ inserted: '', removed: 'x => 12 - x', history: true }]);
  });

  test('סקירה, ממצא 9: focusToken מעביר פוקוס לעורך', () => {
    const { rerender } = render(<CodeEditor value="" onEdit={() => {}} label="e" />);
    expect(screen.getByRole('textbox', { name: 'e' })).not.toHaveFocus();
    rerender(<CodeEditor value="" onEdit={() => {}} label="e" focusToken={1} />);
    expect(screen.getByRole('textbox', { name: 'e' })).toHaveFocus();
  });
});
