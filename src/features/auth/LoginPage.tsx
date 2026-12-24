import { useId, useState } from 'react';
import { Navigate, useSearchParams } from 'react-router';

import { PageTitle } from '../../components/PageTitle';
import { TextLink } from '../../components/TextLink';
import { AuthLayout, RestoreFailedPanel, RestoringStatus } from './AuthLayout';
import { privacyNoticePath, termsOfUsePath } from '../legal/legalPaths';
import { SignInSecondFactor } from '../secondFactor/SignInSecondFactor';
import { forgotPasswordPath } from './authPaths';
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
  if (state.status === 'restoreFailed') {
    return <RestoreFailedPanel place="login" />;
  }
  return (
    <>
      <LoginForm />
      <TextLink to={forgotPasswordPath} reloadDocument className="mt-4">
        Esqueci minha senha
      </TextLink>
    </>
  );
}

/** The sign-in: a centred panel with no top bar (owner, 2026-11-28). */
export function LoginPage() {
  const { state } = useSession();
  const [searchParams] = useSearchParams();
  const noticeId = useId();
  // A sign-in made here: an admin's then passes through the second factor's step.
  const [arrivedSignedOut] = useState(state.status !== 'signedIn');

  if (state.status === 'signedIn') {
    const target = safeRedirect(searchParams.get('voltar'));

    if (arrivedSignedOut && state.user.isAdmin) {
      return (
        <AuthLayout>
          <title>Confirme que é você · OGLAB</title>
          <SignInSecondFactor target={target} />
        </AuthLayout>
      );
    }
    return <Navigate to={target} replace />;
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
        Não tem acesso? Fale com a equipe OGLAB.
      </p>
      <nav aria-label="Documentos" className="mt-2 flex flex-wrap gap-x-6 text-sm">
        <TextLink to={termsOfUsePath}>Termos de uso</TextLink>
        <TextLink to={privacyNoticePath}>Aviso de privacidade</TextLink>
      </nav>
    </AuthLayout>
  );
}
