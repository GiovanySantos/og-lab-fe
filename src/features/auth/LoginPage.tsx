import { useId } from 'react';
import { Navigate, useSearchParams } from 'react-router';

import { PageTitle } from '../../components/PageTitle';
import { AuthLayout, RestoreFailedPanel, RestoringStatus } from './AuthLayout';
import { LoginForm } from './LoginForm';
import { safeRedirect } from './safeRedirect';
import type { SessionState, SignedOutReason } from './sessionState';
import { useSession } from './useSession';

const notices: Readonly<Record<SignedOutReason, string | null>> = {
  initial: null,
  expired: 'Sua sessão expirou. Entre de novo para continuar.',
  loggedOut: 'Você saiu da sua conta.',
};

function LoginBody({ state }: { readonly state: SessionState }) {
  if (state.status === 'restoring') {
    return <RestoringStatus place="login" />;
  }
  return state.status === 'restoreFailed' ? <RestoreFailedPanel place="login" /> : <LoginForm />;
}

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
      {/*
        The h1 takes focus on arrival; describing it by the notice reads both together. A new
        state swaps the panel's content in place («Entrar com e-mail e senha» brings the form),
        so the h1 takes focus again instead of leaving it on a button that went away.
      */}
      <PageTitle className="mt-4" describedBy={notice === null ? undefined : noticeId} focusKey={state.status}>
        Entrar
      </PageTitle>
      {notice !== null && (
        <p id={noticeId} className="mt-3">
          {notice}
        </p>
      )}
      <LoginBody state={state} />
      <p className="mt-8 text-green-gray">
        Esqueceu a senha ou não tem acesso? Fale com a equipe OGLAB.
      </p>
    </AuthLayout>
  );
}
