import { useErrorToast } from './errorToast';
import { Panel } from './Panel';

/**
 * A full-page form's request failure («E-mail ou senha incorretos.»): an alert panel above the
 * fields, mounted with its message so it is read, and the same message in the error toast, in
 * the middle of the window (owner, 2026-12-21).
 */
export function FormFailure({ message }: { readonly message: string }) {
  useErrorToast(message);

  return (
    <Panel tone="alert">
      <p role="alert">{message}</p>
    </Panel>
  );
}
