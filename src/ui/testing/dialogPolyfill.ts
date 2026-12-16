if (typeof HTMLDialogElement !== 'undefined') {
  const proto = HTMLDialogElement.prototype as Partial<HTMLDialogElement>;

  if (typeof proto.showModal !== 'function') {
    const previousFocus = new WeakMap<HTMLDialogElement, HTMLElement | null>();

    proto.showModal = function showModal(this: HTMLDialogElement) {
      if (this.open) {
        return;
      }
      const active = document.activeElement;
      previousFocus.set(this, active instanceof HTMLElement ? active : null);
      this.open = true;
    };

    proto.close = function close(this: HTMLDialogElement, returnValue?: string) {
      if (!this.open) {
        return;
      }
      if (returnValue !== undefined) {
        this.returnValue = returnValue;
      }
      this.open = false;
      const previous = previousFocus.get(this);
      previousFocus.delete(this);
      if (previous && previous.isConnected) {
        previous.focus();
      }
      this.dispatchEvent(new Event('close'));
    };
  }
}
