import { render, screen } from '@testing-library/react';
import { CodeEditor } from './CodeEditor';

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
});
