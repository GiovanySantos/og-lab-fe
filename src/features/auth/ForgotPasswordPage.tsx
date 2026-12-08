import { useMutation } from '@tanstack/react-query';
import { type SubmitEvent, useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import { Button } from '../../components/Button';
import { PageTitle } from '../../components/PageTitle';
import { Panel } from '../../components/Panel';
import { TextField } from '../../components/TextField';
import { TextLink } from '../../components/TextLink';
import { reportFirstInvalid, useFieldAlert } from '../../components/useFieldAlert';
import { AuthLayout } from './AuthLayout';
import type { PasswordRecoveryFailure, PasswordRecoveryResult } from './authClient';
import { loginPath } from './authPaths';
import { emailError } from './emailRule';
import { useSession } from './useSession';

const failureMessages: Readonly<Record<PasswordRecoveryFailure, string>> = {
  invalidInput: 'Confira o e-mail digitado.',
  rateLimited: 'Muitos pedidos seguidos. Aguarde alguns minutos e tente de novo.',
  unavailable: 'Não foi possível enviar o link agora. Tente de novo em instantes.',
};

const unavailableResult: PasswordRecoveryResult = { ok: false, failure: 'unavailable' };

/**
 * `/esqueci-senha`: takes an e-mail and asks og-lab-be for a recovery link. The answer is the
 * same whether or not an account has that e-mail (session v1, readings chosen 9), so the page
 * says so in the same words for everyone, and never that the account exists.
 */
export function ForgotPasswordPage() {
  const { requestPasswordRecovery } = useSession();
  const emailRef = useRef<HTMLInputElement>(null);
  const submitRef = useRef<HTMLButtonElement>(null);
  const pendingEmail = useRef<string | null>(null);
  const inFlight = useRef(false);
  const [error, setError] = useState<string | undefined>(undefined);
  const [announcePending, setAnnouncePending] = useState(false);
  const fieldAlert = useFieldAlert();
  const introId = useId();
  const sentId = useId();

  const mutation = useMutation({
    mutationFn: (): Promise<PasswordRecoveryResult> => {
      const email = pendingEmail.current;
      pendingEmail.current = null;
      return email === null ? Promise.resolve(unavailableResult) : requestPasswordRecovery(email);
    },
    gcTime: 0,
    networkMode: 'always',
  });

  const sent = mutation.data?.ok === true;
  const failure = mutation.data?.ok === false ? mutation.data.failure : null;

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (inFlight.current) {
      return;
    }

    const value = new FormData(event.currentTarget).get('email');
    const email = typeof value === 'string' ? value.trim() : '';
    const nextError = emailError(email);

    mutation.reset();
    flushSync(() => {
      setError(nextError);
      fieldAlert.clear();
    });
    if (reportFirstInvalid([{ input: emailRef.current, error: nextError }], fieldAlert.announceLater)) {
      return;
    }

    pendingEmail.current = email;
    inFlight.current = true;
    setAnnouncePending(document.activeElement !== submitRef.current);
    mutation.mutate(undefined, {
      onSettled: () => {
        inFlight.current = false;
      },
    });
  };

  return (
    <AuthLayout>
      <title>Esqueci minha senha · OGLAB</title>
      {/* The title takes focus again once the link is sent, and the confirmation is read with it. */}
      <PageTitle className="mt-4" describedBy={sent ? sentId : introId} focusKey={sent ? 'sent' : 'form'}>
        Esqueci minha senha
      </PageTitle>
      {sent ? (
        <>
          <p id={sentId} className="mt-3">
            Se houver uma conta com este e-mail, enviamos um link para criar uma nova senha. Confira a caixa de
            entrada e o spam. O link vale por pouco tempo e só uma vez.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2">
            <TextLink to={loginPath}>Voltar para o login</TextLink>
            <Button
              variant="secondary"
              onClick={() => {
                mutation.reset();
              }}
            >
              Usar outro e-mail
            </Button>
          </div>
        </>
      ) : (
        <>
          <p id={introId} className="mt-3">
            Informe o e-mail da sua conta. Enviaremos um link para você criar uma nova senha.
          </p>
          <form method="post" noValidate onSubmit={handleSubmit} className="mt-8 flex flex-col gap-6">
            <p role="alert" className="sr-only">
              {fieldAlert.text}
            </p>
            <p role="status" className="sr-only">
              {mutation.isPending && announcePending ? 'Enviando…' : ''}
            </p>
            {failure !== null && (
              <Panel tone="alert">
                <p role="alert">{failureMessages[failure]}</p>
              </Panel>
            )}
            <TextField
              ref={emailRef}
              label="E-mail"
              name="email"
              type="email"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              required
              error={error}
            />
            <Button ref={submitRef} type="submit" className="w-full">
              {mutation.isPending ? 'Enviando…' : 'Enviar link'}
            </Button>
          </form>
          <TextLink to={loginPath} className="mt-6">
            Voltar para o login
          </TextLink>
        </>
      )}
    </AuthLayout>
  );
}
