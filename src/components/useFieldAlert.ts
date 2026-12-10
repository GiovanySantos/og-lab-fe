import { useLiveText } from './useLiveText';

/** A field checked on submit: its input and its message, if it failed. */
export interface CheckedField {
  readonly input: HTMLInputElement | HTMLTextAreaElement | null;
  readonly error: string | undefined;
}

/**
 * The text of a form's screen-reader-only `role="alert"` region (design system, «Login page»),
 * written only when focus cannot announce a field's error: the field already has focus. The
 * form empties the region inside its `flushSync`, and the message waits for the frame after the
 * one that drew the region empty (`useLiveText`), so a repeated message is a change and is read
 * again.
 */
export function useFieldAlert() {
  return useLiveText();
}

/**
 * Sends focus to the first field that failed, which then reads its message; when that field
 * already has focus, moving focus would announce nothing, so its message goes to the alert
 * region instead. Returns whether any field failed.
 */
export function reportFirstInvalid(fields: readonly CheckedField[], announceLater: (message: string) => void): boolean {
  for (const { input, error } of fields) {
    if (error === undefined) {
      continue;
    }
    if (input !== null && input === document.activeElement) {
      announceLater(error);
    } else {
      input?.focus();
    }
    return true;
  }
  return false;
}
