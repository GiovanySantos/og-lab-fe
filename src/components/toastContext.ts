import { createContext, use } from 'react';

/** How long a notice stays on screen. */
export const toastMs = 4000;

export type ShowToast = (message: string) => void;

export const ToastContext = createContext<ShowToast>(() => undefined);

/** Shows a short notice («Denúncia enviada», «Diário fixado no seu início.») from anywhere under `ToastProvider`. */
export function useToast(): ShowToast {
  return use(ToastContext);
}
