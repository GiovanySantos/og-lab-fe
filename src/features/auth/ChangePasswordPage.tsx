import { useId } from 'react';
import { Navigate, useSearchParams } from 'react-router';

import { PageTitle } from '../../components/PageTitle';
import { AuthLayout } from './AuthLayout';
import { ChangePasswordForm } from './ChangePasswordForm';
import { safeRedirect } from './safeRedirect';
import { SignOutButton } from './SignOutButton';
import { useSession } from './useSession';

/**
 * `/trocar-senha` (spec «Screens»): the forced change after a temporary password, or after a
 * reload that left «Definir senha» before the password was set, in the login
 * page's layout. It says which account the new password is for, in words and, for password
 * managers, in the form. While the change is pending the guard sends every private page here,
 * keeping `voltar`; once it is done the person goes on to `voltar`.
 */
export function ChangePasswordPage() {
  const { state } = useSession();
  const [searchParams] = useSearchParams();
  const introId = useId();
  const accountId = useId();

  if (state.status !== 'signedIn' || !state.user.mustChangePassword) {
    return <Navigate to={safeRedirect(searchParams.get('voltar'))} replace />;
  }

  return (
    <AuthLayout>
      <title>Trocar senha · OGLAB</title>
      <PageTitle className="mt-4" describedBy={`${introId} ${accountId}`}>
        Trocar senha
      </PageTitle>
      <p id={introId} className="mt-3">
        Crie uma senha sua para continuar.
      </p>
      <p id={accountId} className="mt-3 wrap-anywhere">
        <span className="text-green-gray">Conta:</span> {state.user.email}
      </p>
      <ChangePasswordForm email={state.user.email} />
      <div className="mt-8 flex flex-wrap items-center gap-x-4 gap-y-2">
        <SignOutButton variant="secondary" />
      </div>
      <p className="mt-8 text-green-gray">Precisa de ajuda? Fale com a equipe OGLAB.</p>
    </AuthLayout>
  );
}
