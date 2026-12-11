import { type ReactNode, type RefObject, type SubmitEvent, useRef, useState } from 'react';

import { Button } from './Button';
import { RequestAlert } from './ConfirmDialog';
import { Dialog, type DialogSize } from './Dialog';

interface FormDialogProps {
  readonly title: string;
  readonly describedBy?: string | undefined;
  readonly submitLabel: string;
  /** The submit button's label while the request runs, such as «Salvando…». */
  readonly pendingLabel: string;
  readonly cancelLabel?: string;
  readonly pending?: boolean;
  /** A refusal or failure of the request, in pt-BR. */
  readonly error?: string | undefined;
  /** Every refusal or failure `error` can be; with it, the alert's room is kept from the first render. */
  readonly errorMessages?: readonly string[] | undefined;
  /** `useFieldAlert`'s text: a field's error when that field already has focus. */
  readonly fieldAlert?: string;
  readonly onSubmit: (form: FormData) => void;
  readonly onCancel: () => void;
  /** The first field, usually: it takes focus when the dialog opens. */
  readonly initialFocusRef?: RefObject<HTMLElement | null> | undefined;
  readonly returnFocusRef?: RefObject<HTMLElement | null> | undefined;
  /** `Dialog`'s width. */
  readonly size?: DialogSize | undefined;
  /** The fields; their own errors use `TextField`'s `error`. */
  readonly children: ReactNode;
}

/**
 * A small form on the kit's `Dialog` («Editar nome», «Novo cargo»…): the fields, the
 * request's alert, then the submit button and «Cancelar». Like `ConfirmDialog`, the submit
 * button keeps its place and reads `pendingLabel` while the request runs, when a second submit,
 * «Cancelar» and Escape do nothing. A screen reader reads the button's new label only where it
 * has focus, so a submit from a field (Enter) also says `pendingLabel` in a status region, as
 * the login form does. Browser validation stays off (`noValidate`): the parent checks the
 * fields and moves focus to the first invalid one.
 */
export function FormDialog({
  title,
  describedBy,
  submitLabel,
  pendingLabel,
  cancelLabel = 'Cancelar',
  pending = false,
  error,
  errorMessages,
  fieldAlert = '',
  onSubmit,
  onCancel,
  initialFocusRef,
  returnFocusRef,
  size,
  children,
}: FormDialogProps) {
  const submitRef = useRef<HTMLButtonElement>(null);
  const [sentFromField, setSentFromField] = useState(false);

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!pending) {
      setSentFromField(document.activeElement !== submitRef.current);
      onSubmit(new FormData(event.currentTarget));
    }
  };

  return (
    <Dialog
      title={title}
      describedBy={describedBy}
      onDismiss={onCancel}
      busy={pending}
      initialFocusRef={initialFocusRef}
      returnFocusRef={returnFocusRef}
      size={size}
      onSubmit={handleSubmit}
      footer={
        <>
          <Button ref={submitRef} type="submit">
            {pending ? pendingLabel : submitLabel}
          </Button>
          <Button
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
      <div className="mt-4 flex flex-col gap-6">
        <p role="alert" className="sr-only">
          {fieldAlert}
        </p>
        <p role="status" className="sr-only">
          {pending && sentFromField ? pendingLabel : ''}
        </p>
        {children}
        <RequestAlert error={error} errorMessages={errorMessages} />
      </div>
    </Dialog>
  );
}
