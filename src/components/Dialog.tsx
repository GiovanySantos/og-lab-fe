import {
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
  type SubmitEvent,
  type SyntheticEvent,
  useEffect,
  useEffectEvent,
  useId,
  useRef,
} from 'react';

import { panelClasses } from './panelClasses';

/**
 * How wide a dialog may grow: 512 px by default, 640 px or 720 px for a dialog with more to show,
 * or the whole window less its 16 px margins (`full`, a photo's viewer).
 */
export type DialogSize = 'default' | 'md' | 'lg' | 'full';

const sizeClasses: Readonly<Record<DialogSize, string>> = {
  default: 'max-w-lg',
  md: 'max-w-[40rem]',
  lg: 'max-w-[45rem]',
  full: 'max-w-none h-[calc(100dvh-2rem)]',
};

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
  /**
   * The row of buttons, pinned under the body: when the dialog is taller than the window only
   * the body scrolls, so the title and the buttons stay in view.
   */
  readonly footer?: ReactNode;
  /** Makes the body and the footer one `<form>` (`method="post"`, `noValidate`), for a form whose buttons are in the footer. */
  readonly onSubmit?: ((event: SubmitEvent<HTMLFormElement>) => void) | undefined;
  /**
   * The widest it grows (`max-w-lg` by default): `md` (640 px) for a list of choices or a
   * reported message, `lg` (720 px) for a person's record, in two columns from `md`, `full` for
   * a photo's viewer, as tall and as wide as the window less its margins.
   */
  readonly size?: DialogSize | undefined;
  /** The body, which scrolls inside the dialog when it does not fit the window. */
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
  footer,
  onSubmit,
  size = 'default',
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
  // React passes `cancel` up its own tree: a dialog opened from inside another must not close that one too.
  const handleCancel = (event: SyntheticEvent<HTMLDialogElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (!locked) {
      onDismiss();
    }
  };

  const content = (
    <>
      <div data-dialog-body="" className="min-h-0 flex-1 overflow-y-auto px-6 pb-1">
        {children}
      </div>
      {footer !== undefined && (
        <div data-dialog-footer="" className="flex flex-none flex-wrap items-center gap-3 px-6 pt-5">
          {footer}
        </div>
      )}
    </>
  );

  // The dialog is a column: the title and the footer keep their height and only the body
  // scrolls, so a long dialog on a short window still shows its name and its buttons.
  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={describedBy}
      onKeyDown={handleKeyDown}
      onCancel={handleCancel}
      className={`${panelClasses('action')} m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] ${sizeClasses[size]} flex-col overflow-hidden pb-6 text-off-white backdrop:bg-plant-black/85 open:flex`}
    >
      <h2
        ref={titleRef}
        id={titleId}
        tabIndex={-1}
        className="flex-none px-6 pt-6 text-card-title font-semibold wrap-break-word"
      >
        {title}
      </h2>
      {onSubmit === undefined ? (
        content
      ) : (
        <form
          method="post"
          noValidate
          onSubmit={(event) => {
            // Nor may a form inside it submit this one's, through React's tree.
            event.stopPropagation();
            onSubmit(event);
          }}
          className="flex min-h-0 flex-1 flex-col"
        >
          {content}
        </form>
      )}
    </dialog>
  );
}
