import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type SubmitEvent, useId, useRef, useState } from 'react';

import { Button } from '../../components/Button';
import { CheckboxField } from '../../components/CheckboxField';
import { RequestAlert } from '../../components/ConfirmDialog';
import { Dialog } from '../../components/Dialog';
import { SignOutButton } from '../auth/SignOutButton';
import { profileApi, profileKeys, useLegalStanding } from '../perfil/api/profileApi';
import { NicknameGate } from '../perfil/NicknameGate';
import { isProfileRefusal, profileFailureMessage, profileFailureMessages } from '../perfil/api/profileContract';
import { privacyNoticePath, termsOfUsePath } from './legalPaths';
import { healthReminder, legalVersions } from './legalTexts';
import { useLegalController } from './useLegalController';

const adultMissingMessage = 'Confirme que você tem 18 anos ou mais.';
const acceptMissingMessage = 'Confirme que leu e aceita os Termos de uso e o Aviso de privacidade.';
const outdatedMessage = 'Os textos foram atualizados. Recarregue a página para ler a versão nova.';

/** Every message the dialog's alert can show: the room it keeps. */
const legalGateMessages: readonly string[] = [
  adultMissingMessage,
  acceptMissingMessage,
  outdatedMessage,
  ...profileFailureMessages,
];

/**
 * The required dialogs over every signed-in page, one at a time: first the acceptance of the terms
 * and the privacy notice (contracts/profile/v1, reading 14) while `GET /profile/legal` answers
 * `accepted: false`, then the nickname dialog of the first sign-in. The acceptance waits until the
 * installation names its operator and privacy e-mail (`/app-config/legal`): texts that read
 * «a informar» there are not ready to be accepted (owner, 2026-12-22). Nothing while either
 * loads; a standing or an operator that cannot be read leaves only the nickname dialog.
 */
export function SignedInGates() {
  const legal = useLegalStanding();
  const operator = useLegalController();

  if (legal.isPending || operator.isPending) {
    return null;
  }

  const ready = operator.data?.name != null && operator.data.privacyEmail !== null;
  return ready && legal.data?.accepted === false ? <LegalDialog /> : <NicknameGate />;
}

/**
 * Like the nickname dialog it has no close button and Escape does nothing; «Sair» is the way out.
 * The texts open in a new tab, since the dialog makes the rest of the app inert.
 */
function LegalDialog() {
  const queryClient = useQueryClient();
  const introId = useId();
  const adultRef = useRef<HTMLInputElement>(null);
  const [checkError, setCheckError] = useState<string | undefined>(undefined);
  const mutation = useMutation({
    mutationFn: () => profileApi.acceptLegal(legalVersions),
    onSuccess: (saved) => {
      queryClient.setQueryData(profileKeys.legal, saved);
    },
    gcTime: 0,
  });

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (mutation.isPending) {
      return;
    }

    const form = new FormData(event.currentTarget);
    const missing =
      form.get('adult') === null ? adultMissingMessage : form.get('accept') === null ? acceptMissingMessage : undefined;

    mutation.reset();
    setCheckError(missing);
    if (missing === undefined) {
      mutation.mutate();
    }
  };

  const requestError = mutation.isError
    ? isProfileRefusal(mutation.error, 'legalOutdated')
      ? outdatedMessage
      : profileFailureMessage(mutation.error)
    : undefined;

  return (
    <Dialog
      title="Antes de continuar"
      describedBy={introId}
      initialFocusRef={adultRef}
      onSubmit={handleSubmit}
      size="md"
      footer={
        <Button type="submit" className="w-full">
          {mutation.isPending ? 'Salvando…' : 'Aceitar e continuar'}
        </Button>
      }
    >
      <p id={introId} className="mt-2">
        Para usar o OG Lab, leia e aceite os Termos de uso e o Aviso de privacidade. Eles explicam como a comunidade
        funciona e como cuidamos dos seus dados.
      </p>
      <ul className="mt-3 flex flex-col">
        <li>
          <a
            href={termsOfUsePath}
            target="_blank"
            rel="noopener"
            className="inline-flex min-h-11 items-center rounded-sm font-semibold text-success-green underline underline-offset-4"
          >
            Ler os Termos de uso (abre em nova aba)
          </a>
        </li>
        <li>
          <a
            href={privacyNoticePath}
            target="_blank"
            rel="noopener"
            className="inline-flex min-h-11 items-center rounded-sm font-semibold text-success-green underline underline-offset-4"
          >
            Ler o Aviso de privacidade (abre em nova aba)
          </a>
        </li>
      </ul>
      <p className="mt-3 text-green-gray">{healthReminder}</p>
      <div className="mt-4 flex flex-col gap-2">
        <CheckboxField ref={adultRef} name="adult" label="Tenho 18 anos ou mais." />
        <CheckboxField name="accept" label="Li e aceito os Termos de uso e o Aviso de privacidade." />
        <RequestAlert error={checkError ?? requestError} errorMessages={legalGateMessages} />
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <p className="text-green-gray">Não quer aceitar agora?</p>
        <SignOutButton />
      </div>
    </Dialog>
  );
}
