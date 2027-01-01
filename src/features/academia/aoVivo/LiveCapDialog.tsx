import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type RefObject, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import { FormDialog } from '../../../components/FormDialog';
import { TextField } from '../../../components/TextField';
import { useToast } from '../../../components/toastContext';
import { reportFirstInvalid, useFieldAlert } from '../../../components/useFieldAlert';
import { academyLiveApi, refreshLiveClasses } from './api/liveApi';
import { liveFailureMessage, liveFailureTexts, liveRules } from './api/liveContract';
import { overPrice, personHoursText } from './liveFormat';

/** The free tier of Realtime SFU in person-hours a month, the cap's first value (plan, «Trava do mês»). */
export const freeTierPersonHours = 720;

const capOff = `Escreva um número inteiro de ${String(liveRules.cap.min)} a ${personHoursText(liveRules.cap.max)}.`;

interface LiveCapDialogProps {
  /** The cap in force, in person-hours a month. */
  readonly cap: number;
  readonly onClose: () => void;
  readonly returnFocusRef?: RefObject<HTMLElement | null> | undefined;
}

/**
 * «Limite das aulas ao vivo», for the superadmin alone (contract, readings chosen 3 and 6): the
 * person-hours a month the classes may take before a new one waits for a release. Above the free
 * tier, the hint says about what a full month would cost.
 */
export function LiveCapDialog({ cap, onClose, returnFocusRef }: LiveCapDialogProps) {
  const queryClient = useQueryClient();
  const showToast = useToast();
  const fieldAlert = useFieldAlert();
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(String(cap));
  const [error, setError] = useState<string | undefined>(undefined);
  const save = useMutation({
    mutationFn: academyLiveApi.setCap,
    onSuccess: (month) => {
      refreshLiveClasses(queryClient);
      onClose();
      showToast(`Limite das aulas ao vivo: ${personHoursText(month.cap)} pessoas-hora por mês.`);
    },
  });
  const number = /^\d+$/.test(value.trim()) ? Number(value) : Number.NaN;
  const above = Number.isNaN(number) ? 0 : Math.max(0, number - freeTierPersonHours);

  return (
    <FormDialog
      title="Limite das aulas ao vivo"
      submitLabel="Salvar limite"
      pendingLabel="Salvando…"
      pending={save.isPending}
      error={save.isError ? liveFailureMessage(save.error) : undefined}
      errorMessages={Object.values(liveFailureTexts)}
      fieldAlert={fieldAlert.text}
      initialFocusRef={inputRef}
      returnFocusRef={returnFocusRef}
      onCancel={onClose}
      onSubmit={() => {
        const found = number >= liveRules.cap.min && number <= liveRules.cap.max ? undefined : capOff;

        save.reset();
        flushSync(() => {
          setError(found);
          fieldAlert.clear();
        });
        if (!reportFirstInvalid([{ input: inputRef.current, error: found }], fieldAlert.announceLater)) {
          save.mutate(number);
        }
      }}
    >
      <TextField need="required"
        ref={inputRef}
        label="Pessoas-hora por mês"
        name="cap"
        type="number"
        inputMode="numeric"
        min={liveRules.cap.min}
        max={liveRules.cap.max}
        step={1}
        value={value}
        onChange={(event) => {
          setValue(event.target.value);
        }}
        hint={
          above > 0
            ? `${personHoursText(above)} acima do plano grátis (${personHoursText(freeTierPersonHours)}): um mês cheio custaria cerca de R$ ${String(overPrice(above))}.`
            : `O plano grátis cobre ${personHoursText(freeTierPersonHours)} pessoas-hora por mês. Uma aula que passar do limite espera a sua liberação.`
        }
        error={error}
        errorMessages={[capOff]}
      />
    </FormDialog>
  );
}
