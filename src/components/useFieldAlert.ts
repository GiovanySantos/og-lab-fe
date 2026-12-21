import { fieldTitle, showErrorToast } from './errorToast';
import { useLiveText } from './useLiveText';

/** A field checked on submit: its input and its message, if it failed. */
export interface CheckedField {
  readonly input: HTMLInputElement | HTMLTextAreaElement | null;
  readonly error: string | undefined;
  /** The field's name in the toast, where its input has no label of its own (a group of chips). */
  readonly label?: string | undefined;
}

/**
 * The field's name: its visible label, its `aria-label` otherwise, without the note after « · »
 * («Nome · só membros veem» is «Nome»).
 */
export function fieldLabel(input: HTMLInputElement | HTMLTextAreaElement | null): string | undefined {
  const text = input?.labels?.[0]?.textContent ?? input?.getAttribute('aria-label') ?? '';
  const label = text.replace(/\s+/gu, ' ').split(' · ')[0]?.trim() ?? '';
  return label === '' ? undefined : label;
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
 * region instead. The error toast names the field and says its message in the middle of the
 * window (owner, 2026-12-21: a field's error must never go unseen). Returns whether any field
 * failed.
 */
export function reportFirstInvalid(fields: readonly CheckedField[], announceLater: (message: string) => void): boolean {
  const failed = fields.filter((field) => field.error !== undefined);
  const [first] = failed;

  if (first?.error === undefined) {
    return false;
  }
  showErrorToast(invalidFieldsToast(failed));
  if (first.input !== null && first.input === document.activeElement) {
    announceLater(first.error);
  } else {
    first.input?.focus();
  }
  return true;
}

/** The error toast of a check: every field that failed, by name, and each one's message. */
function invalidFieldsToast(failed: readonly CheckedField[]): { readonly title: string; readonly detail: string } {
  const names = failed.map((field) => field.label ?? fieldLabel(field.input));
  const named = names.filter((name) => name !== undefined);
  const detail = failed.map((field) => field.error).join(' ');

  if (failed.length === 1) {
    return { title: fieldTitle(names[0]), detail };
  }
  if (named.length < failed.length) {
    return { title: 'Confira os campos marcados.', detail };
  }
  return { title: `Confira ${String(failed.length)} campos: ${named.map((name) => `«${name}»`).join(', ')}.`, detail };
}
