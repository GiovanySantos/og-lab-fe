import { useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import { CheckboxField } from '../../../components/CheckboxField';
import { FormDialog } from '../../../components/FormDialog';
import { ProgressBar } from '../../../components/ProgressBar';
import { TextField } from '../../../components/TextField';
import { reportFirstInvalid, useFieldAlert } from '../../../components/useFieldAlert';
import { readText } from '../inputRules';
import { useDecideMediaSpace } from '../../media/api/mediaApi';
import { type MediaSpace, spaceFailureMessage, spaceFailureMessages } from '../../media/api/mediaContract';
import {
  ceilingErrorMessages,
  ceilingFieldValue,
  ceilingHint,
  decisionLine,
  envLabel,
  readCeiling,
  spacePercent,
  spaceSavedMessage,
  usageLine,
} from './mediaSpaceText';

interface MediaSpaceDialogProps {
  readonly space: MediaSpace;
  readonly onDone: (status: string) => void;
  readonly onCancel: () => void;
}

/**
 * «Espaço de imagens e vídeos» (media v1, reading 8): the space in use against the ceiling, what
 * the free tier holds, a new ceiling in GB and whether to keep new uploads paused, and the last
 * decision. The ceiling is checked here (1 to 100 GB, a comma or a dot for decimals) and sent in
 * whole bytes; a decision that would leave the uploads paused without holding them is refused by
 * the server and said in the dialog, which stays open. «Liberar envios» while paused and not
 * kept paused, «Salvar» otherwise.
 */
export function MediaSpaceDialog({ space, onDone, onCancel }: MediaSpaceDialogProps) {
  const usageId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [fieldError, setFieldError] = useState<string | undefined>(undefined);
  const [held, setHeld] = useState(space.held);
  const fieldAlert = useFieldAlert();
  const mutation = useDecideMediaSpace();
  const percent = spacePercent(space);

  const submit = (form: FormData) => {
    const read = readCeiling(readText(form, 'ceiling'));
    const error = 'error' in read ? read.error : undefined;

    mutation.reset();
    flushSync(() => {
      setFieldError(error);
      fieldAlert.clear();
    });
    if ('error' in read) {
      reportFirstInvalid([{ input: inputRef.current, error: read.error }], fieldAlert.announceLater);
      return;
    }
    mutation.mutate(
      { ceilingBytes: read.bytes, held },
      {
        onSuccess: () => {
          onDone(spaceSavedMessage);
        },
      },
    );
  };

  return (
    <FormDialog
      title="Espaço de imagens e vídeos"
      describedBy={usageId}
      submitLabel={space.state === 'paused' && !held ? 'Liberar envios' : 'Salvar'}
      pendingLabel="Salvando…"
      pending={mutation.isPending}
      error={mutation.isError ? spaceFailureMessage(mutation.error) : undefined}
      errorMessages={spaceFailureMessages}
      fieldAlert={fieldAlert.text}
      onSubmit={submit}
      onCancel={onCancel}
      initialFocusRef={inputRef}
    >
      <div className="flex flex-col gap-3">
        <p id={usageId} className="font-semibold">
          {usageLine(space)} ({String(percent)}%)
        </p>
        <ProgressBar label={`Espaço usado: ${envLabel(space.env)}, na decisão`} percent={Math.min(100, percent)} />
        <p className="text-sm">
          O plano grátis da Cloudflare guarda 10 GB por mês, somando produção (teto de 9 GB) e beta (1 GB). Acima disso,
          cada GB custa cerca de US$ 0,015 por mês.
        </p>
      </div>
      <TextField need="required"
        ref={inputRef}
        label="Novo teto (GB)"
        name="ceiling"
        inputMode="decimal"
        autoComplete="off"
        defaultValue={ceilingFieldValue(space.ceilingBytes)}
        hint={ceilingHint(space.env)}
        error={fieldError}
        errorMessages={ceilingErrorMessages}
      />
      <div className="flex flex-col gap-1">
        <CheckboxField
          label="Manter novos envios pausados"
          name="held"
          checked={held}
          onChange={(event) => {
            setHeld(event.currentTarget.checked);
          }}
        />
        <p className="text-sm text-green-gray">{decisionLine(space.lastDecision)}</p>
      </div>
    </FormDialog>
  );
}
