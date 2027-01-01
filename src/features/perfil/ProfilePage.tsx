import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type ChangeEvent, type ReactNode, type SubmitEvent, useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import { fieldTitle, showErrorToast, useErrorToast } from '../../components/errorToast';
import { Button } from '../../components/Button';
import { CheckboxField } from '../../components/CheckboxField';
import { Dialog } from '../../components/Dialog';
import { PageTitle } from '../../components/PageTitle';
import { ErrorMessage } from '../../components/QueryStates';
import { ReservedCopies, ReservedMessage } from '../../components/ReservedMessage';
import { fieldErrorClasses } from '../../components/fieldErrorClasses';
import { TextField } from '../../components/TextField';
import { TextLink } from '../../components/TextLink';
import { Tile, TilePlaceholder, TileTitle } from '../../components/Tile';
import { reportFirstInvalid, useFieldAlert } from '../../components/useFieldAlert';
import { useLiveText } from '../../components/useLiveText';
import { HttpError } from '../../lib/http';
import { forgotPasswordPath } from '../auth/authPaths';
import { mediaKeys, uploadImage, useImageUrl, useUploadsStatus } from '../media/api/mediaApi';
import {
  imageAccept,
  imageUnreadableMessage,
  isMediaRefusal,
  mediaFailureMessage,
  mediaFailureMessages,
  mediaLimits,
} from '../media/api/mediaContract';
import { ImageTooLargeError, UnreadableImageError, reduceImage } from '../media/reduceImage';
import { privacyNoticePath, termsOfUsePath } from '../legal/legalPaths';
import { isSecondFactorRefusal } from '../secondFactor/api/secondFactorContract';
import { SecondFactorConfirm } from '../secondFactor/SecondFactorConfirm';
import { SecondFactorSettings } from '../secondFactor/SecondFactorSettings';
import { newPasswordError, newPasswordErrorMessages, passwordChecks } from '../auth/passwordRule';
import {
  greeting,
  initialsOf,
  profileApi,
  profileKeys,
  readExportImages,
  saveExport,
  usePrivacy,
  useProfile,
  useProfilePhoto,
} from './api/profileApi';
import { memberPhotoKeys } from './api/memberPhotos';
import {
  type Profile,
  type Pronoun,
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
import { ErasureDialog } from './ErasureDialog';
import { NicknameField, NicknameWarning } from './NicknameField';

/**
 * «Perfil» in mosaic (docs/specs/profile.md): «Nome e apelido», «Pronome» and «Senha», each
 * with its own «Salvar». From `md` two columns, the password tile on the right, sharing the
 * window's height: the page never scrolls there, and a tile that does not fit its share scrolls
 * inside itself (decisions, 2026-12-10, «No page scroll»).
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
        // While the profile loads, each tile is drawn with its loaded layout and still
        // placeholders where the values go, so nothing moves when they arrive.
        <div className="mt-6 flex flex-col gap-2.5 md:grid md:min-h-0 md:flex-1 md:grid-cols-12 md:mt-0 md:grid-rows-[minmax(0,auto)_minmax(0,auto)]">
          {profile.data === undefined ? (
            <>
              <p role="status" className="sr-only">
                Carregando seu perfil…
              </p>
              <IdentityTilePlaceholder />
              <PasswordTilePlaceholder />
              <PhotoTilePlaceholder />
              <PronounTilePlaceholder />
            </>
          ) : (
            <>
              <IdentityTile profile={profile.data} />
              <PasswordTile profile={profile.data} />
              <PhotoTile profile={profile.data} />
              <PronounTile profile={profile.data} />
            </>
          )}
        </div>
      )}
    </>
  );
}

// Each tile's place in the grid, shared by the tile and its placeholder. From `md` the grid fills
// the content row, so the tiles start and end level with the side menu (owner, 2026-12-11): the
// left column's two rows start at their content's height and share what is left equally (auto
// rows stretch), and «Senha» spans both. Inside a tile the fields stay at the top and the
// footer sits at the base. A tile is never taller than its share of the window: what does not
// fit scrolls inside.
const tileFit = 'md:min-h-0 md:scroll-inside';
const identityPlacement = `md:col-span-7 md:col-start-1 md:row-start-1 ${tileFit}`;
const pronounPlacement = `md:col-span-4 md:col-start-4 md:row-start-2 ${tileFit}`;
const photoPlacement = `md:col-span-3 md:col-start-1 md:row-start-2 ${tileFit}`;
const passwordPlacement = `md:col-span-5 md:col-start-8 md:row-span-2 md:row-start-1 ${tileFit}`;

const identitySavedMessage = 'Nome e apelido salvos.';
const pronounSavedMessage = 'Pronome salvo.';
const passwordChangedMessage = 'Senha trocada.';
const pronounMissingMessage = 'Escolha um pronome.';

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
      status.announce(identitySavedMessage);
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
    <Tile tone="green" labelledBy={titleId} className={identityPlacement}>
      <TileTitle id={titleId}>Nome e apelido</TileTitle>
      <form method="post" noValidate onSubmit={handleSubmit} className={tileFormClasses}>
        <p role="alert" className="sr-only">
          {fieldAlert.text}
        </p>
        <TextField need="required"
          ref={nameRef}
          label="Nome · só membros veem"
          name="displayName"
          autoComplete="name"
          defaultValue={profile.displayName}
          error={errors.displayName}
         
          errorMessages={displayNameErrorMessages}
        />
        <NicknameField
          ref={nicknameRef}
          defaultValue={profile.nickname ?? ''}
          error={errors.nickname}
         
          errorMessages={nicknameErrorMessages}
        />
        <FormFooter
          error={requestError}
          errorMessages={profileFailureMessages}
          status={status.text}
          statusMessages={[identitySavedMessage]}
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
      status.announce(pronounSavedMessage);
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
      setError(pronounMissingMessage);
      showErrorToast({ title: fieldTitle('Pronome'), detail: pronounMissingMessage });
      firstRadioRef.current?.focus();
      return;
    }
    setError(undefined);
    mutation.mutate(selected);
  };

  return (
    <Tile tone="deep-green" labelledBy={titleId} className={pronounPlacement}>
      <TileTitle id={titleId}>Pronome</TileTitle>
      <div className="flex flex-col gap-0.5 text-sm">
        <p>Usado para falar com você no OG Lab.</p>
        <p id={previewId}>No início: «{greeting(profile.displayName, selected)}»</p>
      </div>
      <form method="post" noValidate onSubmit={handleSubmit} className={tileFormClasses}>
        {/* The options and «Salvar» share a row when it fits (owner, 2026-12-11), at the tile's base; the message line follows. */}
        <div className={footerEndClasses}>
          <fieldset aria-describedby={error === undefined ? previewId : `${previewId} ${errorId}`} className="flex flex-wrap gap-2">
            <legend className="sr-only">Pronome</legend>
            {(['ela', 'ele', 'elu'] as const).map((pronoun, index) => (
              <label
                key={pronoun}
                className={`${pronounChipClasses} cursor-pointer has-checked:bg-plant-black/60 has-checked:font-semibold`}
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
                <ChipLabel text={pronounLabels[pronoun]} />
              </label>
            ))}
          </fieldset>
          <div className={footerButtonsClasses}>
            <Button type="submit">{mutation.isPending ? 'Salvando…' : 'Salvar'}</Button>
          </div>
        </div>
        <FormMessages
          fieldError={{ id: errorId, message: error, messages: [pronounMissingMessage] }}
          error={mutation.isError ? profileFailureMessage(mutation.error) : undefined}
          errorMessages={profileFailureMessages}
          status={status.text}
          statusMessages={[pronounSavedMessage]}
          className="grid min-w-0"
        />
      </form>
    </Tile>
  );
}

const photoSavedMessage = 'Foto salva.';
const photoRemovedMessage = 'Foto removida.';
const photoUnreadableMessage = imageUnreadableMessage;
const photoUnusableMessage = 'Esta imagem não pode ser a foto. Escolha outra.';
const photoErrorMessages = [
  ...mediaFailureMessages,
  photoUnreadableMessage,
  photoUnusableMessage,
  ...profileFailureMessages,
];
const photoAccept = imageAccept;
const photoNote =
  'Os membros veem sua foto no menu, nos diários e nas conversas. Antes de guardar, o OG Lab apaga da imagem os dados escondidos, como local e aparelho.';
const photoPausedTitle = 'Envio de fotos pausado.';
const photoPausedNote = 'A equipe está revisando o espaço do OG Lab. Sua foto atual continua aparecendo.';

/**
 * The note under the photo's buttons, or, while uploads are paused (media v1, reading 8), the
 * pill that says so. Both share one grid cell and the one not shown stays there, invisible, so the
 * tile keeps the room of the taller whatever the status says.
 */
function PhotoNote({ paused }: { readonly paused: boolean }) {
  return (
    <div className="grid">
      <p aria-hidden={paused} className={`col-start-1 row-start-1 text-sm ${paused ? 'invisible' : ''}`}>
        {photoNote}
      </p>
      <p
        aria-hidden={!paused}
        className={`col-start-1 row-start-1 self-start rounded-[1.375rem] bg-plant-black/45 px-3 py-2 text-sm ${paused ? '' : 'invisible'}`}
      >
        <span className="font-semibold">{photoPausedTitle}</span> {photoPausedNote}
      </p>
    </div>
  );
}

/** What failed in a change of photo, in words: the reduction here, the upload, or the save. */
function photoFailureMessage(error: unknown): string {
  if (error instanceof UnreadableImageError) {
    return photoUnreadableMessage;
  }
  if (error instanceof ImageTooLargeError) {
    return mediaFailureMessages[0];
  }
  if (error instanceof PhotoSaveError) {
    return isProfileRefusal(error.cause, 'photoUnusable') ? photoUnusableMessage : profileFailureMessage(error.cause);
  }
  return mediaFailureMessage(error);
}

/** The upload went through and the save of the photo failed: the failure is the profile's. */
class PhotoSaveError extends Error {
  override readonly name = 'PhotoSaveError';
}

/**
 * «Foto» (profile v1, reading 13): the chosen image is reduced here to 512 px and at most 1 MiB,
 * sent as an avatar and made the photo; og-lab-be strips its metadata before it keeps it. With
 * no photo the circle shows the initials, as the account menu does.
 */
function PhotoTile({ profile }: { readonly profile: Profile }) {
  const queryClient = useQueryClient();
  const titleId = useId();
  const input = useRef<HTMLInputElement>(null);
  const photo = useProfilePhoto();
  const imageId = photo.data?.imageId ?? null;
  const url = useImageUrl(imageId);
  const status = useLiveText();
  const paused = useUploadsStatus().data?.paused === true;
  const mutation = useMutation({
    mutationFn: async (file: File | null) => {
      let id: string | null = null;
      if (file !== null) {
        const reduced = await reduceImage(file, mediaLimits.reduceTo.avatar, mediaLimits.maxBytes.avatar);
        id = (await uploadImage('avatar', reduced)).id;
      }
      try {
        return await profileApi.savePhoto(id);
      } catch (error) {
        throw new PhotoSaveError('The photo was not saved', { cause: error });
      }
    },
    onSuccess: (saved) => {
      queryClient.setQueryData(profileKeys.photo, saved);
      // The avatars beside the member's own messages read the new photo too (reading 15).
      void queryClient.invalidateQueries({ queryKey: memberPhotoKeys.all });
      status.announce(saved.imageId === null ? photoRemovedMessage : photoSavedMessage);
    },
    onError: (error) => {
      // Paused since the status was read: read it again, so the button says so too.
      if (isMediaRefusal(error, 'paused')) {
        void queryClient.invalidateQueries({ queryKey: mediaKeys.uploads });
      }
    },
    gcTime: 0,
  });

  const start = (file: File | null) => {
    if (mutation.isPending) {
      return;
    }
    mutation.reset();
    status.clear();
    mutation.mutate(file);
  };

  const choose = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (file !== undefined) {
      start(file);
    }
  };

  return (
    <Tile tone="deep-green" labelledBy={titleId} className={photoPlacement}>
      <TileTitle id={titleId}>Foto</TileTitle>
      <div className="flex flex-col items-center gap-2.5 text-center">
        {url === null ? (
          <div
            role="img"
            aria-label={imageId === null ? 'Sem foto' : 'Carregando sua foto'}
            className={`${photoCircleClasses} flex items-center justify-center bg-tile-green text-3xl font-bold text-off-white`}
          >
            {initialsOf(profile.displayName, profile.email)}
          </div>
        ) : (
          <img src={url} alt="Sua foto" className={`${photoCircleClasses} object-cover`} />
        )}
        <input ref={input} type="file" accept={photoAccept} tabIndex={-1} aria-hidden="true" className="sr-only" onChange={choose} />
        <div className="flex flex-wrap justify-center gap-2.5">
          <Button
            unavailable={paused}
            onClick={() => {
              input.current?.click();
            }}
          >
            {mutation.isPending ? 'Enviando…' : imageId === null ? 'Escolher foto' : 'Trocar foto'}
          </Button>
          {imageId !== null && (
            <Button
              variant="secondary"
              onClick={() => {
                start(null);
              }}
            >
              Remover
            </Button>
          )}
        </div>
      </div>
      <PhotoNote paused={paused} />
      <FormMessages
        error={mutation.isError ? photoFailureMessage(mutation.error) : undefined}
        errorMessages={photoErrorMessages}
        status={status.text}
        statusMessages={[photoSavedMessage, photoRemovedMessage]}
        className="grid min-w-0 md:mt-auto"
      />
    </Tile>
  );
}

const photoCircleClasses = 'size-28 rounded-full';

interface PasswordErrors {
  readonly current: string | undefined;
  readonly password: string | undefined;
  readonly confirmation: string | undefined;
}

const noPasswordErrors: PasswordErrors = { current: undefined, password: undefined, confirmation: undefined };

const currentPasswordWrongMessage = 'Senha atual incorreta.';
const currentPasswordMissingMessage = 'Digite sua senha atual.';
const currentPasswordMessages = [currentPasswordMissingMessage, currentPasswordWrongMessage];
const weakPasswordMessage = 'Escolha outra senha: esta não pode ser usada. Evite senhas comuns, seu nome ou seu e-mail.';
const confirmationMismatchMessage = 'As senhas não são iguais.';
// The new password's errors: long, and its rule is drawn under it as the checklist, so they
// show in the form's one message line rather than in a room of their own under the field.
const newPasswordMessages = [...newPasswordErrorMessages, weakPasswordMessage];

/**
 * «Senha»: the current password with «Esqueci minha senha» on its label's row, the new one with
 * the rule as a live checklist, its repetition and «Trocar senha». The passwords never reach the query client: they
 * travel through a ref, like the forced change's.
 */
function PasswordTile({ profile }: { readonly profile: Profile }) {
  const titleId = useId();
  const checklistId = useId();
  const passwordErrorId = useId();
  const currentRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmationRef = useRef<HTMLInputElement>(null);
  const pending = useRef<{ readonly current: string; readonly next: string } | null>(null);
  // Kept while an admin confirms a code (second factor v1), then sent again.
  const awaitingCode = useRef<{ readonly current: string; readonly next: string } | null>(null);
  const [codeAsked, setCodeAsked] = useState(false);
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
      awaitingCode.current = null;
      formRef.current?.reset();
      setTyped('');
      status.announce(passwordChangedMessage);
    },
    onError: (failure) => {
      if (isSecondFactorRefusal(failure, 'codeRequired')) {
        setCodeAsked(true);
        return;
      }
      awaitingCode.current = null;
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
      current: current === '' ? currentPasswordMissingMessage : undefined,
      password: newPasswordError(next),
      confirmation: confirmation === next ? undefined : confirmationMismatchMessage,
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
      awaitingCode.current = pending.current;
      mutation.mutate();
    }
  };

  const dropCode = () => {
    setCodeAsked(false);
    awaitingCode.current = null;
    mutation.reset();
  };

  const fieldRefusal =
    isProfileRefusal(mutation.error, 'currentWrong') ||
    isProfileRefusal(mutation.error, 'weak') ||
    isSecondFactorRefusal(mutation.error, 'codeRequired');
  const requestError = !mutation.isError || fieldRefusal ? undefined : passwordFailureMessage(mutation.error);

  return (
    <Tile tone="dark" labelledBy={titleId} className={passwordPlacement}>
      <TileTitle id={titleId}>Senha</TileTitle>
      <form ref={formRef} method="post" noValidate onSubmit={handleSubmit} className={tileFormClasses}>
        <p role="alert" className="sr-only">
          {fieldAlert.text}
        </p>
        {/* For password managers: the account the new password belongs to. */}
        <input type="email" name="username" autoComplete="username" value={profile.email} readOnly hidden />
        <TextField need="required"
          ref={currentRef}
          label="Senha atual"
          name="currentPassword"
          type="password"
          autoComplete="current-password"
          error={errors.current}
          errorMessages={currentPasswordMessages}
          labelAside={
            // A new document: the recovery page carries its own CSP (decisions, 2026-12-09).
            <TextLink to={forgotPasswordPath} reloadDocument className="-my-2 text-sm">
              Esqueci minha senha
            </TextLink>
          }
        />
        <div className="flex flex-col gap-2 short:gap-1.5">
          <TextField need="required"
            ref={passwordRef}
            label="Nova senha"
            name="newPassword"
            type="password"
            autoComplete="new-password"
            hint="A senha precisa ter:"
            error={errors.password}
            errorShownIn={passwordErrorId}
            onChange={(event) => {
              setTyped(event.currentTarget.value);
            }}
          />
          <PasswordChecklist id={checklistId} password={typed} />
        </div>
        <TextField need="required"
          ref={confirmationRef}
          label="Repita a nova senha"
          name="newPasswordConfirmation"
          type="password"
          autoComplete="new-password"
          error={errors.confirmation}
          errorMessages={[confirmationMismatchMessage]}
        />
        <FormFooter
          fieldError={{ id: passwordErrorId, message: errors.password, messages: newPasswordMessages }}
          error={requestError}
          errorMessages={passwordFailureMessages}
          status={status.text}
          statusMessages={[passwordChangedMessage]}
          button={mutation.isPending ? 'Trocando…' : 'Trocar senha'}
        />
      </form>
      {codeAsked && (
        <Dialog title="Confirme que é você" onDismiss={dropCode}>
          <SecondFactorConfirm
            className="mt-4"
            message="Para trocar a senha de uma conta com verificação em duas etapas, digite o código do app autenticador."
            onCancel={dropCode}
            onConfirmed={() => {
              setCodeAsked(false);
              pending.current = awaitingCode.current;
              mutation.mutate();
            }}
          />
        </Dialog>
      )}
      <SecondFactorSettings className={secondFactorRowClasses} />
      <ActivityMetrics />
      <DataExport />
      <AccountErasure />
      <LegalLinks />
    </Tile>
  );
}

const activityLabel = 'Contar minha atividade nas métricas do OG Lab';
const activityHint =
  'Os dias em que você abre o app e o que você vê entram nos números da comunidade, sem o seu nome. Desmarque para sair: o que já foi contado é apagado.';
const activityOffMessage = 'Pronto. Sua atividade não é mais contada, e o que já tinha sido contado foi apagado.';
const activityOnMessage = 'Pronto. Sua atividade volta a ser contada a partir de agora.';
const activityLoadFailedMessage = 'Não foi possível carregar esta opção agora. Tente de novo em instantes.';
const activityMessages = [activityOffMessage, activityOnMessage, activityLoadFailedMessage, ...profileFailureMessages];

/** Leaving the activity metrics (LGPD, reading 12): saved as soon as the box changes. */
function ActivityMetrics() {
  const queryClient = useQueryClient();
  const privacy = usePrivacy();
  const mutation = useMutation({
    mutationFn: (activityMetrics: boolean) => profileApi.saveActivityMetrics(activityMetrics),
    onSuccess: (saved) => {
      queryClient.setQueryData(profileKeys.privacy, saved);
    },
  });
  const saved = mutation.isSuccess ? (mutation.data.activityMetrics ? activityOnMessage : activityOffMessage) : '';
  const message = privacy.isError
    ? activityLoadFailedMessage
    : mutation.isError
      ? profileFailureMessage(mutation.error)
      : saved;

  return (
    <div className={privacyRowClasses}>
      {privacy.data === undefined ? (
        <ActivityMetricsPlaceholder />
      ) : (
        <CheckboxField
          label={activityLabel}
          hint={activityHint}
          checked={mutation.isPending ? mutation.variables : privacy.data.activityMetrics}
          onChange={(event) => {
            if (!mutation.isPending) {
              mutation.mutate(event.currentTarget.checked);
            }
          }}
        />
      )}
      <ReservedMessage role="status" messages={activityMessages} message={message} messageClassName="text-sm" />
    </div>
  );
}

/** The box's row while the choice loads: its label and hint, with a bar for the box. */
function ActivityMetricsPlaceholder() {
  return (
    <div className="flex flex-col">
      <div className="flex min-h-11 items-center gap-3">
        <TilePlaceholder className="size-5 shrink-0" />
        <span className="py-2">{activityLabel}</span>
      </div>
      <p className="pl-8 text-sm text-green-gray">{activityHint}</p>
    </div>
  );
}

const privacyRowClasses = 'mt-3 flex flex-col gap-1 border-t border-off-white/18 pt-3 short:mt-2.5 short:pt-2.5';

const exportPrompt = 'Quer uma cópia de tudo o que o OG Lab guarda sobre você, suas fotos incluídas? Baixe em um arquivo .zip.';
const exportDoneMessage = 'Pronto. O arquivo com os seus dados e as suas fotos foi baixado.';
const exportLimitMessage = 'Você já baixou seus dados várias vezes na última hora. Tente de novo mais tarde.';
const exportUnavailableMessage = 'Não foi possível preparar os seus dados agora. Tente de novo em instantes.';
const exportMessages = [exportDoneMessage, exportLimitMessage, exportUnavailableMessage];

function exportFailureMessage(error: unknown): string {
  return error instanceof HttpError && error.status === 429 ? exportLimitMessage : exportUnavailableMessage;
}

/** A copy of everything the OG Lab keeps about the account (LGPD), its photos included, as one file to download. */
function DataExport() {
  const mutation = useMutation({
    mutationFn: async () => {
      const data = await profileApi.exportData();
      const now = new Date();
      saveExport(data, await readExportImages(data, now, new AbortController().signal), now);
    },
  });
  const message = mutation.isSuccess ? exportDoneMessage : mutation.isError ? exportFailureMessage(mutation.error) : '';

  return (
    <div className={erasureRowClasses}>
      <p className="text-sm">{exportPrompt}</p>
      <Button
        variant="secondary"
        onClick={() => {
          // One export at a time: a second press while it is being prepared does nothing.
          if (!mutation.isPending) {
            mutation.mutate();
          }
        }}
      >
        {mutation.isPending ? 'Preparando…' : 'Baixar meus dados'}
      </Button>
      <ReservedMessage role="status" messages={exportMessages} message={message} messageClassName="text-sm" className="basis-full" />
    </div>
  );
}

/** The privacy notice and the terms, always at hand for a member already signed in (LGPD). */
function LegalLinks() {
  return (
    <nav aria-label="Documentos" className={`${erasureRowClasses} text-sm`}>
      <TextLink to={privacyNoticePath}>Aviso de privacidade</TextLink>
      <TextLink to={termsOfUsePath}>Termos de uso</TextLink>
    </nav>
  );
}

/** The way out of the account (LGPD): under the password, behind its own dialog with the password. */
function AccountErasure() {
  const openerRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);

  return (
    <div className={erasureRowClasses}>
      <p className="text-sm">Quer sair do OG Lab de vez? Você pode apagar sua conta e tudo o que escreveu.</p>
      <Button
        ref={openerRef}
        variant="secondary"
        onClick={() => {
          setOpen(true);
        }}
      >
        Excluir minha conta
      </Button>
      {open && (
        <ErasureDialog
          returnFocusRef={openerRef}
          onClose={() => {
            setOpen(false);
          }}
        />
      )}
    </div>
  );
}

const secondFactorRowClasses = 'mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-off-white/18 pt-3 short:mt-2.5 short:pt-2.5';

const erasureRowClasses = 'mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-off-white/18 pt-3 short:mt-2.5 short:pt-2.5';

const passwordUnavailableMessage = 'Não foi possível trocar a senha agora. Tente de novo em instantes.';

function passwordFailureMessage(error: unknown): string {
  const message = profileFailureMessage(error);
  return message.startsWith('Não foi possível salvar') ? passwordUnavailableMessage : message;
}

const passwordFailureMessages = [...profileFailureMessages, passwordUnavailableMessage];

interface FormFooterProps {
  /**
   * A field's error drawn in the footer's cell, for a field that leaves no room of its own (the
   * pronoun's chips, the new password with its checklist); its `id` describes the field.
   */
  readonly fieldError?: { readonly id: string; readonly message: string | undefined; readonly messages: readonly string[] } | undefined;
  readonly error: string | undefined;
  /** Every text `error` can be. */
  readonly errorMessages: readonly string[];
  readonly status: string;
  /** Every text `status` can be. */
  readonly statusMessages: readonly string[];
  readonly button: string;
  readonly extra?: ReactNode;
}

// The request alert, a filled pill like the tile's other inner elements (no border, owner,
// 2026-12-11); and the status line. Both `text-sm`, so the line's room stays small.
const footerAlertClasses = 'self-start rounded-[1.375rem] bg-alert-surface px-3 py-1 text-sm text-off-white';
const footerStatusClasses = 'self-start text-sm';
// The footer: the message line and the buttons share a row when the tile is wide enough, the
// line first; on a narrow tile the buttons wrap under it.
const footerRowClasses = 'flex flex-wrap items-center gap-3';
const footerCellClasses = 'grid min-w-0 flex-1 basis-56';
// From `md` a tile form fills its tile and its footer sits at the base (owner, 2026-12-11).
const tileFormClasses = 'flex flex-col gap-3 short:gap-2.5 md:flex-1';
const footerEndClasses = `${footerRowClasses} md:mt-auto`;
const footerButtonsClasses = 'ml-auto flex flex-wrap items-center justify-end gap-3';

/**
 * A tile form's end: one message line and the buttons. The request alert and the status line
 * are both live regions present from the first render, and they share one grid cell whose room
 * fits the longest text either can show, so a save, a failure or a retry never changes the tile's
 * height (design-system.md, «Layout stability»).
 */
function FormFooter({ button, extra, ...messages }: FormFooterProps) {
  return (
    <div className={footerEndClasses}>
      <FormMessages {...messages} className={footerCellClasses} />
      <div className={footerButtonsClasses}>
        {extra}
        <Button type="submit">{button}</Button>
      </div>
    </div>
  );
}

type FormMessagesProps = Omit<FormFooterProps, 'button' | 'extra'> & { readonly className: string };

/** A tile form's one message line: the field error it carries, the request alert and the status, in one reserved cell. */
function FormMessages({ fieldError, error, errorMessages, status, statusMessages, className }: FormMessagesProps) {
  useErrorToast(error);

  return (
    <div data-reserved="" className={className}>
      {fieldError !== undefined && (
        <>
          <ReservedCopies messages={fieldError.messages} className={fieldErrorClasses()} />
          <div id={fieldError.id} data-reserved-current="" className="col-start-1 row-start-1 flex min-w-0 flex-col">
            {fieldError.message !== undefined && <p className={fieldErrorClasses()}>{fieldError.message}</p>}
          </div>
        </>
      )}
      <ReservedCopies messages={errorMessages} className={footerAlertClasses} />
      <ReservedCopies messages={statusMessages} className={footerStatusClasses} />
      <div role="alert" data-reserved-current="" className="col-start-1 row-start-1 flex min-w-0 flex-col">
        {error !== undefined && <p className={footerAlertClasses}>{error}</p>}
      </div>
      <div role="status" data-reserved-current="" className="col-start-1 row-start-1 flex min-w-0 flex-col">
        {status !== '' && <p className={footerStatusClasses}>{status}</p>}
      </div>
    </div>
  );
}

/** The password rule as a live checklist: five lines whose marks change, never their size. */
function PasswordChecklist({ id, password }: { readonly id?: string; readonly password: string }) {
  return (
    <ul id={id} aria-label="A senha precisa ter" className="grid grid-cols-[repeat(auto-fill,minmax(10.5rem,1fr))] gap-x-3 gap-y-1.5">
      {passwordChecks(password).map((check) => (
        <li key={check.id} className={`flex items-center gap-2 text-sm ${check.met ? '' : 'text-green-gray'}`}>
          <span aria-hidden="true" className={`w-4 text-center ${check.met ? 'text-success-green' : ''}`}>
            {check.met ? '✓' : '○'}
          </span>
          {check.label}
          <span className="sr-only">{check.met ? ', cumprido' : ', falta'}</span>
        </li>
      ))}
    </ul>
  );
}

/**
 * A chip's name, as wide as its semibold form: the checked chip turns semibold, and the room the
 * bold takes is kept by an invisible copy, so checking never widens the chip or wraps the row.
 */
function ChipLabel({ text }: { readonly text: string }) {
  return (
    <span
      data-text={text}
      className="inline-flex flex-col after:invisible after:h-0 after:overflow-hidden after:font-semibold after:content-[attr(data-text)]"
    >
      {text}
    </span>
  );
}

// Filled, no border (owner, 2026-12-11): the checked chip is darker and semibold, and its radio
// shows the choice, so it never rests on colour alone.
const pronounChipClasses =
  'flex min-h-11 items-center gap-2 rounded-[1.375rem] border border-transparent bg-plant-black/25 px-4';

/** A field's room while the profile loads: its label, a still bar for the input and its error's room. */
function FieldPlaceholder({
  label,
  errorMessages,
  aside,
}: {
  readonly label: string;
  readonly errorMessages: readonly string[];
  /** A still bar for the control on the label's row, as `TextField`'s `labelAside`. */
  readonly aside?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2 short:gap-1.5">
      {aside === undefined ? (
        <span className="font-semibold">{label}</span>
      ) : (
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <span className="font-semibold">{label}</span>
          {aside}
        </div>
      )}
      <TilePlaceholder className="h-11.5" />
      <ReservedMessage messages={errorMessages} messageClassName={fieldErrorClasses()} />
    </div>
  );
}

interface FooterPlaceholderProps {
  readonly fieldErrorMessages?: readonly string[];
  readonly errorMessages: readonly string[];
  readonly statusMessages: readonly string[];
  readonly extra?: ReactNode;
}

/** A form footer's room while the profile loads: its message line and a still bar for the button. */
function FooterPlaceholder({ fieldErrorMessages = [], errorMessages, statusMessages, extra }: FooterPlaceholderProps) {
  return (
    <div className={footerEndClasses}>
      <div className={footerCellClasses}>
        <ReservedCopies messages={fieldErrorMessages} className={fieldErrorClasses()} />
        <ReservedCopies messages={errorMessages} className={footerAlertClasses} />
        <ReservedCopies messages={statusMessages} className={footerStatusClasses} />
      </div>
      <div className={footerButtonsClasses}>
        {extra}
        <TilePlaceholder className="h-11.5 w-28" />
      </div>
    </div>
  );
}

function IdentityTilePlaceholder() {
  const titleId = useId();
  return (
    <Tile tone="green" labelledBy={titleId} className={identityPlacement}>
      <TileTitle id={titleId}>Nome e apelido</TileTitle>
      <div className={tileFormClasses}>
        <FieldPlaceholder label="Nome · só membros veem" errorMessages={displayNameErrorMessages} />
        <div className="flex flex-col gap-2 short:gap-1.5">
          <span className="font-semibold">Apelido</span>
          <TilePlaceholder className="h-11.5" />
          <ReservedMessage messages={nicknameErrorMessages} messageClassName={fieldErrorClasses()} />
          <NicknameWarning />
        </div>
        <FooterPlaceholder errorMessages={profileFailureMessages} statusMessages={[identitySavedMessage]} />
      </div>
    </Tile>
  );
}

function PhotoTilePlaceholder() {
  const titleId = useId();
  return (
    <Tile tone="deep-green" labelledBy={titleId} className={photoPlacement}>
      <TileTitle id={titleId}>Foto</TileTitle>
      <div className="flex flex-col items-center gap-2.5">
        <TilePlaceholder className={photoCircleClasses} />
        <TilePlaceholder className="h-11.5 w-36" />
      </div>
      <PhotoNote paused={false} />
      <div className={`${footerCellClasses} md:mt-auto`}>
        <ReservedCopies messages={photoErrorMessages} className={footerAlertClasses} />
        <ReservedCopies messages={[photoSavedMessage, photoRemovedMessage]} className={footerStatusClasses} />
      </div>
    </Tile>
  );
}

function PronounTilePlaceholder() {
  const titleId = useId();
  return (
    <Tile tone="deep-green" labelledBy={titleId} className={pronounPlacement}>
      <TileTitle id={titleId}>Pronome</TileTitle>
      <div className="flex flex-col gap-0.5 text-sm">
        <p>Usado para falar com você no OG Lab.</p>
        <TilePlaceholder className="h-5 w-56" />
      </div>
      <div className={tileFormClasses}>
        <div className={footerEndClasses}>
          <div className="flex flex-wrap gap-2">
            {(['ela', 'ele', 'elu'] as const).map((pronoun) => (
              <span key={pronoun} aria-hidden="true" className={`${pronounChipClasses} text-transparent`}>
                <span className="size-5" />
                <ChipLabel text={pronounLabels[pronoun]} />
              </span>
            ))}
          </div>
          <div className={footerButtonsClasses}>
            <TilePlaceholder className="h-11.5 w-28" />
          </div>
        </div>
        <div className="grid min-w-0">
          <ReservedCopies messages={[pronounMissingMessage]} className={fieldErrorClasses()} />
          <ReservedCopies messages={profileFailureMessages} className={footerAlertClasses} />
          <ReservedCopies messages={[pronounSavedMessage]} className={footerStatusClasses} />
        </div>
      </div>
    </Tile>
  );
}

function PasswordTilePlaceholder() {
  const titleId = useId();
  return (
    <Tile tone="dark" labelledBy={titleId} className={passwordPlacement}>
      <TileTitle id={titleId}>Senha</TileTitle>
      <div className={tileFormClasses}>
        <FieldPlaceholder label="Senha atual" errorMessages={currentPasswordMessages} aside={<TilePlaceholder className="h-7 w-36 self-center" />} />
        <div className="flex flex-col gap-2 short:gap-1.5">
          <div className="flex flex-col gap-2 short:gap-1.5">
            <span className="font-semibold">Nova senha</span>
            <TilePlaceholder className="h-11.5" />
            <p className="text-sm text-green-gray">A senha precisa ter:</p>
          </div>
          <PasswordChecklist password="" />
        </div>
        <FieldPlaceholder label="Repita a nova senha" errorMessages={[confirmationMismatchMessage]} />
        <FooterPlaceholder
          fieldErrorMessages={newPasswordMessages}
          errorMessages={passwordFailureMessages}
          statusMessages={[passwordChangedMessage]}
        />
      </div>
      <div className={privacyRowClasses}>
        <ActivityMetricsPlaceholder />
        <ReservedMessage messages={activityMessages} messageClassName="text-sm" />
      </div>
      <div className={erasureRowClasses}>
        <p className="text-sm">{exportPrompt}</p>
        <TilePlaceholder className="h-11.5 w-44" />
        <ReservedMessage messages={exportMessages} messageClassName="text-sm" className="basis-full" />
      </div>
      <div className={erasureRowClasses}>
        <p className="text-sm">Quer sair do OG Lab de vez? Você pode apagar sua conta e tudo o que escreveu.</p>
        <TilePlaceholder className="h-11.5 w-48" />
      </div>
      <LegalLinks />
    </Tile>
  );
}

function readField(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === 'string' ? value : '';
}
