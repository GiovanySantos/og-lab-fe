import { useMutation } from '@tanstack/react-query';
import { type SubmitEvent, useCallback, useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import { Button } from '../../components/Button';
import { fieldErrorClasses } from '../../components/fieldErrorClasses';
import { PageTitle } from '../../components/PageTitle';
import { Panel } from '../../components/Panel';
import { TextField } from '../../components/TextField';
import { TextLink } from '../../components/TextLink';
import { reportFirstInvalid, useFieldAlert } from '../../components/useFieldAlert';
import { AuthLayout } from './AuthLayout';
import { TurnstileWidget } from './TurnstileWidget';
import type { PasswordRecoveryFailure, PasswordRecoveryResult } from './authClient';
import { loginPath } from './authPaths';
import { emailError } from './emailRule';
import { useSession } from './useSession';

const failureMessages: Readonly<Record<PasswordRecoveryFailure, string>> = {
  captchaFailed: 'A verificação de segurança expirou ou não foi aceita. Faça a verificação de novo e envie outra vez.',
  invalidInput: 'Confira o e-mail digitado.',
  rateLimited: 'Muitos pedidos seguidos. Aguarde alguns minutos e tente de novo.',
  unavailable: 'Não foi possível enviar o link agora. Tente de novo em instantes.',
};

const unavailableResult: PasswordRecoveryResult = { ok: false, failure: 'unavailable' };

export const captchaMissingMessage = 'Conclua a verificação de segurança antes de enviar.';

interface PendingRequest {
  readonly email: string;
  readonly captchaToken: string;
}

/**
 * `/esqueci-senha`: takes an e-mail and a Turnstile token and asks og-lab-be for a recovery
 * link. The answer is the same whether or not an account has that e-mail (session v1, readings
 * chosen 9), so the page says so in the same words for everyone, and never that the account
 * exists. Each token serves one request: the widget is reset after every answer.
 *
 * Only this page's document may load Turnstile (its own CSP, config/securityHeaders.ts), so every
 * link into and out of it loads a new document (`reloadDocument`): the looser policy never
 * reaches another page, and this page never runs under another page's policy.
 */
export function ForgotPasswordPage() {
  const { requestPasswordRecovery } = useSession();
  const emailRef = useRef<HTMLInputElement>(null);
  const submitRef = useRef<HTMLButtonElement>(null);
  const captchaRef = useRef<HTMLDivElement>(null);
  const pending = useRef<PendingRequest | null>(null);
  const captchaToken = useRef<string | null>(null);
  const inFlight = useRef(false);
  const [error, setError] = useState<string | undefined>(undefined);
  const [captchaError, setCaptchaError] = useState<string | undefined>(undefined);
  const [resetSignal, setResetSignal] = useState(0);
  const [announcePending, setAnnouncePending] = useState(false);
  const fieldAlert = useFieldAlert();
  const introId = useId();
  const sentId = useId();
  const captchaErrorId = useId();

  const handleToken = useCallback((token: string | null) => {
    captchaToken.current = token;
    if (token !== null) {
      setCaptchaError(undefined);
    }
  }, []);

  const mutation = useMutation({
    mutationFn: (): Promise<PasswordRecoveryResult> => {
      const request = pending.current;
      pending.current = null;
      return request === null
        ? Promise.resolve(unavailableResult)
        : requestPasswordRecovery(request.email, request.captchaToken);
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

    const token = captchaToken.current;
    const nextCaptchaError = nextError === undefined && token === null ? captchaMissingMessage : undefined;

    mutation.reset();
    flushSync(() => {
      setError(nextError);
      setCaptchaError(nextCaptchaError);
      fieldAlert.clear();
    });
    if (reportFirstInvalid([{ input: emailRef.current, error: nextError }], fieldAlert.announceLater)) {
      return;
    }
    if (token === null) {
      // The widget is a frame, not a field: its group takes focus and the alert region reads why.
      captchaRef.current?.focus();
      fieldAlert.announceLater(captchaMissingMessage);
      return;
    }

    pending.current = { email, captchaToken: token };
    // Spent with this request, whatever the answer.
    captchaToken.current = null;
    inFlight.current = true;
    setAnnouncePending(document.activeElement !== submitRef.current);
    mutation.mutate(undefined, {
      onSettled: () => {
        inFlight.current = false;
        setResetSignal((value) => value + 1);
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
            entrada e o spam. O link vale por 1 hora e só uma vez.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2">
            <TextLink to={loginPath} reloadDocument>
              Voltar para o login
            </TextLink>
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
            <div className="flex flex-col gap-2">
              <TurnstileWidget
                onToken={handleToken}
                resetSignal={resetSignal}
                groupRef={captchaRef}
                errorId={captchaError === undefined ? undefined : captchaErrorId}
              />
              {captchaError !== undefined && (
                <p id={captchaErrorId} className={fieldErrorClasses()}>
                  {captchaError}
                </p>
              )}
            </div>
            <Button ref={submitRef} type="submit" className="w-full">
              {mutation.isPending ? 'Enviando…' : 'Enviar link'}
            </Button>
          </form>
          <TextLink to={loginPath} reloadDocument className="mt-6">
            Voltar para o login
          </TextLink>
        </>
      )}
    </AuthLayout>
  );
}
