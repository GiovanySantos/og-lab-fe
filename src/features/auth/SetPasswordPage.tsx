import { useMutation } from '@tanstack/react-query';
import { useEffect, useId, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router';

import { Button } from '../../components/Button';
import { ButtonLink } from '../../components/ButtonLink';
import { PageTitle } from '../../components/PageTitle';
import { Panel } from '../../components/Panel';
import { TextLink } from '../../components/TextLink';
import { AuthLayout } from './AuthLayout';
import type { EmailLinkFailure, EmailLinkResult, EmailLinkType } from './authClient';
import { changePasswordPath, forgotPasswordPath, loginPath, setPasswordPath } from './authPaths';
import { ChangePasswordForm } from './ChangePasswordForm';
import { readEmailLink } from './emailLink';
import { defaultRedirect } from './safeRedirect';
import { useSession } from './useSession';

const titles: Readonly<Record<EmailLinkType, string>> = {
  invite: 'Criar sua senha',
  recovery: 'Criar uma nova senha',
};

const readyIntros: Readonly<Record<EmailLinkType, string>> = {
  invite: 'Você recebeu um convite para a OGLAB. Continue para criar a senha da sua conta.',
  recovery: 'Continue para criar uma nova senha para a sua conta.',
};

const formIntros: Readonly<Record<EmailLinkType, string>> = {
  invite: 'Crie a senha que você vai usar para entrar na OGLAB.',
  recovery: 'Crie uma nova senha. As outras sessões abertas da sua conta foram encerradas.',
};

const failureMessages: Readonly<Record<Exclude<EmailLinkFailure, 'invalidLink'>, string>> = {
  rateLimited: 'Muitas tentativas. Aguarde alguns minutos e tente de novo.',
  unavailable: 'Não foi possível verificar o link agora. Tente de novo em instantes.',
};

const unavailableResult: EmailLinkResult = { ok: false, failure: 'unavailable' };

/**
 * `/definir-senha?token_hash=…&type=invite|recovery`, where the invite and recovery e-mails
 * lead (`contracts/session/v1/README.md`, «E-mail links»). The token leaves the address bar as
 * soon as it is read (`history.replaceState`, through the router) and lives only in this
 * page's state, never in a cache, the history or storage. Nothing is verified on load: only
 * «Continuar» sends it, so a link scanner that opens the page cannot use it up. Once verified,
 * the person is signed in with a pending change and sets the password right here.
 */
export function SetPasswordPage() {
  const { state, verifyEmailLink } = useSession();
  const location = useLocation();
  const navigate = useNavigate();
  const [link] = useState(() => readEmailLink(location.search));
  const [verified, setVerified] = useState(false);
  const titleId = useId();
  const introId = useId();
  const accountId = useId();

  const hasQuery = location.search !== '' || location.hash !== '';

  useEffect(() => {
    if (hasQuery) {
      void navigate(setPasswordPath, { replace: true });
    }
  }, [hasQuery, navigate]);

  const mutation = useMutation({
    mutationFn: (): Promise<EmailLinkResult> =>
      link === null ? Promise.resolve(unavailableResult) : verifyEmailLink(link.tokenHash, link.type),
    onSuccess: (result) => {
      setVerified(result.ok);
    },
    gcTime: 0,
    networkMode: 'always',
  });

  const failure = mutation.data?.ok === false ? mutation.data.failure : null;

  if (verified && state.status === 'signedIn' && link !== null) {
    if (!state.user.mustChangePassword) {
      return <Navigate to={defaultRedirect} replace />;
    }
    return (
      <AuthLayout>
        <title>Definir senha · OGLAB</title>
        <PageTitle className="mt-4" describedBy={`${introId} ${accountId}`} focusKey="form">
          {titles[link.type]}
        </PageTitle>
        <p id={introId} className="mt-3">
          {formIntros[link.type]}
        </p>
        <p id={accountId} className="mt-3 wrap-anywhere">
          <span className="text-green-gray">Conta:</span> {state.user.email}
        </p>
        <ChangePasswordForm email={state.user.email} />
      </AuthLayout>
    );
  }
  if (verified) {
    // The session ended between the link and the password: the sign-in says so.
    return <Navigate to={loginPath} replace />;
  }
  if (link === null && state.status === 'signedIn' && state.user.mustChangePassword) {
    // A reload after the link was used: the address no longer holds it, the session does.
    return <Navigate to={changePasswordPath} replace />;
  }
  if (link === null || failure === 'invalidLink') {
    return (
      <AuthLayout>
        <title>Link inválido · OGLAB</title>
        <PageTitle className="mt-4" describedBy={titleId} focusKey="invalid">
          Link inválido ou expirado
        </PageTitle>
        <p id={titleId} className="mt-3">
          Este link não vale mais. Os links dos e-mails expiram e só podem ser usados uma vez. Peça um novo link, que
          chega no mesmo e-mail.
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2">
          <ButtonLink to={forgotPasswordPath} reloadDocument>Pedir um novo link</ButtonLink>
          <TextLink to={loginPath}>Voltar para o login</TextLink>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout>
      <title>Definir senha · OGLAB</title>
      <PageTitle className="mt-4" describedBy={introId} focusKey="ready">
        {titles[link.type]}
      </PageTitle>
      <p id={introId} className="mt-3">
        {readyIntros[link.type]}
      </p>
      <div className="mt-8 flex flex-col gap-6">
        <p role="status" className="sr-only">
          {mutation.isPending ? 'Verificando…' : ''}
        </p>
        {failure !== null && (
          <Panel tone="alert">
            <p role="alert">{failureMessages[failure]}</p>
          </Panel>
        )}
        <Button
          className="w-full"
          onClick={() => {
            if (!mutation.isPending) {
              mutation.mutate();
            }
          }}
        >
          {mutation.isPending ? 'Verificando…' : 'Continuar'}
        </Button>
      </div>
    </AuthLayout>
  );
}
