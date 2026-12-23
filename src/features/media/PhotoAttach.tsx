import type { ReactNode } from 'react';

import { IconButton } from '../../components/IconButton';
import { DiaryIcon } from '../diarios/diaryIcons';
import { imageAccept } from './api/mediaContract';
import type { ChosenPhoto, ChosenPhotoState } from './useChosenPhoto';

/** The note beside a chosen photo; on a phone its second sentence takes the row's whole width. */
const photoLimitNote = 'Até 1 foto por mensagem.';
const photoPrivacyNote = 'O OG Lab apaga da foto os dados escondidos, como local e aparelho.';
/** While uploads are paused (media v1, reading 8); text still sends. */
export const photoPausedNote = 'Envio de fotos pausado enquanto a equipe revisa o espaço.';

/** The hidden file input behind «Anexar foto» (JPEG, PNG, WebP, HEIC, HEIF). */
export function PhotoFileInput({ chosen: { inputRef, choose } }: { readonly chosen: ChosenPhotoState }) {
  return (
    <input
      ref={inputRef}
      type="file"
      accept={imageAccept}
      tabIndex={-1}
      aria-hidden="true"
      className="sr-only"
      onChange={(event) => {
        void choose(event);
      }}
    />
  );
}

/**
 * «Anexar foto»: a `sm` `IconButton`, dark on the light field, faded while it cannot be used.
 * While uploads are paused it stays focusable (`aria-disabled`), described by `pausedId`, so
 * focus never drops, and a press does nothing.
 */
export function AttachPhotoButton({
  chosen,
  busy,
  pausedId,
}: {
  readonly chosen: ChosenPhotoState;
  readonly busy: boolean;
  readonly pausedId: string;
}) {
  return (
    <IconButton
      size="sm"
      tooltip="above"
      label="Anexar foto"
      icon={<DiaryIcon name="image" size={20} />}
      disabled={busy}
      aria-disabled={chosen.paused ? true : undefined}
      aria-describedby={chosen.paused ? pausedId : undefined}
      className="aria-disabled:cursor-default aria-disabled:hover:bg-transparent aria-disabled:active:bg-transparent forced-colors:aria-disabled:text-[GrayText]"
      onClick={chosen.pick}
    />
  );
}

/** The pill above the box while uploads are paused (`plant-black` at 45 %, 22 px radius, 13 px). */
export function PhotoPausedNote({ id }: { readonly id: string }) {
  return (
    <p id={id} data-composer-paused="" className="self-start rounded-[1.375rem] bg-plant-black/45 px-3 py-1.5 text-[0.8125rem]">
      {photoPausedNote}
    </p>
  );
}

interface PhotoRowProps {
  readonly photo: ChosenPhoto | null;
  readonly preparing: boolean;
  /** The message is being posted: the thumbnail fades and «Remover foto» goes. */
  readonly sending: boolean;
  readonly onRemove: () => void;
  /**
   * With no photo yet, the row stays as an invitation of the same size, «Foto (opcional)» with
   * this action at its end («Nova discussão»); without it the row shows only with a photo.
   */
  readonly emptyAction?: ReactNode;
  /** Uploads are paused: the empty row says so instead of the limit, under this id (`AttachPhotoButton`'s `pausedId`). */
  readonly paused?: boolean;
  readonly pausedId?: string | undefined;
}

/**
 * The chosen photo in a row (`plant-black` at 30 %, 22 px radius): a 56 px thumbnail (48 px on
 * a phone), «Foto anexada» («Preparando foto…», «Enviando foto…»), the limit and the privacy
 * note, and «Remover foto».
 */
export function PhotoRow({ photo, preparing, sending, onRemove, emptyAction, paused = false, pausedId }: PhotoRowProps) {
  const empty = photo === null && !preparing;

  return (
    <div
      data-composer-photo=""
      className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[1.375rem] border border-transparent bg-plant-black/30 p-2 pr-3 max-md:pr-2"
    >
      {photo === null ? (
        <span
          aria-hidden="true"
          className={`flex size-14 flex-none items-center justify-center rounded-2xl bg-plant-black/40 text-green-gray max-md:size-12 ${preparing ? 'motion-safe:animate-pulse' : ''}`}
        >
          <DiaryIcon name="image" />
        </span>
      ) : (
        <img
          src={photo.url}
          alt="Foto escolhida"
          className={`size-14 flex-none rounded-2xl object-cover max-md:size-12 ${sending ? 'opacity-50' : ''}`}
        />
      )}
      <div className="min-w-0 flex-1">
        <p className="text-[0.9375rem] font-semibold">
          {empty ? 'Foto (opcional)' : photo === null ? 'Preparando foto…' : sending ? 'Enviando foto…' : 'Foto anexada'}
        </p>
        <p id={empty && paused ? pausedId : undefined} className="text-[0.8125rem] text-green-gray">
          {empty && paused ? (
            photoPausedNote
          ) : (
            <>
              {photoLimitNote}
              <span className="max-md:hidden"> {photoPrivacyNote}</span>
            </>
          )}
        </p>
      </div>
      {photo !== null && !sending && (
        <IconButton size="sm" tooltip="above" label="Remover foto" icon={<DiaryIcon name="close" size={20} />} onClick={onRemove} />
      )}
      {empty && emptyAction}
      {!(empty && paused) && <p className="basis-full px-1 pb-0.5 text-xs text-green-gray md:hidden">{photoPrivacyNote}</p>}
    </div>
  );
}
