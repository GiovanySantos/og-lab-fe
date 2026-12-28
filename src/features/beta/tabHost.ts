/** `:modal`, or every open dialog where the browser cannot tell. */
export function isModal(dialog: { matches(selectors: string): boolean }): boolean {
  try {
    return dialog.matches(':modal');
  } catch {
    return true;
  }
}

/**
 * The topmost modal dialog of the app, or the body. A modal `<dialog>` makes everything outside
 * it inert, so the tab moves inside the open one to stay usable.
 */
export function tabHostOf(doc: Document, modal: (dialog: Element) => boolean = isModal): Element {
  const modals = [...doc.querySelectorAll('dialog[open]')].filter(
    (dialog) => modal(dialog) && dialog.closest('[data-beta-reporter]') === null,
  );
  return modals.at(-1) ?? doc.body;
}

/**
 * The places the app keeps for the phone's «BETA» button (`data-beta-slot`): the top bar, and the
 * bar of an open conversation. None on the sign-in, on an error page or while a modal dialog is
 * open, where the side tab stays the way in.
 */
export function betaSlotsOf(doc: Document, host: Element): readonly Element[] {
  return host === doc.body ? [...doc.querySelectorAll('[data-beta-slot]')] : [];
}
