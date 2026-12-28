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
