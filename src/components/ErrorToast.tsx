import { useEffect, useRef, useState } from 'react';

import { type ErrorToastContent, errorToastMs, subscribeErrorToast } from './errorToast';

/**
 * The error toast (design-system.md, «Error toast»): when a form's check or a write fails
 * anywhere in the app, a filled `alert-surface` card in the middle of the window says which field
 * or what failed, over everything, an open dialog included, and goes after `errorToastMs`. It is a manual popover, so it is drawn in the
 * top layer; showing it again puts it back on top of a dialog opened after it. It holds no
 * control and takes no pointer, so the form under it stays usable. It is `aria-hidden`: the
 * form's own `alert`, or focus on the field, already reads the failure, and a second voice would
 * only repeat it.
 */
export function ErrorToastHost() {
  const ref = useRef<HTMLDivElement>(null);
  const [content, setContent] = useState<ErrorToastContent>({ title: '', detail: '' });
  // Each failure counts, so the same failure twice restarts the toast.
  const [shown, setShown] = useState(0);

  useEffect(
    () =>
      subscribeErrorToast((next) => {
        setContent(next);
        setShown((count) => count + 1);
      }),
    [],
  );

  useEffect(() => {
    const toast = ref.current;
    if (shown === 0 || toast === null) {
      return undefined;
    }
    toast.hidePopover();
    toast.showPopover();
    const timer = setTimeout(() => {
      toast.hidePopover();
    }, errorToastMs);
    return () => {
      clearTimeout(timer);
    };
  }, [shown]);

  return (
    <div
      ref={ref}
      popover="manual"
      aria-hidden="true"
      data-error-toast=""
      className="pointer-events-none m-auto w-max max-w-[min(26rem,calc(100vw-2rem))] rounded-[1.375rem] border-0 bg-alert-surface px-5 py-4 text-center text-off-white shadow-[0_0.5rem_2rem_rgb(16_21_16/60%)]"
    >
      <p className="error-mark inline-block text-left font-semibold [--mark-y:0.0625rem]">{content.title}</p>
      <p className="mt-1 text-[0.9375rem]">{content.detail}</p>
    </div>
  );
}
