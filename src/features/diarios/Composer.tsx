import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type ChangeEvent, type SubmitEvent, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';

import { failedTitle, fieldTitle, showErrorToast } from '../../components/errorToast';
import { fieldLabel } from '../../components/useFieldAlert';
import { fieldFillClasses } from '../../components/fieldErrorClasses';
import { IconButton } from '../../components/IconButton';
import { useLiveText } from '../../components/useLiveText';
import { mediaKeys, uploadImage, useUploadsStatus } from '../media/api/mediaApi';
import {
  imageAccept,
  imageUnreadableMessage,
  isMediaRefusal,
  mediaFailureMessage,
  mediaFailureMessages,
  mediaLimits,
} from '../media/api/mediaContract';
import { ImageTooLargeError, reduceImage } from '../media/reduceImage';
import { appendMessage, diariesApi, diaryKeys } from './api/diariesApi';
import {
  cleanText,
  isDiaryRefusal,
  messageCountFrom,
  messageMax,
  messageTextError,
  sendFailureMessage,
  textLength,
} from './api/diariesContract';
import { DiaryIcon } from './diaryIcons';

/** A photo chosen and reduced, waiting in the composer, with the address of its thumbnail. */
interface ChosenPhoto {
  readonly blob: Blob;
  readonly url: string;
}

/** The upload of a chosen photo failed: the failure is media v1's, not the post's. */
class PhotoUploadError extends Error {
  override readonly name = 'PhotoUploadError';
}

/** The note beside a chosen photo; on a phone its second sentence takes the row's whole width. */
const photoLimitNote = 'Até 1 foto por mensagem.';
const photoPrivacyNote = 'O OG Lab apaga da foto os dados escondidos, como local e aparelho.';
/** Above the box while uploads are paused (media v1, reading 8); text still sends. */
const photoPausedNote = 'Envio de fotos pausado enquanto a equipe revisa o espaço.';

/** The box grows with its text up to about five lines, then scrolls inside. */
const maxBoxHeight = 132;

function countText(count: number): string {
  const over = count > messageMax;
  return `${count.toLocaleString('pt-BR')} de ${messageMax.toLocaleString('pt-BR')} caracteres${over ? ', acima do limite' : ''}`;
}

/**
 * The text box under the feed (docs/specs/diaries.md, «Messages»): 1 to 4000 characters, Enter
 * sends and Shift+Enter breaks the line. «Anexar foto», inside the box on its left, attaches one
 * photo (docs/decisions/2026-12-23-diary-images.md): reduced here to 2048 px and 5 MiB, shown in
 * a row above the box with «Remover foto», then sent with `use=message` and posted with the text,
 * which becomes an optional caption. The line under it takes no room until it has something
 * to say: the count near the limit («3.600 de 4.000 caracteres») or why a message was not sent.
 * While uploads are paused (media v1, reading 8), «Anexar foto» is unavailable and a pill above
 * the box says so; text still sends, and a photo chosen before the pause gets the pause's own
 * message when its upload is refused (507). Then the feed above gives way inside the tile, which
 * keeps its size (owner, 2026-12-11).
 */
export function Composer({ diaryId }: { readonly diaryId: string }) {
  const queryClient = useQueryClient();
  const fieldId = useId();
  const lineId = `${fieldId}-linha`;
  const pausedId = `${fieldId}-pausa`;
  const paused = useUploadsStatus().data?.paused === true;
  const boxRef = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | undefined>(undefined);
  const alert = useLiveText();
  const fileRef = useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = useState<ChosenPhoto | null>(null);
  const [preparing, setPreparing] = useState(false);
  /** The chosen photo's upload, kept so a post that failed for another reason does not send it twice. */
  const uploaded = useRef<{ readonly photo: ChosenPhoto; readonly id: string } | null>(null);

  // The thumbnail's address lives as long as its photo.
  useEffect(
    () => () => {
      if (photo !== null) {
        URL.revokeObjectURL(photo.url);
      }
    },
    [photo],
  );

  const send = useMutation({
    mutationFn: async ({ message, attached }: { readonly message: string; readonly attached: ChosenPhoto | null }) => {
      if (attached === null) {
        return diariesApi.send(diaryId, message);
      }
      let imageId = uploaded.current?.photo === attached ? uploaded.current.id : null;
      if (imageId === null) {
        try {
          imageId = (await uploadImage('message', attached.blob)).id;
        } catch (failure) {
          throw new PhotoUploadError('The photo was not sent', { cause: failure });
        }
        uploaded.current = { photo: attached, id: imageId };
      }
      return diariesApi.send(diaryId, message, imageId);
    },
    onSuccess: (sent) => {
      appendMessage(queryClient, diaryId, sent);
      void queryClient.invalidateQueries({ queryKey: diaryKeys.lists });
      setText('');
      setPhoto(null);
      uploaded.current = null;
    },
    onError: (failure) => {
      if (failure instanceof PhotoUploadError) {
        // Paused since the status was read: read it again, so «Anexar foto» says so too.
        if (isMediaRefusal(failure.cause, 'paused')) {
          void queryClient.invalidateQueries({ queryKey: mediaKeys.uploads });
        }
        fail(mediaFailureMessage(failure.cause));
        return;
      }
      // The image can no longer be attached (expired, say): it must be chosen again.
      if (isDiaryRefusal(failure, 'imageUnusable')) {
        setPhoto(null);
        uploaded.current = null;
      }
      fail(sendFailureMessage(failure));
    },
  });

  const choose = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (file === undefined) {
      return;
    }
    setError(undefined);
    alert.clear();
    setPreparing(true);
    try {
      const blob = await reduceImage(file, mediaLimits.reduceTo.message, mediaLimits.maxBytes.message);
      uploaded.current = null;
      setPhoto({ blob, url: URL.createObjectURL(blob) });
    } catch (failure) {
      fail(failure instanceof ImageTooLargeError ? mediaFailureMessages[0] : imageUnreadableMessage);
    } finally {
      setPreparing(false);
    }
  };

  const busy = send.isPending || preparing;

  // The box follows its text's height, within its bounds; the tile never changes size. The height
  // is a border box, so it adds the borders to `scrollHeight`, which leaves them out: without them
  // the text overflowed by 2 px and Windows drew a scrollbar on an empty box (owner, 2026-12-11).
  // The scrollbar only shows once the text passes the maximum.
  useLayoutEffect(() => {
    const box = boxRef.current;

    if (box !== null) {
      box.style.height = 'auto';
      const content = box.scrollHeight + box.offsetHeight - box.clientHeight;
      box.style.height = `${String(Math.min(Math.max(content, 44), maxBoxHeight))}px`;
      box.style.overflowY = content > maxBoxHeight ? 'auto' : 'hidden';
    }
  }, [text]);

  function fail(message: string, title: string = failedTitle) {
    setError(message);
    alert.announce(message);
    showErrorToast({ title, detail: message });
  }

  const submit = () => {
    if (busy) {
      return;
    }
    const refused = messageTextError(text, photo !== null);

    if (refused !== undefined) {
      fail(refused, fieldTitle(fieldLabel(boxRef.current)));
      return;
    }
    setError(undefined);
    alert.clear();
    send.mutate({ message: cleanText(text), attached: photo });
  };

  const count = textLength(text);
  const line = error ?? (count >= messageCountFrom ? countText(count) : '');

  return (
    <form
      noValidate
      onSubmit={(event: SubmitEvent<HTMLFormElement>) => {
        event.preventDefault();
        submit();
      }}
      className="flex flex-none flex-col gap-1"
    >
      {paused && (
        <p
          id={pausedId}
          data-composer-paused=""
          className="self-start rounded-[1.375rem] bg-plant-black/45 px-3 py-1.5 text-[0.8125rem]"
        >
          {photoPausedNote}
        </p>
      )}
      {(photo !== null || preparing) && (
        <div
          data-composer-photo=""
          className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[1.375rem] border border-transparent bg-plant-black/30 p-2 pr-3 max-md:pr-2"
        >
          {photo === null ? (
            <span
              aria-hidden="true"
              className="flex size-14 flex-none items-center justify-center rounded-2xl bg-plant-black/40 text-green-gray motion-safe:animate-pulse max-md:size-12"
            >
              <DiaryIcon name="image" />
            </span>
          ) : (
            <img
              src={photo.url}
              alt="Foto escolhida"
              className={`size-14 flex-none rounded-2xl object-cover max-md:size-12 ${send.isPending ? 'opacity-50' : ''}`}
            />
          )}
          <div className="min-w-0 flex-1">
            <p className="text-[0.9375rem] font-semibold">
              {photo === null ? 'Preparando foto…' : send.isPending ? 'Enviando foto…' : 'Foto anexada'}
            </p>
            <p className="text-[0.8125rem] text-green-gray">
              {photoLimitNote}
              <span className="max-md:hidden"> {photoPrivacyNote}</span>
            </p>
          </div>
          {photo !== null && !send.isPending && (
            <IconButton
              size="sm"
              tooltip="above"
              label="Remover foto"
              icon={<DiaryIcon name="close" size={20} />}
              onClick={() => {
                setPhoto(null);
                uploaded.current = null;
                boxRef.current?.focus();
              }}
            />
          )}
          <p className="basis-full px-1 pb-0.5 text-xs text-green-gray md:hidden">
            {photoPrivacyNote}
          </p>
        </div>
      )}
      <div className="flex items-end gap-2">
        <input
          ref={fileRef}
          type="file"
          accept={imageAccept}
          tabIndex={-1}
          aria-hidden="true"
          className="sr-only"
          onChange={(event) => {
            void choose(event);
          }}
        />
        <label htmlFor={fieldId} className="sr-only">
          Mensagem
        </label>
        {/* «Anexar foto» sits inside the box, on its left, so the box keeps its width on a phone. */}
        <div className="relative flex min-w-0 flex-1">
          <textarea
            ref={boxRef}
            id={fieldId}
            rows={1}
            value={text}
            placeholder={photo === null ? 'Escreva no diário' : 'Legenda (opcional)'}
            aria-describedby={lineId}
            aria-invalid={error === undefined ? undefined : true}
            onChange={(event) => {
              setText(event.currentTarget.value);
              if (error !== undefined) {
                setError(undefined);
              }
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                submit();
              }
            }}
            className={`min-h-11 min-w-0 flex-1 resize-none rounded-[1.375rem] py-2.5 pr-4.5 pl-12 leading-6 ${fieldFillClasses}`}
          />
          {/* Dark on the light field, as the search's magnifier; faded while it cannot be used. While
              paused it stays focusable (`aria-disabled`), described by the pill, so focus never drops. */}
          <span className={`absolute bottom-1 left-1.5 text-plant-black ${busy || paused ? 'opacity-50' : ''}`}>
            <IconButton
              size="sm"
              tooltip="above"
              label="Anexar foto"
              icon={<DiaryIcon name="image" size={20} />}
              disabled={busy}
              aria-disabled={paused ? true : undefined}
              aria-describedby={paused ? pausedId : undefined}
              className="aria-disabled:cursor-default aria-disabled:hover:bg-transparent aria-disabled:active:bg-transparent forced-colors:aria-disabled:text-[GrayText]"
              onClick={() => {
                if (!paused) {
                  fileRef.current?.click();
                }
              }}
            />
          </span>
        </div>
        <button
          type="submit"
          aria-label="Enviar"
          className="inline-flex h-11 flex-none cursor-pointer items-center gap-2 rounded-[1.375rem] border border-transparent bg-success-green px-4 text-button font-semibold text-plant-black hover:bg-botanical-green"
        >
          <DiaryIcon name="send" />
          <span aria-hidden="true" className="max-md:hidden">
            {send.isPending ? 'Enviando…' : 'Enviar'}
          </span>
        </button>
      </div>
      <p
        id={lineId}
        data-composer-line=""
        className={`pl-4.5 text-[0.8125rem] empty:hidden ${error === undefined ? 'text-green-gray' : 'font-semibold text-og-gold'}`}
      >
        {line}
      </p>
      <p role="alert" className="sr-only">
        {alert.text}
      </p>
      <p role="status" className="sr-only">
        {preparing ? 'Preparando foto…' : send.isPending ? (photo === null ? 'Enviando…' : 'Enviando foto…') : ''}
      </p>
    </form>
  );
}
