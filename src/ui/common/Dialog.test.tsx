// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Dialog } from './Dialog.tsx';

afterEach(cleanup);

function TestDialogHost({
  initialOpen = false,
  initialFocus,
  onCloseSpy,
}: {
  initialOpen?: boolean;
  initialFocus?: string;
  onCloseSpy?: () => void;
}) {
  const [open, setOpen] = useState(initialOpen);

  function handleClose() {
    onCloseSpy?.();
    setOpen(false);
  }

  return (
    <div>
      <button type="button" onClick={() => setOpen(true)}>
        Otwórz
      </button>
      <Dialog
        open={open}
        onClose={handleClose}
        labelledBy="test-dialog-title"
        initialFocus={initialFocus}
      >
        <h2 id="test-dialog-title">Okno</h2>
        <label htmlFor="test-dialog-input">Pole</label>
        <input id="test-dialog-input" type="text" />
      </Dialog>
    </div>
  );
}

describe('Dialog', () => {
  it('T20-D1: toggles dialog.open between false, true, and false and exposes dialog role when open', async () => {
    const user = userEvent.setup();
    const { container } = render(<TestDialogHost />);

    const dialog = container.querySelector('dialog');
    expect(dialog).not.toBeNull();
    expect(dialog?.open).toBe(false);
    expect(screen.queryByRole('dialog', { name: 'Okno' })).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Otwórz' }));

    expect(dialog?.open).toBe(true);
    expect(screen.getByRole('dialog', { name: 'Okno' })).toBe(dialog);

    await user.click(screen.getByRole('button', { name: 'Zamknij' }));

    expect(dialog?.open).toBe(false);
    expect(screen.queryByRole('dialog', { name: 'Okno' })).toBeNull();
  });

  it('T20-D2: invokes onClose once on native dialog.close() when open', () => {
    const onClose = vi.fn();
    render(<TestDialogHost initialOpen onCloseSpy={onClose} />);

    const dialog = screen.getByRole('dialog', { name: 'Okno' }) as HTMLDialogElement;
    expect(dialog.open).toBe(true);

    act(() => {
      dialog.close();
    });

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(dialog.open).toBe(false);
  });

  it('T20-D3: invokes onClose once when pointerdown and pointerup occur outside dialog rect', () => {
    const onClose = vi.fn();
    render(<TestDialogHost initialOpen onCloseSpy={onClose} />);

    const dialog = screen.getByRole('dialog', { name: 'Okno' }) as HTMLDialogElement;
    vi.spyOn(dialog, 'getBoundingClientRect').mockReturnValue(new DOMRect(10, 10, 100, 100));

    fireEvent.pointerDown(dialog, { clientX: 1, clientY: 1 });
    fireEvent.pointerUp(dialog, { clientX: 1, clientY: 1 });

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(dialog.open).toBe(false);
  });

  it('T20-D4: does not close when pointer goes down inside and up outside', () => {
    const onClose = vi.fn();
    render(<TestDialogHost initialOpen onCloseSpy={onClose} />);

    const dialog = screen.getByRole('dialog', { name: 'Okno' }) as HTMLDialogElement;
    vi.spyOn(dialog, 'getBoundingClientRect').mockReturnValue(new DOMRect(10, 10, 100, 100));

    fireEvent.pointerDown(dialog, { clientX: 50, clientY: 50 });
    fireEvent.pointerUp(dialog, { clientX: 1, clientY: 1 });

    expect(onClose).not.toHaveBeenCalled();
    expect(dialog.open).toBe(true);
  });

  it('T20-D5: invokes onClose once when clicking the close button', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<TestDialogHost initialOpen onCloseSpy={onClose} />);

    await user.click(screen.getByRole('button', { name: 'Zamknij' }));

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('T20-D6: focuses the element matching initialFocus when opened', async () => {
    const user = userEvent.setup();
    render(<TestDialogHost initialFocus="input" />);

    await user.click(screen.getByRole('button', { name: 'Otwórz' }));

    const input = screen.getByLabelText('Pole');
    expect(document.activeElement).toBe(input);
  });
});
