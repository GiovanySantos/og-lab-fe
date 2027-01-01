import { useMutation } from '@tanstack/react-query';
import { type SubmitEvent, useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import { Button } from '../../components/Button';
import { RequestAlert } from '../../components/ConfirmDialog';
import { TextField } from '../../components/TextField';
import { reportFirstInvalid, useFieldAlert } from '../../components/useFieldAlert';
import { secondFactorApi } from './api/secondFactorApi';
import { type SecondFactorDevice, type SecondFactorEnrollment, isSecondFactorRefusal } from './api/secondFactorContract';
import { CodeForm } from './CodeForm';
import { groupSecret, secondFactorFailureMessage } from './secondFactorText';

export const deviceNameLabel = 'Nome do aparelho';
const deviceNameHint = 'Para você reconhecer depois, como «Celular» ou «Tablet».';
const deviceNameMessage = 'Dê um nome de até 32 caracteres ao aparelho.';

interface EnrollFlowProps {
  /** The account's devices now: a first one is «Celular», another «Aparelho reserva». */
  readonly devices: readonly SecondFactorDevice[];
  /** Once the new device's code is confirmed. */
  readonly onDone: () => void;
  readonly onCancel: () => void;
}

/**
 * Registering a device (second factor v1): its name, then the QR code with the key to type by
 * hand and the first code, which confirms it. An account that already has a device and has not
 * confirmed a code in this session confirms one first (`code-required.json`). The key and the
 * QR code live only in this component's state, never in the query cache.
 */
export function EnrollFlow({ devices, onDone, onCancel }: EnrollFlowProps) {
  const nameRef = useRef<HTMLInputElement>(null);
  const stepsId = useId();
  const [nameError, setNameError] = useState<string | undefined>(undefined);
  const [enrollment, setEnrollment] = useState<SecondFactorEnrollment | null>(null);
  const [name, setName] = useState('');
  const [needsCode, setNeedsCode] = useState(false);
  const fieldAlert = useFieldAlert();

  const mutation = useMutation({
    mutationFn: (deviceName: string) => secondFactorApi.enroll(deviceName),
    onSuccess: (started) => {
      setEnrollment(started);
    },
    onError: (error) => {
      if (isSecondFactorRefusal(error, 'codeRequired')) {
        setNeedsCode(true);
      }
    },
    gcTime: 0,
  });

  if (needsCode) {
    return (
      <div className="mt-4 flex flex-col gap-4">
        <p>Antes de adicionar outro aparelho, confirme que é você com um código de um aparelho já cadastrado.</p>
        <CodeForm
          devices={devices}
          onConfirmed={() => {
            // The session now holds the code: the registration runs again by itself.
            setNeedsCode(false);
            mutation.mutate(name);
          }}
        />
        <Button variant="secondary" className="self-start" onClick={onCancel}>
          Cancelar
        </Button>
      </div>
    );
  }

  if (enrollment !== null) {
    return (
      <div className="mt-4 flex flex-col gap-4">
        <ol id={stepsId} className="flex list-decimal flex-col gap-3 pl-5">
          <li>Abra um app autenticador, como Google Authenticator, Microsoft Authenticator, 1Password ou Aegis.</li>
          <li>
            Escaneie o QR code.
            <div className="mt-3 flex flex-col items-center gap-3 sm:flex-row sm:items-start sm:gap-5">
              <img
                src={enrollment.qrCode}
                alt="QR code para o app autenticador"
                width={176}
                height={176}
                className="size-44 rounded-xl bg-off-white p-2"
              />
              <div className="text-sm">
                <p>Não consegue escanear? Digite esta chave no app:</p>
                <p className="mt-1 font-mono text-base tracking-wider break-all">{groupSecret(enrollment.secret)}</p>
                <p className="mt-2 text-green-gray">A chave só aparece agora. Não mande para ninguém.</p>
              </div>
            </div>
          </li>
          <li>Digite o código que o app mostra para confirmar «{name}».</li>
        </ol>
        <CodeForm
          devices={[{ id: enrollment.factorId, name, createdAt: '' }]}
          submitLabel="Ativar"
          onConfirmed={onDone}
        />
        <Button variant="secondary" className="self-start" onClick={onCancel}>
          Cancelar
        </Button>
      </div>
    );
  }

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (mutation.isPending) {
      return;
    }

    const typed = new FormData(event.currentTarget).get('deviceName');
    const chosen = (typeof typed === 'string' ? typed : '').normalize('NFC').trim();
    const error = chosen.length >= 1 && chosen.length <= 32 && !/[\p{Cc}\p{Cf}]/u.test(chosen) ? undefined : deviceNameMessage;

    mutation.reset();
    flushSync(() => {
      setNameError(error);
      fieldAlert.clear();
    });
    if (reportFirstInvalid([{ input: nameRef.current, error }], fieldAlert.announceLater)) {
      return;
    }
    setName(chosen);
    mutation.mutate(chosen);
  };

  const failure = mutation.isError && !isSecondFactorRefusal(mutation.error, 'codeRequired') ? secondFactorFailureMessage(mutation.error) : undefined;

  return (
    <form method="post" noValidate onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4">
      <p role="alert" className="sr-only">
        {fieldAlert.text}
      </p>
      <TextField need="required"
        ref={nameRef}
        label={deviceNameLabel}
        name="deviceName"
        defaultValue={devices.length === 0 ? 'Celular' : 'Aparelho reserva'}
        autoComplete="off"
        hint={deviceNameHint}
        error={nameError}
      />
      <RequestAlert error={failure} />
      <div className="flex flex-wrap gap-2.5">
        <Button type="submit">{mutation.isPending ? 'Preparando…' : 'Continuar'}</Button>
        <Button variant="secondary" onClick={onCancel}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
