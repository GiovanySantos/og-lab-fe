import { useId } from 'react';
import { Navigate, useSearchParams } from 'react-router';

import { PageTitle } from '../../components/PageTitle';
import { AuthLayout } from './AuthLayout';
import { ChangePasswordForm } from './ChangePasswordForm';
import { safeRedirect } from './safeRedirect';
import { SignOutButton } from './SignOutButton';
import { useSession } from './useSession';

/**
 * `/trocar-senha` (spec «Screens»): the forced change after a temporary password, in the login
 * page's layout. While the change is pending the guard sends every private page here, keeping
 * `voltar`; once it is done the person goes on to `voltar`.
 */
export function ChangePasswordPage() {
  const { state } = useSession();
  const [searchParams] = useSearchParams();
  const introId = useId();

  if (state.status !== 'signedIn' || !state.user.mustChangePassword) {
    return <Navigate to={safeRedirect(searchParams.get('voltar'))} replace />;
  }

  return (
    <AuthLayout>
      <title>Trocar senha · OGLAB</title>
      <PageTitle className="mt-4" describedBy={introId}>
        Trocar senha
      </PageTitle>
      <p id={introId} className="mt-3">
        Sua senha atual é temporária. Crie uma senha sua para continuar.
      </p>
      <ChangePasswordForm />
      <div className="mt-8 flex flex-wrap items-center gap-x-4 gap-y-2">
        <SignOutButton variant="secondary" />
      </div>
    </AuthLayout>
  );
}
