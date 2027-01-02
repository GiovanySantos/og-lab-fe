import { useMutation } from '@tanstack/react-query';
import { type SubmitEvent, useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import { Button } from '../../components/Button';
import { FormFailure } from '../../components/FormFailure';
import { TextField } from '../../components/TextField';
import { reportFirstInvalid, useFieldAlert } from '../../components/useFieldAlert';
import type { SecondFactorFailure, SecondFactorResult } from '../auth/authClient';
import { useSession } from '../auth/useSession';
import type { SecondFactorDevice } from './api/secondFactorContract';
import { readCode } from './secondFactorText';

export const codeLabel = 'Código de 6 dígitos';
export const codeHint = 'O número que o app autenticador mostra para OG Lab. Ele muda a cada 30 segundos.';
export const codeFormatMessage = 'Digite os 6 números do código.';

const failureMessages: Readonly<Record<SecondFactorFailure, string>> = {
  codeInvalid: 'Código incorreto ou vencido. Confira o app autenticador e digite o código que aparece agora.',
  rateLimited: 'Muitas tentativas seguidas. Aguarde alguns minutos e tente de novo.',
  unavailable: 'Não foi possível confirmar o código agora. Tente de novo em instantes.',
};

interface CodeFormProps {
  /** The devices that may answer: one, or a choice among them. Never empty. */
  readonly devices: readonly SecondFactorDevice[];
  /** Called once the session holds the confirmed code. */
  readonly onConfirmed: () => void;
  readonly submitLabel?: string;
  /** Full width buttons, as on the sign-in panel. */
  readonly wide?: boolean;
  readonly className?: string;
}

/**
 * «Código de 6 dígitos» and «Confirmar» (second factor v1, `POST /session/second-factor`): the
 * sign-in step, the gate of «Gestão» and «Dados», the new device's confirmation and the
 * confirmations a password change or a removal asks for. With more than one device the person
 * chooses which one answers. The field asks the phone for its numeric keyboard and lets the
 * system offer the code (`one-time-code`).
 */
export function CodeForm({ devices, onConfirmed, submitLabel = 'Confirmar', wide = false, className = '' }: CodeFormProps) {
  const { confirmSecondFactor } = useSession();
  const legendId = useId();
  const codeRef = useRef<HTMLInputElement>(null);
  const [deviceId, setDeviceId] = useState(devices[0]?.id ?? '');
  const [error, setError] = useState<string | undefined>(undefined);
  const fieldAlert = useFieldAlert();

  const mutation = useMutation({
    mutationFn: (code: string): Promise<SecondFactorResult> => confirmSecondFactor(deviceId, code),
    onSuccess: (result) => {
      if (result.ok) {
        onConfirmed();
      } else if (result.failure === 'codeInvalid' && codeRef.current !== null) {
        codeRef.current.value = '';
        codeRef.current.focus();
      }
    },
    gcTime: 0,
    networkMode: 'always',
  });

  const failure = mutation.data?.ok === false ? mutation.data.failure : null;

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (mutation.isPending) {
      return;
    }

    const typed = new FormData(event.currentTarget).get('code');
    const code = readCode(typeof typed === 'string' ? typed : '');
    const nextError = code === null ? codeFormatMessage : undefined;

    mutation.reset();
    flushSync(() => {
      setError(nextError);
      fieldAlert.clear();
    });
    if (code === null) {
      reportFirstInvalid([{ input: codeRef.current, error: nextError }], fieldAlert.announceLater);
      return;
    }
    mutation.mutate(code);
  };

  return (
    <form method="post" noValidate onSubmit={handleSubmit} className={`flex flex-col gap-4 ${className}`}>
      <p role="alert" className="sr-only">
        {fieldAlert.text}
      </p>
      {failure !== null && <FormFailure message={failureMessages[failure]} />}
      {devices.length > 1 && (
        <fieldset aria-labelledby={legendId} className="flex flex-col gap-1">
          <legend id={legendId} className="font-semibold">
            Aparelho
          </legend>
          {devices.map((device) => (
            <label key={device.id} className="flex min-h-11 cursor-pointer items-center gap-3">
              <input
                type="radio"
                name="device"
                value={device.id}
                checked={deviceId === device.id}
                onChange={() => {
                  setDeviceId(device.id);
                }}
                className="size-5 accent-success-green"
              />
              {device.name}
            </label>
          ))}
        </fieldset>
      )}
      <TextField need="required"
        ref={codeRef}
        label={codeLabel}
        name="code"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={7}
        hint={codeHint}
        error={error}
      />
      <Button type="submit" className={wide ? 'w-full' : 'self-start'}>
        {mutation.isPending ? 'Confirmando…' : submitLabel}
      </Button>
    </form>
  );
}
