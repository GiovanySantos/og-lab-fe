import { useMutation } from '@tanstack/react-query';
import { type SubmitEvent, useId, useLayoutEffect, useRef, useState } from 'react';

import { failedTitle, fieldTitle, showErrorToast } from '../../components/errorToast';
import { fieldLabel } from '../../components/useFieldAlert';
import { fieldFillClasses } from '../../components/fieldErrorClasses';
import { useLiveText } from '../../components/useLiveText';
import { cleanText, messageCountFrom, messageMax, messageTextError, textLength } from '../diarios/api/diariesContract';
import { DiaryIcon } from '../diarios/diaryIcons';
import { AttachPhotoButton, PhotoFileInput, PhotoPausedNote, PhotoRow } from './PhotoAttach';
import { type ChosenPhoto, photoUploadFailure, useChosenPhoto } from './useChosenPhoto';

/** The box grows with its text up to about five lines, then scrolls inside. */
const maxBoxHeight = 132;

function countText(count: number): string {
  const over = count > messageMax;
  return `${count.toLocaleString('pt-BR')} de ${messageMax.toLocaleString('pt-BR')} caracteres${over ? ', acima do limite' : ''}`;
}

interface MessageComposerProps<T> {
  /** The box's name, read by screen readers: «Mensagem», «Resposta». */
  readonly label: string;
  /** The box's placeholder with no photo; with one it reads «Legenda (opcional)». */
  readonly placeholder: string;
  /** The send button's name and, from `md`, its text: «Enviar», «Responder». */
  readonly submitLabel: string;
  /** Posts the text, with the id of the photo's upload when one is attached. */
  readonly send: (text: string, imageId: string | null) => Promise<T>;
  /** The message posted: it joins the feed. */
  readonly onSent: (sent: T) => void;
  /** The pt-BR text of a failed post. */
  readonly failureMessage: (error: unknown) => string;
  /** The post's 422 `image-unusable.json`: the photo must be chosen again. */
  readonly isImageUnusable: (error: unknown) => boolean;
}

/**
 * The text box under a feed (docs/specs/diaries.md, «Messages»), Diários' and Discussões': 1 to
 * 4000 characters, Enter sends and Shift+Enter breaks the line. «Anexar foto», inside the box on
 * its left, attaches one photo (docs/decisions/2026-12-23-diary-images.md and
 * 2026-12-23-discussion-images.md): reduced here to 2048 px and 5 MiB, shown in a row above the
 * box with «Remover foto», then sent with `use=message` and posted with the text, which becomes
 * an optional caption. An image pasted into the box (Ctrl+V, ⌘V) is attached the same way. The line under it takes no room until it has something to say: the count
 * near the limit («3.600 de 4.000 caracteres») or why a message was not sent. While uploads are
 * paused (media v1, reading 8), «Anexar foto» is unavailable and a pill above the box says so;
 * text still sends, and a photo chosen before the pause gets the pause's own message when its
 * upload is refused (507). Then the feed above gives way inside the tile, which keeps its size
 * (owner, 2026-12-11).
 */
export function MessageComposer<T>({ label, placeholder, submitLabel, send, onSent, failureMessage, isImageUnusable }: MessageComposerProps<T>) {
  const fieldId = useId();
  const lineId = `${fieldId}-linha`;
  const pausedId = `${fieldId}-pausa`;
  const boxRef = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | undefined>(undefined);
  const alert = useLiveText();
  const chosen = useChosenPhoto({
    onStart: () => {
      setError(undefined);
      alert.clear();
    },
    onFail: (message) => {
      fail(message);
    },
  });
  const { photo } = chosen;

  const post = useMutation({
    mutationFn: async ({ message, attached }: { readonly message: string; readonly attached: ChosenPhoto | null }) =>
      send(message, attached === null ? null : await chosen.upload(attached)),
    onSuccess: (sent) => {
      onSent(sent);
      setText('');
      chosen.remove();
    },
    onError: (failure) => {
      chosen.settleFailure(failure, isImageUnusable(failure));
      fail(photoUploadFailure(failure) ?? failureMessage(failure));
    },
  });

  const busy = post.isPending || chosen.preparing;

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
    post.mutate({ message: cleanText(text), attached: photo });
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
      {chosen.paused && <PhotoPausedNote id={pausedId} />}
      {(photo !== null || chosen.preparing) && (
        <PhotoRow
          photo={photo}
          preparing={chosen.preparing}
          sending={post.isPending}
          onRemove={() => {
            chosen.remove();
            boxRef.current?.focus();
          }}
        />
      )}
      <div className="flex items-end gap-2">
        <PhotoFileInput chosen={chosen} />
        <label htmlFor={fieldId} className="sr-only">
          {label}
        </label>
        {/* «Anexar foto» sits inside the box, on its left, so the box keeps its width on a phone. */}
        <div className="relative flex min-w-0 flex-1">
          <textarea
            ref={boxRef}
            id={fieldId}
            rows={1}
            value={text}
            placeholder={photo === null ? placeholder : 'Legenda (opcional)'}
            aria-describedby={lineId}
            aria-invalid={error === undefined ? undefined : true}
            onChange={(event) => {
              setText(event.currentTarget.value);
              if (error !== undefined) {
                setError(undefined);
              }
            }}
            onPaste={(event) => {
              // While a message is posted its photo stays as it is.
              if (!post.isPending) {
                chosen.paste(event);
              }
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                submit();
              }
            }}
            className={`min-h-11 min-w-0 flex-1 resize-none rounded-[1.375rem] py-2.5 pr-4.5 pl-12 leading-6 placeholder:truncate ${fieldFillClasses}`}
          />
          <span className={`absolute bottom-1 left-1.5 text-plant-black ${busy || chosen.paused ? 'opacity-50' : ''}`}>
            <AttachPhotoButton chosen={chosen} busy={busy} pausedId={pausedId} />
          </span>
        </div>
        <button
          type="submit"
          aria-label={submitLabel}
          className="inline-flex h-11 flex-none cursor-pointer items-center gap-2 rounded-[1.375rem] border border-transparent bg-success-green px-4 text-button font-semibold text-plant-black hover:bg-botanical-green"
        >
          <DiaryIcon name="send" />
          <span aria-hidden="true" className="max-md:hidden">
            {post.isPending ? 'Enviando…' : submitLabel}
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
        {chosen.preparing ? 'Preparando foto…' : post.isPending ? (photo === null ? 'Enviando…' : 'Enviando foto…') : ''}
      </p>
    </form>
  );
}
