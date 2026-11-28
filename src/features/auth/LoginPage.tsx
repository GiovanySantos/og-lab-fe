import { useId } from 'react';
import { Navigate, useSearchParams } from 'react-router';

import { PageTitle } from '../../components/PageTitle';
import { AuthLayout, RestoringStatus } from './AuthLayout';
import { LoginForm } from './LoginForm';
import { safeRedirect } from './safeRedirect';
import type { SignedOutReason } from './sessionState';
import { useSession } from './useSession';

const notices: Readonly<Record<SignedOutReason, string | null>> = {
  initial: null,
  expired: 'Sua sessão expirou. Entre de novo para continuar.',
  loggedOut: 'Você saiu da sua conta.',
};

/** The only public route: a centred panel with no top bar (owner, 2026-11-28). */
export function LoginPage() {
  const { state } = useSession();
  const [searchParams] = useSearchParams();
  const noticeId = useId();

  if (state.status === 'signedIn') {
    return <Navigate to={safeRedirect(searchParams.get('voltar'))} replace />;
  }

  const notice = state.status === 'signedOut' ? notices[state.reason] : null;

  return (
    <AuthLayout>
      <title>Entrar · OGLAB</title>
      {/* The h1 takes focus on arrival; describing it by the notice reads both together. */}
      <PageTitle className="mt-4" describedBy={notice === null ? undefined : noticeId}>
        Entrar
      </PageTitle>
      {notice !== null && (
        <p id={noticeId} className="mt-3">
          {notice}
        </p>
      )}
      {state.status === 'restoring' ? <RestoringStatus /> : <LoginForm />}
      <p className="mt-8 text-green-gray">
        Esqueceu a senha ou não tem acesso? Fale com a equipe OGLAB.
      </p>
    </AuthLayout>
  );
}
