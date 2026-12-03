import { useMutation } from '@tanstack/react-query';
import { type SubmitEvent, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import { Button } from '../../components/Button';
import { CheckboxField } from '../../components/CheckboxField';
import { Panel } from '../../components/Panel';
import { TextField } from '../../components/TextField';
import { reportFirstInvalid, useFieldAlert } from '../../components/useFieldAlert';
import type { Credentials, SignInResult } from './authClient';
import { loginFailureMessage } from './loginFailureMessage';
import { useSession } from './useSession';

interface FieldErrors {
  readonly email: string | undefined;
  readonly password: string | undefined;
}

const noErrors: FieldErrors = { email: undefined, password: undefined };

const unavailableResult: SignInResult = { ok: false, failure: { kind: 'unavailable' } };

/**
 * E-mail, password, «Manter conectado» and «Entrar» (criteria 6 to 9 of the login spec, 15 of
 * the auth layer). The redirect belongs to `LoginPage`.
 */
export function LoginForm() {
  const { signIn } = useSession();
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  // The query client keeps a mutation's variables, so the credentials travel through this
  // ref instead, cleared as soon as the request starts.
  const pendingCredentials = useRef<Credentials | null>(null);
  // Set before the first re-render, so a quick second submit is ignored too.
  const inFlight = useRef(false);
  const [errors, setErrors] = useState<FieldErrors>(noErrors);
  const fieldAlert = useFieldAlert();
  const submitRef = useRef<HTMLButtonElement>(null);
  // The button's new name «Entrando…» is read only where the button has focus.
  const [announcePending, setAnnouncePending] = useState(false);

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
    // The messages and aria-invalid must be in the DOM before focus lands on the field. The
    // alert region is emptied first, so a repeated message is a change and is read again.
    flushSync(() => {
      setErrors(nextErrors);
      fieldAlert.clear();
    });

    const failed = reportFirstInvalid(
      [
        { input: emailRef.current, error: nextErrors.email },
        { input: passwordRef.current, error: nextErrors.password },
      ],
      fieldAlert.announceLater,
    );

    if (failed) {
      return;
    }

    pendingCredentials.current = { email, password, remember: form.get('remember') === 'on' };
    inFlight.current = true;
    setAnnouncePending(document.activeElement !== submitRef.current);
    mutation.mutate(undefined, {
      onSettled: () => {
        inFlight.current = false;
      },
    });
  };

  // `required` tells assistive technology both fields are needed; `noValidate` keeps the
  // browser's own bubbles out, so the check above and its messages are the only ones.
  return (
    <form method="post" noValidate onSubmit={handleSubmit} className="mt-8 flex flex-col gap-6">
      {/* Present from the first render, so writing into it is announced (design system). */}
      <p role="alert" className="sr-only">
        {fieldAlert.text}
      </p>
      {/* Sent from a field: says «Entrando…» until the request ends, which empties it. */}
      <p role="status" className="sr-only">
        {mutation.isPending && announcePending ? 'Entrando…' : ''}
      </p>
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
        required
        error={errors.email}
      />
      <TextField
        ref={passwordRef}
        label="Senha"
        name="password"
        type="password"
        autoComplete="current-password"
        required
        error={errors.password}
      />
      {/* Unchecked by default: a shared computer must not keep the session (spec decision 2). */}
      <CheckboxField
        label="Manter conectado"
        name="remember"
        hint="Por até 7 dias neste navegador. Não marque em computador compartilhado."
        className="-mt-2"
      />
      <Button ref={submitRef} type="submit" className="w-full">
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
  return rest.length === 0 && local !== '' && domain !== ''
    ? undefined
    : 'Informe o e-mail no formato nome@exemplo.com.';
}
