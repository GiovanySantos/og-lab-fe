import { HttpError, NetworkError, NoSessionError, TimeoutError } from '../lib/httpErrors';

/** How long an error stays on screen: longer than a notice (`toastMs`), as it asks to be read. */
export const errorToastMs = 6000;

/** The error toast's first line, the same for every failure. */
export const errorToastTitle = 'Não foi possível concluir.';

/** Every second line the error toast can show (design-system.md, «Error toast»). */
export const errorToastDetails = {
  network: 'Sem resposta do servidor. Verifique a conexão e tente de novo.',
  server: 'O servidor falhou. Tente de novo em alguns segundos.',
  session: 'Sua sessão terminou. Entre de novo para continuar.',
  refused: 'Veja o motivo no formulário.',
} as const;

/**
 * The second line for a failed write: what kind of failure it was, in words. A refusal (a 4xx,
 * an answer outside the contract) has its precise reason next to the form, so the toast points
 * there; the server's own text is never shown.
 */
export function errorToastDetail(error: unknown): string {
  if (error instanceof NetworkError || error instanceof TimeoutError) {
    return errorToastDetails.network;
  }
  if (error instanceof NoSessionError) {
    return errorToastDetails.session;
  }
  if (error instanceof HttpError && error.status >= 500) {
    return errorToastDetails.server;
  }
  return errorToastDetails.refused;
}

type Listener = (detail: string) => void;

const listeners = new Set<Listener>();

/**
 * Shows the error toast with `detail` as its second line, in every `ErrorToastHost` mounted.
 * The query cache calls it when a write fails (`createQueryClient`), outside React, so it is a
 * plain function and not a context.
 */
export function showErrorToast(detail: string): void {
  for (const listener of listeners) {
    listener(detail);
  }
}

/** Listens to `showErrorToast`; returns the function that stops listening. */
export function subscribeErrorToast(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
