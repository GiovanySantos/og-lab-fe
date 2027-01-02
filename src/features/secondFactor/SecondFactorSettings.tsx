import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type RefObject, useRef, useState } from 'react';

import { Button } from '../../components/Button';
import { RequestAlert } from '../../components/ConfirmDialog';
import { Dialog } from '../../components/Dialog';
import { Panel } from '../../components/Panel';
import { StatusBadge } from '../../components/StatusBadge';
import { useLiveText } from '../../components/useLiveText';
import { useSession } from '../auth/useSession';
import { secondFactorApi, secondFactorKeys, useSecondFactorStatus } from './api/secondFactorApi';
import {
  type SecondFactorDevice,
  type SecondFactorStatus,
  isSecondFactorRefusal,
  maxDevices,
} from './api/secondFactorContract';
import { CodeForm } from './CodeForm';
import { EnrollFlow } from './EnrollFlow';
import { formatDeviceDate, secondFactorFailureMessage, secondFactorIntro } from './secondFactorText';

const rowText = 'Além da senha, um código de 6 dígitos do app autenticador protege a sua conta de admin.';
const removedMessage = 'Aparelho removido.';
const enabledMessage = 'Pronto. A verificação em duas etapas está ligada.';
const addedMessage = 'Pronto. O aparelho foi cadastrado.';

/**
 * «Verificação em duas etapas» in «Perfil», for admins only (second factor v1): a row under the
 * password with the state and «Ativar» or «Gerenciar», which open the dialog with the devices.
 * Anyone else sees nothing and sends no request.
 */
export function SecondFactorSettings({ className = '' }: { readonly className?: string }) {
  const { state } = useSession();
  const isAdmin = state.status === 'signedIn' && state.user.isAdmin;
  const status = useSecondFactorStatus(isAdmin);
  const openerRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const done = useLiveText();

  if (!isAdmin) {
    return null;
  }

  const on = (status.data?.devices.length ?? 0) > 0;

  return (
    <div className={className}>
      <div className="flex basis-full flex-wrap items-center gap-2">
        <span className="font-semibold">Verificação em duas etapas</span>
        {status.data !== undefined && (
          <StatusBadge tone={on ? 'standard' : 'muted'}>{on ? 'Ligada' : 'Desligada'}</StatusBadge>
        )}
      </div>
      <p className="min-w-48 flex-1 text-sm">{rowText}</p>
      {status.isError ? (
        <p role="alert" className="text-sm">
          Não foi possível carregar a verificação em duas etapas agora.
        </p>
      ) : (
        <Button
          ref={openerRef}
          variant={on ? 'secondary' : 'primary'}
          unavailable={status.data === undefined}
          onClick={() => {
            if (status.data !== undefined) {
              done.clear();
              setOpen(true);
            }
          }}
        >
          {on ? 'Gerenciar' : 'Ativar'}
        </Button>
      )}
      <p role="status" className="basis-full text-sm empty:sr-only">
        {done.text}
      </p>
      {open && status.data !== undefined && (
        <SecondFactorDialog
          status={status.data}
          returnFocusRef={openerRef}
          onClose={(message) => {
            setOpen(false);
            if (message !== null) {
              done.announce(message);
            }
          }}
        />
      )}
    </div>
  );
}

type View = { readonly kind: 'overview' } | { readonly kind: 'enroll' } | { readonly kind: 'remove'; readonly device: SecondFactorDevice };

interface SecondFactorDialogProps {
  readonly status: SecondFactorStatus;
  readonly returnFocusRef: RefObject<HTMLButtonElement | null>;
  /** With the message to announce under the row, or `null` when nothing changed. */
  readonly onClose: (message: string | null) => void;
}

/**
 * The devices, the warning to add a backup one, «Adicionar aparelho reserva» and «Remover», in
 * one dialog whose body changes place: the registration and a removal happen inside it.
 */
export function SecondFactorDialog({ status, returnFocusRef, onClose }: SecondFactorDialogProps) {
  const queryClient = useQueryClient();
  const [view, setView] = useState<View>(status.devices.length === 0 ? { kind: 'enroll' } : { kind: 'overview' });
  const [changed, setChanged] = useState<string | null>(null);
  // Whether this dialog turns the second factor on: fixed when it opens, so a read of the status
  // that lands during the registration (and already lists the new device) does not change it.
  const [turningOn] = useState(status.devices.length === 0);
  const devices = status.devices;

  const finish = (message: string) => {
    void queryClient.invalidateQueries({ queryKey: secondFactorKeys.status });
    setChanged(message);
    setView({ kind: 'overview' });
  };

  const close = () => {
    onClose(changed);
  };

  return (
    <Dialog title="Verificação em duas etapas" size="md" onDismiss={close} returnFocusRef={returnFocusRef}>
      {view.kind === 'enroll' ? (
        <EnrollFlow
          devices={devices}
          onDone={() => {
            if (turningOn) {
              onClose(enabledMessage);
            } else {
              finish(addedMessage);
            }
          }}
          onCancel={() => {
            if (turningOn) {
              close();
            } else {
              setView({ kind: 'overview' });
            }
          }}
        />
      ) : view.kind === 'remove' ? (
        <RemoveDevice
          device={view.device}
          devices={devices}
          onRemoved={() => {
            finish(removedMessage);
          }}
          onCancel={() => {
            setView({ kind: 'overview' });
          }}
        />
      ) : (
        <Overview
          devices={devices}
          changed={changed}
          onAdd={() => {
            setView({ kind: 'enroll' });
          }}
          onRemove={(device) => {
            setView({ kind: 'remove', device });
          }}
          onClose={close}
        />
      )}
    </Dialog>
  );
}

interface OverviewProps {
  readonly devices: readonly SecondFactorDevice[];
  readonly changed: string | null;
  readonly onAdd: () => void;
  readonly onRemove: (device: SecondFactorDevice) => void;
  readonly onClose: () => void;
}

function Overview({ devices, changed, onAdd, onRemove, onClose }: OverviewProps) {
  const single = devices.length === 1;

  return (
    <div className="mt-4 flex flex-col gap-4">
      <p>{secondFactorIntro}</p>
      <p role="status" className="empty:sr-only">
        {changed ?? ''}
      </p>
      <ul aria-label="Aparelhos" className="flex flex-col gap-2">
        {devices.map((device) => (
          <li
            key={device.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-plant-black/40 px-4 py-3"
          >
            <span>
              <span className="font-semibold">{device.name}</span>
              <span className="block text-sm text-green-gray">Cadastrado em {formatDeviceDate(device.createdAt)}</span>
            </span>
            {!single && (
              <Button
                variant="secondary"
                aria-label={`Remover ${device.name}`}
                onClick={() => {
                  onRemove(device);
                }}
              >
                Remover
              </Button>
            )}
          </li>
        ))}
      </ul>
      {single ? (
        <Panel tone="alert">
          <p className="font-semibold">Cadastre um aparelho reserva.</p>
          <p className="mt-1 text-sm">
            Se você perder o aparelho, é o reserva que devolve o seu acesso. Pode ser outro celular, um tablet ou um gerenciador de
            senhas com autenticador.
          </p>
        </Panel>
      ) : (
        <p className="text-sm text-green-gray">
          Para remover um aparelho, o OG Lab pede um código de um aparelho cadastrado. Sempre fica pelo menos um.
        </p>
      )}
      <div className="flex flex-wrap gap-2.5">
        {devices.length < maxDevices && (
          <Button variant={single ? 'primary' : 'secondary'} onClick={onAdd}>
            Adicionar aparelho reserva
          </Button>
        )}
        <Button variant="secondary" onClick={onClose}>
          Fechar
        </Button>
      </div>
    </div>
  );
}

interface RemoveDeviceProps {
  readonly device: SecondFactorDevice;
  readonly devices: readonly SecondFactorDevice[];
  readonly onRemoved: () => void;
  readonly onCancel: () => void;
}

/**
 * «Remover»: asks the server first; a session whose code is older than 5 minutes confirms a new
 * one (`recent-code-required.json`), and the removal runs again by itself.
 */
function RemoveDevice({ device, devices, onRemoved, onCancel }: RemoveDeviceProps) {
  const [needsCode, setNeedsCode] = useState(false);
  const mutation = useMutation({
    mutationFn: () => secondFactorApi.removeOwn(device.id),
    onSuccess: onRemoved,
    onError: (error) => {
      if (isSecondFactorRefusal(error, 'recentCodeRequired')) {
        setNeedsCode(true);
      }
    },
    gcTime: 0,
  });

  if (needsCode) {
    return (
      <div className="mt-4 flex flex-col gap-4">
        <p>Para remover «{device.name}», confirme que é você com um código de um aparelho cadastrado.</p>
        <CodeForm
          devices={devices}
          onConfirmed={() => {
            setNeedsCode(false);
            mutation.mutate();
          }}
        />
        <Button variant="secondary" className="self-start" onClick={onCancel}>
          Cancelar
        </Button>
      </div>
    );
  }

  const failure =
    mutation.isError && !isSecondFactorRefusal(mutation.error, 'recentCodeRequired') ? secondFactorFailureMessage(mutation.error) : undefined;

  return (
    <div className="mt-4 flex flex-col gap-4">
      <p>
        Remover «{device.name}»? Ele deixa de gerar códigos para o OG Lab. Os outros aparelhos continuam valendo.
      </p>
      <RequestAlert error={failure} />
      <div className="flex flex-wrap gap-2.5">
        <Button
          variant="danger"
          onClick={() => {
            if (!mutation.isPending) {
              mutation.mutate();
            }
          }}
        >
          {mutation.isPending ? 'Removendo…' : 'Remover aparelho'}
        </Button>
        <Button variant="secondary" onClick={onCancel}>
          Cancelar
        </Button>
      </div>
    </div>
  );
}
