import { useState } from 'react';
import { Navigate } from 'react-router';

import { Button } from '../../components/Button';
import { PageTitle } from '../../components/PageTitle';
import { RestoringStatus } from '../auth/AuthLayout';
import { SignOutButton } from '../auth/SignOutButton';
import { useSecondFactorStatus } from './api/secondFactorApi';
import { CodeForm } from './CodeForm';
import { LostAccessHelp } from './LostAccessHelp';

interface SignInSecondFactorProps {
  /** Where the sign-in goes once the code is confirmed, or at once when none is asked. */
  readonly target: string;
}

/**
 * The step after the password for an admin with a device (second factor v1): «Confirme que é
 * você» and the code, or «Sem acesso ao autenticador» with the ways back and «Sair». An admin
 * with no device, or a status that cannot be read, goes on at once: «Gestão» and «Dados» ask
 * again behind their own gate, and the API decides on every request.
 */
export function SignInSecondFactor({ target }: SignInSecondFactorProps) {
  const status = useSecondFactorStatus();
  const [lost, setLost] = useState(false);
  const [confirmed, setConfirmed] = useState(false);

  if (status.isPending) {
    return <RestoringStatus place="login" />;
  }
  if (confirmed || status.data?.codeRequired !== true) {
    return <Navigate to={target} replace />;
  }
  if (lost) {
    return (
      <>
        <PageTitle className="mt-4" focusKey="perdi">
          Sem acesso ao autenticador
        </PageTitle>
        <LostAccessHelp className="mt-3" />
        <div className="mt-6 flex flex-col gap-3">
          <Button
            className="w-full"
            onClick={() => {
              setLost(false);
            }}
          >
            Voltar
          </Button>
          <SignOutButton />
        </div>
      </>
    );
  }
  return (
    <>
      <PageTitle className="mt-4" focusKey="codigo">
        Confirme que é você
      </PageTitle>
      <p className="mt-3">Digite o código de 6 dígitos do app autenticador do seu aparelho.</p>
      <CodeForm
        className="mt-6"
        wide
        devices={status.data.devices}
        onConfirmed={() => {
          setConfirmed(true);
        }}
      />
      <Button
        variant="secondary"
        className="mt-4 w-full"
        onClick={() => {
          setLost(true);
        }}
      >
        Perdi acesso aos meus aparelhos
      </Button>
    </>
  );
}
