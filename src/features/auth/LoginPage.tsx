import { useMutation } from '@tanstack/react-query';
import { type SubmitEvent, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Navigate, useSearchParams } from 'react-router';

import { BrandMark } from '../../components/BrandMark';
import { Button } from '../../components/Button';
import { Panel } from '../../components/Panel';
import { TextField } from '../../components/TextField';
import type { Credentials, SignInResult } from './authClient';
import { loginFailureMessage } from './loginFailureMessage';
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
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  if (state.status === 'signedIn') {
    return <Navigate to={safeRedirect(searchParams.get('voltar'))} replace />;
  }

  const notice = state.status === 'signedOut' ? notices[state.reason] : null;

  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <title>Entrar · OGLAB</title>
      <Panel className="w-full max-w-md">
        <BrandMark />
        <h1 ref={headingRef} tabIndex={-1} className="mt-4 text-display font-bold">
          Entrar
        </h1>
        {notice !== null && <p className="mt-3">{notice}</p>}
        {state.status === 'restoring' ? (
          <p role="status" className="mt-8 text-green-gray">
            Verificando acesso…
          </p>
        ) : (
          <LoginForm />
        )}
        <p className="mt-8 text-green-gray">
          Esqueceu a senha ou não tem acesso? Fale com a equipe OGLAB.
        </p>
      </Panel>
    </main>
  );
}

interface FieldErrors {
  readonly email: string | undefined;
  readonly password: string | undefined;
}

const noErrors: FieldErrors = { email: undefined, password: undefined };

const unavailableResult: SignInResult = { ok: false, failure: { kind: 'unavailable' } };

function LoginForm() {
  const { signIn } = useSession();
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  // The query client keeps a mutation's variables, so the credentials travel through this
  // ref instead, cleared as soon as the request starts.
  const pendingCredentials = useRef<Credentials | null>(null);
  // Set before the first re-render, so a quick second submit is ignored too.
  const inFlight = useRef(false);
  const [errors, setErrors] = useState<FieldErrors>(noErrors);

  const mutation = useMutation({
    mutationFn: (): Promise<SignInResult> => {
      const credentials = pendingCredentials.current;
      pendingCredentials.current = null;
      return credentials === null ? Promise.resolve(unavailableResult) : signIn(credentials);
    },
    gcTime: 0,
    // The default 'online' mode pauses while the browser reports offline, leaving the button
    // on «Entrando…»; the request is tried instead and fails into the unavailable message.
    networkMode: 'always',
  });

  const failure = mutation.data?.ok === false ? mutation.data.failure.kind : null;

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (inFlight.current) {
      return;
    }

    const form = new FormData(event.currentTarget);
    const email = readField(form, 'email').trim();
    const password = readField(form, 'password');
    const nextErrors: FieldErrors = {
      email: emailError(email),
      password: password === '' ? 'Informe sua senha.' : undefined,
    };

    mutation.reset();
    // The messages and aria-invalid must be in the DOM before focus lands on the field.
    flushSync(() => {
      setErrors(nextErrors);
    });

    if (nextErrors.email !== undefined) {
      emailRef.current?.focus();
      return;
    }
    if (nextErrors.password !== undefined) {
      passwordRef.current?.focus();
      return;
    }

    pendingCredentials.current = { email, password };
    inFlight.current = true;
    mutation.mutate(undefined, {
      onSettled: () => {
        inFlight.current = false;
      },
    });
  };

  return (
    <form method="post" noValidate onSubmit={handleSubmit} className="mt-8 flex flex-col gap-6">
      {failure !== null && (
        <Panel tone="alert">
          <p role="alert">{loginFailureMessage(failure)}</p>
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
        error={errors.email}
      />
      <TextField
        ref={passwordRef}
        label="Senha"
        name="password"
        type="password"
        autoComplete="current-password"
        error={errors.password}
      />
      <Button type="submit" className="w-full">
        {mutation.isPending ? 'Entrando…' : 'Entrar'}
      </Button>
    </form>
  );
}

function readField(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === 'string' ? value : '';
}

/** Text on both sides of exactly one `@`; the server decides the rest. */
function emailError(email: string): string | undefined {
  if (email === '') {
    return 'Informe seu e-mail.';
  }
  const [local = '', domain = '', ...rest] = email.split('@');
  return rest.length === 0 && local !== '' && domain !== '' ? undefined : 'Informe um e-mail válido.';
}
