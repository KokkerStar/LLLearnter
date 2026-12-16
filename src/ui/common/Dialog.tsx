import type React from 'react';
import { useEffect, useRef } from 'react';

type DialogProps = {
  open: boolean;
  onClose: () => void;
  labelledBy: string;
  initialFocus?: string;
  children: React.ReactNode;
};

function isOutsideRect(rect: DOMRect, clientX: number, clientY: number): boolean {
  return clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom;
}

export function Dialog({
  open,
  onClose,
  labelledBy,
  initialFocus,
  children,
}: DialogProps): React.JSX.Element {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const pointerDownOutsideRef = useRef(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }

    if (open) {
      if (!dialog.open) {
        dialog.showModal();
        if (initialFocus) {
          dialog.querySelector<HTMLElement>(initialFocus)?.focus();
        }
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open, initialFocus]);

  function handleNativeClose() {
    if (open) {
      onClose();
    }
  }

  function handlePointerDown(event: React.PointerEvent<HTMLDialogElement>) {
    const dialog = dialogRef.current;
    if (!dialog || !open || event.target !== dialog) {
      pointerDownOutsideRef.current = false;
      return;
    }
    const rect = dialog.getBoundingClientRect();
    pointerDownOutsideRef.current = isOutsideRect(rect, event.clientX, event.clientY);
  }

  function handlePointerUp(event: React.PointerEvent<HTMLDialogElement>) {
    const startedOutside = pointerDownOutsideRef.current;
    pointerDownOutsideRef.current = false;
    const dialog = dialogRef.current;
    if (!startedOutside || !dialog || !open || event.target !== dialog) {
      return;
    }
    const rect = dialog.getBoundingClientRect();
    if (isOutsideRect(rect, event.clientX, event.clientY)) {
      onClose();
    }
  }

  function handlePointerCancel() {
    pointerDownOutsideRef.current = false;
  }

  return (
    <dialog
      ref={dialogRef}
      className="app-dialog"
      aria-labelledby={labelledBy}
      onClose={handleNativeClose}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
    >
      <div className="app-dialog-bar">
        <button
          className="btn btn-ghost app-dialog-close"
          type="button"
          aria-label="Zamknij"
          onClick={onClose}
        >
          ✕
        </button>
      </div>
      <div className="app-dialog-body">{children}</div>
    </dialog>
  );
}
