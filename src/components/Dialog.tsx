import {
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
  type SyntheticEvent,
  useEffect,
  useEffectEvent,
  useId,
  useRef,
} from 'react';

import { panelClasses } from './panelClasses';

interface DialogProps {
  /** The dialog's h2 and its accessible name. */
  readonly title: string;
  /** The id of the text that says what the dialog is about, read when it opens. */
  readonly describedBy?: string | undefined;
  /**
   * Escape. The parent unmounts the dialog to close it. Without it the dialog is required: Escape
   * does nothing and the browser cannot close it, so only its own action leads on (the nickname
   * dialog of the first sign-in).
   */
  readonly onDismiss?: (() => void) | undefined;
  /** While a request runs, Escape does nothing, so its answer always has a place to land. */
  readonly busy?: boolean;
  /** Takes focus when the dialog opens; the title by default. */
  readonly initialFocusRef?: RefObject<HTMLElement | null> | undefined;
  /**
   * Read when the dialog closes: where focus goes instead of the control that opened it, for a
   * control that is about to go away (a deleted row's button).
   */
  readonly returnFocusRef?: RefObject<HTMLElement | null> | undefined;
  readonly children: ReactNode;
}

/**
 * The kit's modal, on the native `<dialog>` opened with `showModal()`: the browser makes the
 * rest of the page inert, so Tab never reaches it, and draws the backdrop. Mounted means open;
 * the parent unmounts it to close it. Focus goes to `initialFocusRef` (or the title) on opening
 * and back to the control that opened it on closing (or to `returnFocusRef`).
 */
export function Dialog({
  title,
  describedBy,
  onDismiss,
  busy = false,
  initialFocusRef,
  returnFocusRef,
  children,
}: DialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const titleId = useId();
  const locked = busy || onDismiss === undefined;

  /*
   * The safety net under Escape: a browser may close the dialog by itself, without `cancel`
   * (Chromium does on a second Escape after a prevented `cancel`). While busy it opens again,
   * so the request's answer still lands; otherwise the parent closes it as on Escape.
   */
  const handleClosedByBrowser = useEffectEvent(() => {
    const dialog = dialogRef.current;

    // `close` comes a task later: an open dialog was opened again since (StrictMode's re-run).
    if (dialog === null || dialog.open) {
      return;
    }
    if (locked) {
      dialog.showModal();
      (initialFocusRef?.current ?? titleRef.current)?.focus();
    } else {
      onDismiss();
    }
  });

  useEffect(() => {
    const dialog = dialogRef.current;

    if (dialog === null) {
      return undefined;
    }

    const invoker = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    // Read when the dialog closes, on purpose: the page points it elsewhere just before.
    const restoreFocus = () => {
      const target = returnFocusRef?.current ?? invoker;

      if (target?.isConnected === true) {
        target.focus();
      }
    };
    const handleClose = () => {
      handleClosedByBrowser();
    };

    if (!dialog.open) {
      dialog.showModal();
    }
    (initialFocusRef?.current ?? titleRef.current)?.focus();
    dialog.addEventListener('close', handleClose);

    return () => {
      // Our own close, on unmount, is not the browser's.
      dialog.removeEventListener('close', handleClose);
      if (dialog.open) {
        dialog.close();
      }
      restoreFocus();
    };
  }, [initialFocusRef, returnFocusRef]);

  // While busy, and always when required, Escape is stopped before the browser turns it into `cancel`.
  const handleKeyDown = (event: KeyboardEvent<HTMLDialogElement>) => {
    if (event.key === 'Escape' && locked) {
      event.preventDefault();
    }
  };

  // Escape fires `cancel`; the dialog stays open here and closes only by unmounting.
  const handleCancel = (event: SyntheticEvent<HTMLDialogElement>) => {
    event.preventDefault();
    if (!locked) {
      onDismiss();
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={describedBy}
      onKeyDown={handleKeyDown}
      onCancel={handleCancel}
      className={`${panelClasses('action')} m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg overflow-y-auto p-6 text-off-white backdrop:bg-plant-black/85`}
    >
      <h2 ref={titleRef} id={titleId} tabIndex={-1} className="text-card-title font-semibold wrap-break-word">
        {title}
      </h2>
      {children}
    </dialog>
  );
}
