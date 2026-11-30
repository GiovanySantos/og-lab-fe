/**
 * jsdom has `<dialog>` and its `open` attribute but not `showModal()` or `close()`. These stand
 * in for them as far as the kit's `Dialog` relies on: opening sets `open`, closing removes it and
 * fires `close`. The browser's inertness of the rest of the page is not simulated.
 */
export function installDialogPolyfill(): void {
  const prototype = HTMLDialogElement.prototype;

  if (!Reflect.has(prototype, 'showModal')) {
    Object.defineProperty(prototype, 'showModal', {
      configurable: true,
      value(this: HTMLDialogElement) {
        this.setAttribute('open', '');
      },
    });
  }
  if (!Reflect.has(prototype, 'close')) {
    Object.defineProperty(prototype, 'close', {
      configurable: true,
      value(this: HTMLDialogElement) {
        if (this.hasAttribute('open')) {
          this.removeAttribute('open');
          this.dispatchEvent(new Event('close'));
        }
      },
    });
  }
}
