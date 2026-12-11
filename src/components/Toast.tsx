import { type ReactNode, useCallback, useEffect, useRef } from 'react';

import { type ShowToast, ToastContext, toastMs } from './toastContext';
import { useLiveText } from './useLiveText';

/**
 * A short notice after an action (design-system.md, «Toast»): a filled `off-white` pill with
 * `plant-black` text, fixed at the window's foot (above the phone's menu bar), over the page,
 * so it never moves or resizes anything. Its `status` region exists from the first render; the
 * text is written a frame after it is emptied, so the same notice twice is read twice, and it
 * goes after `toastMs`. It never takes a pointer and holds no control.
 */
export function ToastProvider({ children }: { readonly children: ReactNode }) {
  const { text, clear, announce } = useLiveText();
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(
    () => () => {
      clearTimeout(timer.current);
    },
    [],
  );

  const show = useCallback<ShowToast>(
    (message) => {
      clearTimeout(timer.current);
      announce(message);
      timer.current = setTimeout(clear, toastMs);
    },
    [announce, clear],
  );

  return (
    <ToastContext value={show}>
      {children}
      <div
        role="status"
        className="pointer-events-none fixed inset-x-4 bottom-[calc(6.5rem+env(safe-area-inset-bottom))] z-40 flex justify-center md:bottom-6"
      >
        {text !== '' && (
          <p className="max-w-full rounded-[1.375rem] border border-transparent bg-off-white px-4 py-2.5 text-center text-[0.9375rem] text-plant-black">
            {text}
          </p>
        )}
      </div>
    </ToastContext>
  );
}
