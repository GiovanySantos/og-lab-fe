import { Button } from '../../components/Button';
import { ErrorMessage } from '../../components/QueryStates';
import { useSecondFactorStatus } from './api/secondFactorApi';
import { CodeForm } from './CodeForm';

interface SecondFactorConfirmProps {
  /** Why the code is asked, such as «… para salvar a nova senha.». */
  readonly message: string;
  /** Once the session holds the confirmed code: the action that asked runs again. */
  readonly onConfirmed: () => void;
  /** With it, a «Cancelar» under the code, as in a dialog. */
  readonly onCancel?: () => void;
  readonly wide?: boolean;
  readonly className?: string;
}

/**
 * A code asked in the middle of an action (`code-required.json` on a password change): the
 * reason, then the code of one of the account's devices, read from `GET /admin/second-factor`.
 */
export function SecondFactorConfirm({ message, onConfirmed, onCancel, wide = false, className = '' }: SecondFactorConfirmProps) {
  const status = useSecondFactorStatus();

  return (
    <div className={`flex flex-col gap-4 ${className}`}>
      <p>{message}</p>
      {status.isPending ? (
        <p role="status" className="text-green-gray">
          Carregando…
        </p>
      ) : status.data === undefined || status.data.devices.length === 0 ? (
        <ErrorMessage
          onRetry={() => {
            void status.refetch();
          }}
        >
          Não foi possível carregar os seus aparelhos agora.
        </ErrorMessage>
      ) : (
        <CodeForm devices={status.data.devices} onConfirmed={onConfirmed} wide={wide} />
      )}
      {onCancel !== undefined && (
        <Button variant="secondary" className={wide ? 'w-full' : 'self-start'} onClick={onCancel}>
          Cancelar
        </Button>
      )}
    </div>
  );
}
