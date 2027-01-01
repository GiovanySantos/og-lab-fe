import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type SubmitEvent, useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import { Button } from '../../components/Button';
import { RequestAlert } from '../../components/ConfirmDialog';
import { Dialog } from '../../components/Dialog';
import { TextField } from '../../components/TextField';
import { reportFirstInvalid, useFieldAlert } from '../../components/useFieldAlert';
import { profileApi, profileKeys, useProfile } from './api/profileApi';
import {
  type Profile,
  displayNameError,
  displayNameErrorMessages,
  isProfileRefusal,
  nicknameError,
  nicknameErrorMessages,
  nicknameTakenMessage,
  normalizeNickname,
  profileFailureMessage,
  profileFailureMessages,
} from './api/profileContract';
import { NicknameField } from './NicknameField';

/**
 * The required dialog of the first sign-in (docs/specs/home.md): every signed-in page renders it
 * while the profile has no `@apelido`, or no name (`displayName: ""`, owner 2026-12-10). It asks
 * only for what is missing. It has no close button, Escape does nothing, and the native modal
 * makes the rest of the app, the menu and «Sair» included, inert until it is saved. A profile
 * that cannot be read shows nothing: og-lab-be stays the rule.
 */
export function NicknameGate() {
  const profile = useProfile();

  if (profile.data === undefined || (profile.data.nickname !== null && profile.data.displayName !== '')) {
    return null;
  }
  return <IdentityDialog profile={profile.data} />;
}

interface Errors {
  readonly displayName: string | undefined;
  readonly nickname: string | undefined;
}

const noErrors: Errors = { displayName: undefined, nickname: undefined };

function dialogTitle(asksName: boolean, asksNickname: boolean): string {
  if (asksName && asksNickname) {
    return 'Seu nome e seu @apelido';
  }
  return asksName ? 'Seu nome' : 'Escolha seu @apelido';
}

function IdentityDialog({ profile }: { readonly profile: Profile }) {
  const queryClient = useQueryClient();
  const asksName = profile.displayName === '';
  const asksNickname = profile.nickname === null;
  const nameRef = useRef<HTMLInputElement>(null);
  const nicknameRef = useRef<HTMLInputElement>(null);
  const submitRef = useRef<HTMLButtonElement>(null);
  const introId = useId();
  const [errors, setErrors] = useState<Errors>(noErrors);
  const [sentFromField, setSentFromField] = useState(false);
  const fieldAlert = useFieldAlert();
  const mutation = useMutation({
    mutationFn: ({ displayName, nickname }: { readonly displayName: string; readonly nickname: string }) =>
      profileApi.saveIdentity(displayName, nickname),
    onSuccess: (saved) => {
      // The gate closes on the saved profile; focus goes back where it was.
      queryClient.setQueryData(profileKeys.profile, saved);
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
    const displayName = asksName ? readField(form, 'displayName') : profile.displayName;
    const nickname = profile.nickname ?? readField(form, 'nickname');
    const next: Errors = {
      displayName: asksName ? displayNameError(displayName) : undefined,
      nickname: asksNickname ? nicknameError(nickname) : undefined,
    };

    mutation.reset();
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
      setSentFromField(document.activeElement !== submitRef.current);
      mutation.mutate({ displayName: displayName.normalize('NFC').trim(), nickname: normalizeNickname(nickname) });
    }
  };

  const requestError =
    mutation.isError && !isProfileRefusal(mutation.error, 'nicknameTaken') ? profileFailureMessage(mutation.error) : undefined;

  return (
    <Dialog
      title={dialogTitle(asksName, asksNickname)}
      describedBy={introId}
      initialFocusRef={asksName ? nameRef : nicknameRef}
      onSubmit={handleSubmit}
      footer={
        <Button ref={submitRef} type="submit" className="w-full">
          {mutation.isPending ? 'Salvando…' : 'Salvar'}
        </Button>
      }
    >
      <p id={introId} className="mt-2">
        {asksNickname
          ? 'É como você aparece nos diários. Dá para trocar depois no Perfil.'
          : 'É como os membros e a equipe veem você. Dá para trocar depois no Perfil.'}
      </p>
      <div className="mt-4 flex flex-col gap-6">
        <p role="alert" className="sr-only">
          {fieldAlert.text}
        </p>
        <p role="status" className="sr-only">
          {mutation.isPending && sentFromField ? 'Salvando…' : ''}
        </p>
        {asksName && (
          <TextField need="required"
            ref={nameRef}
            label="Nome · só membros veem"
            name="displayName"
            autoComplete="name"
            error={errors.displayName}
            errorMessages={displayNameErrorMessages}
          />
        )}
        {asksNickname && <NicknameField ref={nicknameRef} error={errors.nickname} errorMessages={nicknameErrorMessages} />}
        <RequestAlert error={requestError} errorMessages={profileFailureMessages} />
      </div>
    </Dialog>
  );
}

function readField(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === 'string' ? value : '';
}
