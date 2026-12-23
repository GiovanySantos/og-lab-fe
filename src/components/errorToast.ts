import { useEffect } from 'react';

import { HttpError, NetworkError, NoSessionError, TimeoutError } from '../lib/httpErrors';

/** How long an error stays on screen: longer than a notice (`toastMs`), as it asks to be read. */
export const errorToastMs = 6000;

/**
 * How long a failed write waits for its form to say precisely what failed before the generic
 * toast shows: the form's message lands in the render after the mutation's `onError`.
 */
export const fallbackDelayMs = 150;

/** What the error toast says: a short bold line, then what to do. */
export interface ErrorToastContent {
  readonly title: string;
  readonly detail: string;
}

/** The first line of a request's failure. */
export const failedTitle = 'Não foi possível concluir.';

/** The first line of a field that failed its check: it names the field when it has a label. */
export function fieldTitle(label: string | undefined): string {
  return label === undefined || label === '' ? 'Confira o formulário.' : `Confira o campo «${label}».`;
}

/** The generic second lines, for a failed write whose form said nothing more precise. */
export const errorToastDetails = {
  network: 'Sem resposta do servidor. Verifique a conexão e tente de novo.',
  server: 'O servidor falhou. Tente de novo em alguns segundos.',
  session: 'Sua sessão terminou. Entre de novo para continuar.',
  refused: 'O servidor recusou o envio. Confira os campos e tente de novo.',
} as const;

/** The generic second line for a failed write: what kind of failure it was, in words. */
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

type Listener = (content: ErrorToastContent) => void;

const listeners = new Set<Listener>();
let fallbackTimer: ReturnType<typeof setTimeout> | undefined;

/**
 * Shows the error toast in every `ErrorToastHost` mounted, and drops a generic one still waiting.
 * A plain function, not a context: the query cache calls it outside React.
 */
export function showErrorToast(content: ErrorToastContent): void {
  clearTimeout(fallbackTimer);
  fallbackTimer = undefined;
  for (const listener of listeners) {
    listener(content);
  }
}

/**
 * Shows the generic toast of a failed write after `fallbackDelayMs`, unless the form shows its
 * own, precise, toast first.
 */
export function showFallbackErrorToast(content: ErrorToastContent): void {
  clearTimeout(fallbackTimer);
  fallbackTimer = setTimeout(() => {
    showErrorToast(content);
  }, fallbackDelayMs);
}

/** Listens to `showErrorToast`; returns the function that stops listening. */
export function subscribeErrorToast(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Shows `message` in the error toast whenever it becomes a new, non-empty text: a form's request
 * alert or its own error line uses it, so what the form says is also said in the middle of the
 * window (owner, 2026-12-21).
 */
export function useErrorToast(message: string | undefined, title: string = failedTitle): void {
  useEffect(() => {
    if (message !== undefined && message !== '') {
      showErrorToast({ title, detail: message });
    }
  }, [message, title]);
}
