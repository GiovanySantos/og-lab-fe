import { useMutation } from '@tanstack/react-query';
import { useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import { CheckboxField } from '../../../components/CheckboxField';
import { ConfirmDialog } from '../../../components/ConfirmDialog';
import { FormDialog } from '../../../components/FormDialog';
import { TextAreaField } from '../../../components/TextAreaField';
import { reportFirstInvalid, useFieldAlert } from '../../../components/useFieldAlert';
import { reportRemoval, suspendedMessage } from './reportFormat';
import { reportsApi } from './reportsApi';
import {
  type MessageReportEntry,
  type PartnerReportEntry,
  type SuspensionDuration,
  isReportRefusal,
  reasonError,
  reasonLineBreakMessage,
  reasonMax,
  reasonMessages,
  reportFailureMessage,
  reportFailureMessages,
} from './reportsContract';

interface ReportDialogProps<Entry = MessageReportEntry> {
  readonly entry: Entry;
  readonly onCancel: () => void;
  /** After the server closed the reports, with the toast to show. */
  readonly onDone: (message: string) => void;
  /** A refusal that means the report is gone: the queue reads again. */
  readonly onGone: () => void;
}

/**
 * «Excluir mensagem?» for a diary message, which leaves for good; «Remover mensagem?» or «Remover
 * discussão?» for a discussion's, which the moderation's removal keeps. Its reports close.
 */
export function DeleteReportedMessageDialog({ entry, onCancel, onDone, onGone }: ReportDialogProps) {
  const texts = reportRemoval(entry);
  const remove = useMutation({
    mutationFn: () => reportsApi.deleteMessage(entry.messageId),
    onSuccess: () => {
      onDone(texts.done);
    },
    onError: (error) => {
      if (isReportRefusal(error, 'notFound')) {
        onGone();
      }
    },
  });

  return (
    <ConfirmDialog
      title={texts.question}
      message={texts.consequence}
      confirmLabel={texts.action}
      pendingLabel={texts.pending}
      tone="danger"
      pending={remove.isPending}
      error={remove.isError ? reportFailureMessage(remove.error) : undefined}
      errorMessages={reportFailureMessages}
      onConfirm={() => {
        remove.mutate();
      }}
      onCancel={onCancel}
    />
  );
}

const durations: readonly { readonly value: SuspensionDuration; readonly label: string }[] = [
  { value: '7d', label: '7 dias' },
  { value: '30d', label: '30 dias' },
  { value: 'none', label: 'Sem prazo' },
];

interface Suspension {
  readonly duration: SuspensionDuration;
  readonly reason: string;
  readonly deleteMessage: boolean;
}

/**
 * «Suspender @apelido» (docs/specs/diaries.md, «Reports and moderation»): 7 days, 30 days or no
 * end («Sem prazo», a ban), a required «Motivo» that is recorded, and «Excluir a mensagem
 * também» («Remover …» for a discussion's). The reports close; the message stays unless that box
 * is checked.
 */
export function SuspendDialog({ entry, onCancel, onDone, onGone }: ReportDialogProps) {
  const reasonRef = useRef<HTMLTextAreaElement>(null);
  const noteId = useId();
  const [reasonFieldError, setReasonFieldError] = useState<string | undefined>(undefined);
  const fieldAlert = useFieldAlert();
  const removal = reportRemoval(entry);

  const suspend = useMutation({
    mutationFn: (suspension: Suspension) =>
      reportsApi.suspend(entry.messageId, suspension.duration, suspension.reason, suspension.deleteMessage),
    onSuccess: (_answer, suspension) => {
      onDone(suspendedMessage(entry.author.nickname, suspension.duration, suspension.deleteMessage ? removal.alsoDone : null));
    },
    onError: (error) => {
      if (isReportRefusal(error, 'notFound')) {
        onGone();
      }
    },
  });

  return (
    <FormDialog
      title={`Suspender @${entry.author.nickname}`}
      describedBy={noteId}
      submitLabel="Suspender"
      pendingLabel="Suspendendo…"
      pending={suspend.isPending}
      error={suspend.isError ? reportFailureMessage(suspend.error) : undefined}
      errorMessages={reportFailureMessages}
      fieldAlert={fieldAlert.text}
      onCancel={onCancel}
      onSubmit={(form) => {
        const reasonValue = form.get('reason');
        const reason = typeof reasonValue === 'string' ? reasonValue : '';
        const durationValue = form.get('duration');
        const duration = durations.find((item) => item.value === durationValue)?.value ?? '7d';
        const refused = reasonError(reason);

        suspend.reset();
        flushSync(() => {
          setReasonFieldError(refused);
          fieldAlert.clear();
        });
        if (!reportFirstInvalid([{ input: reasonRef.current, error: refused }], fieldAlert.announceLater)) {
          suspend.mutate({ duration, reason: reason.normalize('NFC').trim(), deleteMessage: form.get('deleteMessage') === 'on' });
        }
      }}
    >
      <p id={noteId} className="text-sm text-green-gray">
        A conta não entra mais e as sessões abertas terminam. O motivo fica registrado.
      </p>
      <fieldset className="flex min-w-0 flex-col">
        <legend className="mb-1 font-semibold">Por quanto tempo</legend>
        {/* The durations share a row when it fits (canvas M9), so the dialog fits a 720 px window. */}
        <div className="flex flex-wrap gap-x-5">
          {durations.map(({ value, label }) => (
            <label key={value} className="flex min-h-11 cursor-pointer items-center gap-3">
              <input
                type="radio"
                name="duration"
                value={value}
                defaultChecked={value === '7d'}
                className="size-5 shrink-0 cursor-pointer accent-success-green"
              />
              <span className="py-2">{label}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <TextAreaField need="required"
        ref={reasonRef}
        label="Motivo"
        name="reason"
        maxLength={reasonMax}
        error={reasonFieldError}
        errorMessages={reasonMessages}
        sizeClassName="min-h-24"
      />
      <CheckboxField label={removal.alsoLabel} name="deleteMessage" />
    </FormDialog>
  );
}

const pauseReasonMessages = [...reasonMessages, reasonLineBreakMessage] as const;

/**
 * «Pausar espaço» (contracts/diaries/v1/, readings chosen 17): the moderation's pause of a reported
 * partner space, with a required «Motivo» of one paragraph (1 to 500 characters) that its owner
 * sees, never who paused it. Members stop seeing the space and its reports close.
 */
export function PausePartnerDialog({ entry, onCancel, onDone, onGone }: ReportDialogProps<PartnerReportEntry>) {
  const reasonRef = useRef<HTMLTextAreaElement>(null);
  const noteId = useId();
  const [reasonFieldError, setReasonFieldError] = useState<string | undefined>(undefined);
  const fieldAlert = useFieldAlert();

  const pause = useMutation({
    mutationFn: (reason: string) => reportsApi.pause(entry.partner.id, reason),
    onSuccess: () => {
      onDone(`Espaço «${entry.partner.name}» pausado. As denúncias foram fechadas.`);
    },
    onError: (error) => {
      if (isReportRefusal(error, 'notFound')) {
        onGone();
      }
    },
  });

  return (
    <FormDialog
      title="Pausar espaço?"
      describedBy={noteId}
      submitLabel="Pausar espaço"
      pendingLabel="Pausando…"
      pending={pause.isPending}
      error={pause.isError ? reportFailureMessage(pause.error) : undefined}
      errorMessages={reportFailureMessages}
      fieldAlert={fieldAlert.text}
      initialFocusRef={reasonRef}
      onCancel={onCancel}
      onSubmit={(form) => {
        const reasonValue = form.get('reason');
        const reason = typeof reasonValue === 'string' ? reasonValue : '';
        const refused = /\n/u.test(reason.trim()) ? reasonLineBreakMessage : reasonError(reason);

        pause.reset();
        flushSync(() => {
          setReasonFieldError(refused);
          fieldAlert.clear();
        });
        if (!reportFirstInvalid([{ input: reasonRef.current, error: refused }], fieldAlert.announceLater)) {
          pause.mutate(reason.normalize('NFC').trim());
        }
      }}
    >
      <p id={noteId} className="text-sm text-green-gray">
        «{entry.partner.name}» some para os membros até a moderação reativá-lo, e as denúncias são fechadas. O responsável vê o motivo, nunca quem pausou.
      </p>
      <TextAreaField need="required"
        ref={reasonRef}
        label="Motivo"
        name="reason"
        maxLength={reasonMax}
        error={reasonFieldError}
        errorMessages={pauseReasonMessages}
        sizeClassName="min-h-24"
      />
    </FormDialog>
  );
}
