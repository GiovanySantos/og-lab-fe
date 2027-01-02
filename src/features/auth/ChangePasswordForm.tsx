import { useMutation } from '@tanstack/react-query';
import { type SubmitEvent, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import { Button } from '../../components/Button';
import { FormFailure } from '../../components/FormFailure';
import { TextField } from '../../components/TextField';
import { reportFirstInvalid, useFieldAlert } from '../../components/useFieldAlert';
import type { PasswordChangeFailure, PasswordChangeResult } from './authClient';
import { newPasswordError, passwordRuleHint } from './passwordRule';
import { useSession } from './useSession';
import { SecondFactorConfirm } from '../secondFactor/SecondFactorConfirm';

interface FieldErrors {
  readonly password: string | undefined;
  readonly confirmation: string | undefined;
}

const noErrors: FieldErrors = { password: undefined, confirmation: undefined };

const failureMessages: Readonly<Record<PasswordChangeFailure, string>> = {
  weak: 'Escolha outra senha: esta não pode ser usada. Evite senhas comuns, seu nome ou seu e-mail.',
  codeRequired: 'Confirme que é você com o código do app autenticador para salvar a nova senha.',
  rateLimited: 'Muitas tentativas. Aguarde alguns minutos e tente de novo.',
  unavailable: 'Não foi possível salvar a senha agora. Tente de novo em instantes.',
};

const unavailableResult: PasswordChangeResult = { ok: false, failure: 'unavailable' };

interface ChangePasswordFormProps {
  /** The account's e-mail, in a hidden read-only field, so a password manager files the new password under it. */
  readonly email: string;
}

/**
 * «Nova senha», «Repita a nova senha» and «Salvar senha» (criterion 17). Paste and password
 * managers work: no `maxLength` cuts a pasted phrase, the length message says so instead. The
 * new password never reaches the query client: it travels through a ref, like the login form's.
 */
export function ChangePasswordForm({ email }: ChangePasswordFormProps) {
  const { changePassword } = useSession();
  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmationRef = useRef<HTMLInputElement>(null);
  const submitRef = useRef<HTMLButtonElement>(null);
  const pendingPassword = useRef<string | null>(null);
  // Kept while the change waits for an admin's code (second factor v1), then sent again.
  const awaitingCode = useRef<string | null>(null);
  const inFlight = useRef(false);
  const [errors, setErrors] = useState<FieldErrors>(noErrors);
  const fieldAlert = useFieldAlert();
  const [announcePending, setAnnouncePending] = useState(false);

  const mutation = useMutation({
    mutationFn: (): Promise<PasswordChangeResult> => {
      const password = pendingPassword.current;
      pendingPassword.current = null;
      return password === null ? Promise.resolve(unavailableResult) : changePassword(password);
    },
    onSuccess: (result) => {
      awaitingCode.current = result.ok || result.failure !== 'codeRequired' ? null : awaitingCode.current;
    },
    gcTime: 0,
    networkMode: 'always',
  });

  const failure = mutation.data?.ok === false ? mutation.data.failure : null;

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (inFlight.current) {
      return;
    }

    const form = new FormData(event.currentTarget);
    const password = readField(form, 'newPassword');
    const confirmation = readField(form, 'newPasswordConfirmation');
    const nextErrors: FieldErrors = {
      password: newPasswordError(password),
      confirmation: confirmation === password ? undefined : 'As senhas não são iguais.',
    };

    mutation.reset();
    flushSync(() => {
      setErrors(nextErrors);
      fieldAlert.clear();
    });

    const failed = reportFirstInvalid(
      [
        { input: passwordRef.current, error: nextErrors.password },
        { input: confirmationRef.current, error: nextErrors.confirmation },
      ],
      fieldAlert.announceLater,
    );

    if (failed) {
      return;
    }

    pendingPassword.current = password;
    awaitingCode.current = password;
    inFlight.current = true;
    setAnnouncePending(document.activeElement !== submitRef.current);
    mutation.mutate(undefined, {
      onSettled: () => {
        inFlight.current = false;
      },
    });
  };

  const resend = () => {
    pendingPassword.current = awaitingCode.current;
    inFlight.current = true;
    mutation.mutate(undefined, {
      onSettled: () => {
        inFlight.current = false;
      },
    });
  };

  if (failure === 'codeRequired') {
    return (
      <SecondFactorConfirm className="mt-8" message={failureMessages.codeRequired} onConfirmed={resend} wide />
    );
  }

  return (
    <form method="post" noValidate onSubmit={handleSubmit} className="mt-8 flex flex-col gap-6">
      <p role="alert" className="sr-only">
        {fieldAlert.text}
      </p>
      <p role="status" className="sr-only">
        {mutation.isPending && announcePending ? 'Salvando…' : ''}
      </p>
      {failure !== null && (
        <FormFailure message={failureMessages[failure]} />
      )}
      {/* The page shows the account in words; this copy is for password managers only. */}
      <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />
      <TextField need="required"
        ref={passwordRef}
        label="Nova senha"
        name="newPassword"
        type="password"
        autoComplete="new-password"
        required
        hint={passwordRuleHint}
        error={errors.password}
      />
      <TextField need="required"
        ref={confirmationRef}
        label="Repita a nova senha"
        name="newPasswordConfirmation"
        type="password"
        autoComplete="new-password"
        required
        error={errors.confirmation}
      />
      <Button ref={submitRef} type="submit" className="w-full">
        {mutation.isPending ? 'Salvando…' : 'Salvar senha'}
      </Button>
    </form>
  );
}

function readField(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === 'string' ? value : '';
}
