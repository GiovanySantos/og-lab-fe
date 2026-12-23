import { type ReactNode, type RefObject, useId, useRef } from 'react';

import { useErrorToast } from './errorToast';
import { Button } from './Button';
import { Dialog, type DialogSize } from './Dialog';
import { panelClasses } from './panelClasses';
import { ReservedMessage } from './ReservedMessage';

export type ConfirmTone = 'primary' | 'danger';

interface ConfirmDialogProps {
  /** A question that names the action and its target: «Desativar a conta de Ana Souza?». */
  readonly title: string;
  /** What happens, in the person's words; it describes the dialog. */
  readonly message: string;
  readonly confirmLabel: string;
  /**
   * `danger` draws the confirm button in the kit's `danger` look, for an action that ends
   * sessions or deletes («Desativar», «Redefinir senha», «Excluir»); `primary` otherwise.
   */
  readonly tone?: ConfirmTone;
  /** The confirm button's label while the request runs, such as «Desativando…». */
  readonly pendingLabel: string;
  readonly cancelLabel?: string;
  readonly pending?: boolean;
  /** A refusal or failure, in pt-BR; its alert region exists from the first render. */
  readonly error?: string | undefined;
  /** Every refusal or failure `error` can be; with it, the alert's room is kept from the first render. */
  readonly errorMessages?: readonly string[] | undefined;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
  readonly returnFocusRef?: RefObject<HTMLElement | null> | undefined;
  /** `Dialog`'s width. */
  readonly size?: DialogSize | undefined;
  /** More content under the message, such as the list a deletion affects. */
  readonly children?: ReactNode;
}

/**
 * A confirmation on the kit's `Dialog`. Focus starts on «Cancelar», the action that changes
 * nothing, whatever the `tone`; the confirm button keeps its place and reads `pendingLabel` while the request runs,
 * when Escape and both buttons do nothing. A refusal shows in the dialog's alert, and the
 * dialog stays open so the person reads it and chooses.
 */
export function ConfirmDialog({
  title,
  message,
  confirmLabel,
  tone = 'primary',
  pendingLabel,
  cancelLabel = 'Cancelar',
  pending = false,
  error,
  errorMessages,
  onConfirm,
  onCancel,
  returnFocusRef,
  size,
  children,
}: ConfirmDialogProps) {
  const messageId = useId();
  const cancelRef = useRef<HTMLButtonElement>(null);

  return (
    <Dialog
      title={title}
      describedBy={messageId}
      onDismiss={onCancel}
      busy={pending}
      initialFocusRef={cancelRef}
      returnFocusRef={returnFocusRef}
      size={size}
      footer={
        <>
          <Button
            variant={tone}
            onClick={() => {
              if (!pending) {
                onConfirm();
              }
            }}
          >
            {pending ? pendingLabel : confirmLabel}
          </Button>
          <Button
            ref={cancelRef}
            variant="secondary"
            onClick={() => {
              if (!pending) {
                onCancel();
              }
            }}
          >
            {cancelLabel}
          </Button>
        </>
      }
    >
      <p id={messageId} className="mt-4">
        {message}
      </p>
      {children}
      <RequestAlert error={error} errorMessages={errorMessages} className="mt-4" />
    </Dialog>
  );
}

interface RequestAlertProps {
  readonly error: string | undefined;
  readonly errorMessages?: readonly string[] | undefined;
  /** Placement only, such as the space above it. */
  readonly className?: string;
  /** Messages the caller puts in the error toast itself, in more precise words. */
  readonly quietMessages?: readonly string[] | undefined;
}

/**
 * A dialog's request alert, present from the first render. With `errorMessages` its room is kept
 * (design-system.md, «Layout stability»); without it, empty, it takes no room. Each new message
 * is also said by the error toast, in the middle of the window.
 */
export function RequestAlert({ error, errorMessages, className = '', quietMessages = [] }: RequestAlertProps) {
  useErrorToast(error !== undefined && quietMessages.includes(error) ? undefined : error);
  const alertClasses = `${panelClasses('alert')} px-4 py-3`;

  if (errorMessages !== undefined) {
    return (
      <ReservedMessage
        role="alert"
        messages={errorMessages}
        message={error}
        messageClassName={`${alertClasses} self-stretch justify-self-stretch`}
        className={className}
      />
    );
  }
  return (
    <div role="alert" className={`empty:sr-only ${className}`}>
      {error !== undefined && <p className={alertClasses}>{error}</p>}
    </div>
  );
}
