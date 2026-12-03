import { type ReactNode, type RefObject, useId, useRef } from 'react';

import { Button } from './Button';
import { Dialog } from './Dialog';
import { Panel } from './Panel';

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
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
  readonly returnFocusRef?: RefObject<HTMLElement | null> | undefined;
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
  onConfirm,
  onCancel,
  returnFocusRef,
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
    >
      <p id={messageId} className="mt-4">
        {message}
      </p>
      {children}
      <div role="alert">
        {error !== undefined && (
          <Panel tone="alert" className="mt-4">
            <p>{error}</p>
          </Panel>
        )}
      </div>
      <div className="mt-6 flex flex-wrap gap-3">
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
      </div>
    </Dialog>
  );
}
