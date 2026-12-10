import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type SubmitEvent, useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import { Button } from '../../components/Button';
import { Dialog } from '../../components/Dialog';
import { Panel } from '../../components/Panel';
import { reportFirstInvalid, useFieldAlert } from '../../components/useFieldAlert';
import { profileApi, profileKeys, useProfile } from './api/profileApi';
import {
  type Profile,
  isProfileRefusal,
  nicknameError,
  nicknameTakenMessage,
  normalizeNickname,
  profileFailureMessage,
} from './api/profileContract';
import { NicknameField } from './NicknameField';

/**
 * The required nickname dialog of the first sign-in (docs/specs/home.md): every signed-in page
 * renders it while the profile has no `@apelido`. It has no close button, Escape does nothing,
 * and the native modal makes the rest of the app, the menu and «Sair» included, inert until a
 * nickname is saved. A profile that cannot be read shows nothing: og-lab-be stays the rule.
 */
export function NicknameGate() {
  const profile = useProfile();

  if (profile.data === undefined || profile.data.nickname !== null) {
    return null;
  }
  return <NicknameDialog profile={profile.data} />;
}

function NicknameDialog({ profile }: { readonly profile: Profile }) {
  const queryClient = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const submitRef = useRef<HTMLButtonElement>(null);
  const introId = useId();
  const [error, setError] = useState<string | undefined>(undefined);
  const [sentFromField, setSentFromField] = useState(false);
  const fieldAlert = useFieldAlert();
  const mutation = useMutation({
    mutationFn: (nickname: string) => profileApi.saveIdentity(profile.displayName, nickname),
    onSuccess: (saved) => {
      // The gate closes on the saved profile; focus goes back where it was.
      queryClient.setQueryData(profileKeys.profile, saved);
    },
    onError: (failure) => {
      if (isProfileRefusal(failure, 'nicknameTaken')) {
        flushSync(() => {
          setError(nicknameTakenMessage);
          fieldAlert.clear();
        });
        reportFirstInvalid([{ input: inputRef.current, error: nicknameTakenMessage }], fieldAlert.announceLater);
      }
    },
    gcTime: 0,
  });

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (mutation.isPending) {
      return;
    }

    const value = new FormData(event.currentTarget).get('nickname');
    const nickname = typeof value === 'string' ? value : '';
    const fieldError = nicknameError(nickname);

    mutation.reset();
    flushSync(() => {
      setError(fieldError);
      fieldAlert.clear();
    });
    if (!reportFirstInvalid([{ input: inputRef.current, error: fieldError }], fieldAlert.announceLater)) {
      setSentFromField(document.activeElement !== submitRef.current);
      mutation.mutate(normalizeNickname(nickname));
    }
  };

  const requestError =
    mutation.isError && !isProfileRefusal(mutation.error, 'nicknameTaken') ? profileFailureMessage(mutation.error) : undefined;

  return (
    <Dialog title="Escolha seu @apelido" describedBy={introId} initialFocusRef={inputRef}>
      <p id={introId} className="mt-2">
        É como você aparece nos diários. Dá para trocar depois no Perfil.
      </p>
      <form method="post" noValidate onSubmit={handleSubmit} className="mt-4 flex flex-col gap-6">
        <p role="alert" className="sr-only">
          {fieldAlert.text}
        </p>
        <p role="status" className="sr-only">
          {mutation.isPending && sentFromField ? 'Salvando…' : ''}
        </p>
        <NicknameField ref={inputRef} error={error} />
        <div role="alert" className="empty:sr-only">
          {requestError !== undefined && (
            <Panel tone="alert">
              <p>{requestError}</p>
            </Panel>
          )}
        </div>
        <Button ref={submitRef} type="submit" className="w-full">
          {mutation.isPending ? 'Salvando…' : 'Salvar'}
        </Button>
      </form>
    </Dialog>
  );
}
