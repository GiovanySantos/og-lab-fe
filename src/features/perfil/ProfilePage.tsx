import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type ReactNode, type SubmitEvent, useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import { Button } from '../../components/Button';
import { PageTitle } from '../../components/PageTitle';
import { Panel } from '../../components/Panel';
import { ErrorMessage } from '../../components/QueryStates';
import { fieldErrorClasses } from '../../components/fieldErrorClasses';
import { TextField } from '../../components/TextField';
import { TextLink } from '../../components/TextLink';
import { Tile, TilePlaceholder, TileTitle } from '../../components/Tile';
import { reportFirstInvalid, useFieldAlert } from '../../components/useFieldAlert';
import { useLiveText } from '../../components/useLiveText';
import { forgotPasswordPath } from '../auth/authPaths';
import { newPasswordError, passwordChecks } from '../auth/passwordRule';
import { greeting, profileApi, profileKeys, useProfile } from './api/profileApi';
import {
  type Profile,
  type Pronoun,
  displayNameError,
  isProfileRefusal,
  nicknameError,
  nicknameTakenMessage,
  normalizeNickname,
  profileFailureMessage,
} from './api/profileContract';
import { NicknameField } from './NicknameField';

/**
 * «Perfil» in mosaic (docs/specs/profile.md): «Nome e apelido», «Pronome» and «Senha», each
 * with its own «Salvar». From `lg` the canvas's grid, the password tile on the right.
 */
export function ProfilePage() {
  const profile = useProfile();
  const titleRef = useRef<HTMLHeadingElement>(null);

  return (
    <>
      <title>Perfil · OGLAB</title>
      <PageTitle titleRef={titleRef} className="sr-only">
        Perfil
      </PageTitle>
      {profile.data === undefined && profile.isError && !profile.isFetching ? (
        <ErrorMessage
          className="mt-6"
          onRetry={() => {
            titleRef.current?.focus();
            void profile.refetch();
          }}
        >
          Não foi possível carregar seu perfil.
        </ErrorMessage>
      ) : (
        <div className="mt-6 flex flex-col gap-2.5 lg:grid lg:grid-cols-12 lg:grid-rows-[auto_auto]">
          {profile.data === undefined ? (
            <>
              <p role="status" className="sr-only">
                Carregando seu perfil…
              </p>
              <Tile tone="green" label="Nome e apelido" className="min-h-80 lg:col-span-6">
                <TilePlaceholder className="h-6 w-40" />
                <TilePlaceholder className="h-11" />
                <TilePlaceholder className="h-11" />
              </Tile>
              <Tile tone="dark" label="Senha" className="min-h-80 lg:col-span-6 lg:row-span-2">
                <TilePlaceholder className="h-6 w-28" />
              </Tile>
            </>
          ) : (
            <>
              <IdentityTile profile={profile.data} />
              <PasswordTile profile={profile.data} />
              <PronounTile profile={profile.data} />
            </>
          )}
        </div>
      )}
    </>
  );
}

interface IdentityErrors {
  readonly displayName: string | undefined;
  readonly nickname: string | undefined;
}

const noIdentityErrors: IdentityErrors = { displayName: undefined, nickname: undefined };

/** «Nome» (members only see it) and the public «@apelido», with one «Salvar». */
function IdentityTile({ profile }: { readonly profile: Profile }) {
  const queryClient = useQueryClient();
  const titleId = useId();
  const nameRef = useRef<HTMLInputElement>(null);
  const nicknameRef = useRef<HTMLInputElement>(null);
  const [errors, setErrors] = useState<IdentityErrors>(noIdentityErrors);
  const fieldAlert = useFieldAlert();
  const status = useLiveText();
  const mutation = useMutation({
    mutationFn: ({ displayName, nickname }: { readonly displayName: string; readonly nickname: string }) =>
      profileApi.saveIdentity(displayName, nickname),
    onSuccess: (saved) => {
      queryClient.setQueryData(profileKeys.profile, saved);
      status.announce('Nome e apelido salvos.');
    },
    onError: (failure) => {
      if (isProfileRefusal(failure, 'nicknameTaken')) {
        flushSync(() => {
          setErrors({ displayName: undefined, nickname: nicknameTakenMessage });
          fieldAlert.clear();
        });
        reportFirstInvalid([{ input: nicknameRef.current, error: nicknameTakenMessage }], fieldAlert.announceLater);
      }
    },
    gcTime: 0,
  });

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (mutation.isPending) {
      return;
    }

    const form = new FormData(event.currentTarget);
    const displayName = readField(form, 'displayName');
    const nickname = readField(form, 'nickname');
    const next: IdentityErrors = { displayName: displayNameError(displayName), nickname: nicknameError(nickname) };

    mutation.reset();
    status.clear();
    flushSync(() => {
      setErrors(next);
      fieldAlert.clear();
    });

    const failed = reportFirstInvalid(
      [
        { input: nameRef.current, error: next.displayName },
        { input: nicknameRef.current, error: next.nickname },
      ],
      fieldAlert.announceLater,
    );

    if (!failed) {
      mutation.mutate({ displayName: displayName.normalize('NFC').trim(), nickname: normalizeNickname(nickname) });
    }
  };

  const requestError =
    mutation.isError && !isProfileRefusal(mutation.error, 'nicknameTaken') ? profileFailureMessage(mutation.error) : undefined;

  return (
    <Tile tone="green" labelledBy={titleId} className="lg:col-span-6 lg:col-start-1 lg:row-start-1">
      <TileTitle id={titleId}>Nome e apelido</TileTitle>
      <form method="post" noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
        <p role="alert" className="sr-only">
          {fieldAlert.text}
        </p>
        <TextField
          ref={nameRef}
          label="Nome · só membros veem"
          name="displayName"
          autoComplete="name"
          defaultValue={profile.displayName}
          error={errors.displayName}
          errorTone="pill"
        />
        <NicknameField ref={nicknameRef} defaultValue={profile.nickname ?? ''} error={errors.nickname} errorTone="pill" />
        <FormFooter
          error={requestError}
          status={status.text}
          button={mutation.isPending ? 'Salvando…' : 'Salvar'}
        />
      </form>
    </Tile>
  );
}

const pronounLabels: Readonly<Record<Pronoun, string>> = { ela: 'Ela', ele: 'Ele', elu: 'Elu' };

/** «Ela», «Ele» or «Elu», with the Início greeting previewed as it is chosen. */
function PronounTile({ profile }: { readonly profile: Profile }) {
  const queryClient = useQueryClient();
  const titleId = useId();
  const previewId = useId();
  const errorId = useId();
  const [selected, setSelected] = useState<Pronoun | null>(profile.pronoun);
  const [error, setError] = useState<string | undefined>(undefined);
  const firstRadioRef = useRef<HTMLInputElement>(null);
  const status = useLiveText();
  const mutation = useMutation({
    mutationFn: (pronoun: Pronoun) => profileApi.savePronoun(pronoun),
    onSuccess: (saved) => {
      queryClient.setQueryData(profileKeys.profile, saved);
      status.announce('Pronome salvo.');
    },
    gcTime: 0,
  });

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (mutation.isPending) {
      return;
    }
    mutation.reset();
    status.clear();
    if (selected === null) {
      setError('Escolha um pronome.');
      firstRadioRef.current?.focus();
      return;
    }
    setError(undefined);
    mutation.mutate(selected);
  };

  return (
    <Tile tone="deep-green" labelledBy={titleId} className="lg:col-span-6 lg:col-start-1 lg:row-start-2">
      <TileTitle id={titleId}>Pronome</TileTitle>
      <p>Usado para falar com você no OG Lab.</p>
      <p id={previewId} className="text-sm">
        No início: «{greeting(profile.displayName, selected)}»
      </p>
      <form method="post" noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
        <fieldset aria-describedby={error === undefined ? previewId : `${previewId} ${errorId}`} className="flex flex-wrap gap-2">
          <legend className="sr-only">Pronome</legend>
          {(['ela', 'ele', 'elu'] as const).map((pronoun, index) => (
            <label
              key={pronoun}
              className="flex min-h-11 cursor-pointer items-center gap-2 rounded-[1.375rem] border border-off-white/30 bg-plant-black/25 px-4 has-checked:border-og-gold has-checked:font-semibold"
            >
              <input
                ref={index === 0 ? firstRadioRef : undefined}
                type="radio"
                name="pronoun"
                value={pronoun}
                checked={selected === pronoun}
                onChange={() => {
                  setSelected(pronoun);
                  setError(undefined);
                }}
                className="size-5 accent-success-green"
              />
              {pronounLabels[pronoun]}
            </label>
          ))}
        </fieldset>
        {error !== undefined && (
          <p id={errorId} className={fieldErrorClasses('pill')}>
            {error}
          </p>
        )}
        <FormFooter
          error={mutation.isError ? profileFailureMessage(mutation.error) : undefined}
          status={status.text}
          button={mutation.isPending ? 'Salvando…' : 'Salvar'}
        />
      </form>
    </Tile>
  );
}

interface PasswordErrors {
  readonly current: string | undefined;
  readonly password: string | undefined;
  readonly confirmation: string | undefined;
}

const noPasswordErrors: PasswordErrors = { current: undefined, password: undefined, confirmation: undefined };

const currentPasswordWrongMessage = 'Senha atual incorreta.';
const weakPasswordMessage = 'Escolha outra senha: esta não pode ser usada. Evite senhas comuns, seu nome ou seu e-mail.';

/**
 * «Senha»: the current password, the new one with the rule as a live checklist, its repetition,
 * «Trocar senha» and «Esqueci minha senha». The passwords never reach the query client: they
 * travel through a ref, like the forced change's.
 */
function PasswordTile({ profile }: { readonly profile: Profile }) {
  const titleId = useId();
  const checklistId = useId();
  const currentRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmationRef = useRef<HTMLInputElement>(null);
  const pending = useRef<{ readonly current: string; readonly next: string } | null>(null);
  const [errors, setErrors] = useState<PasswordErrors>(noPasswordErrors);
  const [typed, setTyped] = useState('');
  const fieldAlert = useFieldAlert();
  const status = useLiveText();
  const formRef = useRef<HTMLFormElement>(null);
  const mutation = useMutation({
    mutationFn: () => {
      const passwords = pending.current;
      pending.current = null;
      return passwords === null ? Promise.reject(new Error('No password to send')) : profileApi.changePassword(passwords.current, passwords.next);
    },
    onSuccess: () => {
      formRef.current?.reset();
      setTyped('');
      status.announce('Senha trocada.');
    },
    onError: (failure) => {
      const next: PasswordErrors = isProfileRefusal(failure, 'currentWrong')
        ? { ...noPasswordErrors, current: currentPasswordWrongMessage }
        : isProfileRefusal(failure, 'weak')
          ? { ...noPasswordErrors, password: weakPasswordMessage }
          : noPasswordErrors;

      flushSync(() => {
        setErrors(next);
        fieldAlert.clear();
      });
      reportFirstInvalid(
        [
          { input: currentRef.current, error: next.current },
          { input: passwordRef.current, error: next.password },
        ],
        fieldAlert.announceLater,
      );
    },
    gcTime: 0,
  });

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (mutation.isPending) {
      return;
    }

    const form = new FormData(event.currentTarget);
    const current = readField(form, 'currentPassword');
    const next = readField(form, 'newPassword');
    const confirmation = readField(form, 'newPasswordConfirmation');
    const nextErrors: PasswordErrors = {
      current: current === '' ? 'Digite sua senha atual.' : undefined,
      password: newPasswordError(next),
      confirmation: confirmation === next ? undefined : 'As senhas não são iguais.',
    };

    mutation.reset();
    status.clear();
    flushSync(() => {
      setErrors(nextErrors);
      fieldAlert.clear();
    });

    const failed = reportFirstInvalid(
      [
        { input: currentRef.current, error: nextErrors.current },
        { input: passwordRef.current, error: nextErrors.password },
        { input: confirmationRef.current, error: nextErrors.confirmation },
      ],
      fieldAlert.announceLater,
    );

    if (!failed) {
      pending.current = { current, next };
      mutation.mutate();
    }
  };

  const fieldRefusal = isProfileRefusal(mutation.error, 'currentWrong') || isProfileRefusal(mutation.error, 'weak');
  const requestError = !mutation.isError || fieldRefusal ? undefined : passwordFailureMessage(mutation.error);

  return (
    <Tile tone="dark" labelledBy={titleId} className="lg:col-span-6 lg:col-start-7 lg:row-span-2 lg:row-start-1">
      <TileTitle id={titleId}>Senha</TileTitle>
      <form ref={formRef} method="post" noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
        <p role="alert" className="sr-only">
          {fieldAlert.text}
        </p>
        {/* For password managers: the account the new password belongs to. */}
        <input type="email" name="username" autoComplete="username" value={profile.email} readOnly hidden />
        <TextField
          ref={currentRef}
          label="Senha atual"
          name="currentPassword"
          type="password"
          autoComplete="current-password"
          error={errors.current}
        />
        <div className="flex flex-col gap-2">
          <TextField
            ref={passwordRef}
            label="Nova senha"
            name="newPassword"
            type="password"
            autoComplete="new-password"
            hint="A senha precisa ter:"
            error={errors.password}
            onChange={(event) => {
              setTyped(event.currentTarget.value);
            }}
          />
          <ul id={checklistId} aria-label="A senha precisa ter" className="flex flex-col gap-1.5">
            {passwordChecks(typed).map((check) => (
              <li key={check.id} className={`flex items-center gap-2 text-sm ${check.met ? '' : 'text-green-gray'}`}>
                <span aria-hidden="true" className={`w-4 text-center ${check.met ? 'text-success-green' : ''}`}>
                  {check.met ? '✓' : '○'}
                </span>
                {check.label}
                <span className="sr-only">{check.met ? ', cumprido' : ', falta'}</span>
              </li>
            ))}
          </ul>
        </div>
        <TextField
          ref={confirmationRef}
          label="Repita a nova senha"
          name="newPasswordConfirmation"
          type="password"
          autoComplete="new-password"
          error={errors.confirmation}
        />
        <FormFooter
          error={requestError}
          status={status.text}
          button={mutation.isPending ? 'Trocando…' : 'Trocar senha'}
          extra={
            // A new document: the recovery page carries its own CSP (decisions, 2026-12-09).
            <TextLink to={forgotPasswordPath} reloadDocument>
              Esqueci minha senha
            </TextLink>
          }
        />
      </form>
    </Tile>
  );
}

function passwordFailureMessage(error: unknown): string {
  const message = profileFailureMessage(error);
  return message.startsWith('Não foi possível salvar')
    ? 'Não foi possível trocar a senha agora. Tente de novo em instantes.'
    : message;
}

interface FormFooterProps {
  readonly error: string | undefined;
  readonly status: string;
  readonly button: string;
  readonly extra?: ReactNode;
}

/** A tile form's end: its request alert and status line, present from the first render, then its button. */
function FormFooter({ error, status, button, extra }: FormFooterProps) {
  return (
    <>
      <div role="alert" className="empty:sr-only">
        {error !== undefined && (
          <Panel tone="alert">
            <p>{error}</p>
          </Panel>
        )}
      </div>
      <p role="status" className="text-sm empty:sr-only">
        {status}
      </p>
      <div className="flex flex-wrap items-center justify-end gap-3">
        {extra}
        <Button type="submit">{button}</Button>
      </div>
    </>
  );
}

function readField(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === 'string' ? value : '';
}
