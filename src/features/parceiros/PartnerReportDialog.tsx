import { useMutation } from '@tanstack/react-query';
import { type RefObject, useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import { FormDialog } from '../../components/FormDialog';
import { TextAreaField } from '../../components/TextAreaField';
import { useToast } from '../../components/toastContext';
import { reportFirstInvalid, useFieldAlert } from '../../components/useFieldAlert';
import { partnersApi } from './api/partnersApi';
import { reportText } from './partnerText';
import { partnerFailureMessage, partnerFailureTexts, partnerLimits, partnerTextError, partnerTextMessages } from './api/partnersContract';

const failureMessages: readonly string[] = Object.values(partnerFailureTexts);

/** Every error the text can show (`partnerTextError('reason', …)`): its room is kept from the start. */
const reasonMessages: readonly string[] = [partnerTextMessages.empty, partnerTextMessages.long(partnerLimits.reason.max), partnerTextMessages.character];


/**
 * «Reportar um problema com o parceiro» (spec, «Reports»): a short text, 1 to 500 characters,
 * that reaches the moderation; a repeat while one is open changes nothing. Sent, the dialog closes
 * and a toast thanks the member; a failure stays in the dialog with the text kept.
 */
export function PartnerReportDialog({
  partnerId,
  partnerName,
  onClose,
  returnFocusRef,
}: {
  readonly partnerId: string;
  readonly partnerName: string;
  readonly onClose: () => void;
  readonly returnFocusRef?: RefObject<HTMLElement | null>;
}) {
  const showToast = useToast();
  const introId = useId();
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const [fieldError, setFieldError] = useState<string | undefined>(undefined);
  const fieldAlert = useFieldAlert();

  const report = useMutation({
    mutationFn: (text: string) => partnersApi.report(partnerId, text),
    onSuccess: () => {
      onClose();
      showToast('Problema reportado. Obrigado por avisar.');
    },
  });

  return (
    <FormDialog
      title="Reportar um problema com o parceiro"
      describedBy={introId}
      submitLabel="Enviar"
      pendingLabel="Enviando…"
      pending={report.isPending}
      error={report.isError ? partnerFailureMessage(report.error) : undefined}
      errorMessages={failureMessages}
      fieldAlert={fieldAlert.text}
      initialFocusRef={fieldRef}
      returnFocusRef={returnFocusRef}
      onCancel={onClose}
      onSubmit={(form) => {
        const value = form.get('text');
        const text = reportText(typeof value === 'string' ? value : '');
        const refused = partnerTextError('reason', text);

        report.reset();
        flushSync(() => {
          setFieldError(refused);
          fieldAlert.clear();
        });
        if (!reportFirstInvalid([{ input: fieldRef.current, error: refused }], fieldAlert.announceLater)) {
          report.mutate(text);
        }
      }}
    >
      <p id={introId}>
        Conte o que deu errado com {partnerName}: um cupom que não funciona, um link quebrado. A moderação do OG Lab lê cada relato.
      </p>
      <TextAreaField need="required"
        ref={fieldRef}
        label="O que aconteceu?"
        name="text"
        maxLength={partnerLimits.reason.max}
        error={fieldError}
        errorMessages={reasonMessages}
        sizeClassName="min-h-32"
      />
    </FormDialog>
  );
}
