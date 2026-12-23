import { useState } from 'react';

import { Button } from '../../components/Button';
import { Dialog } from '../../components/Dialog';
import { useImage } from '../media/api/mediaApi';
import { formatDiaryDay, formatDiaryTime } from './api/diaryDates';
import type { MessageImage } from './api/diaryFields';
import { authorTone } from './authorTones';
import { DiaryIcon } from './diaryIcons';

/** What a photo message shows: who sent it, its image, its text (`""` for a photo alone) and its times. */
export interface PhotoMessage {
  readonly author: { readonly nickname: string };
  readonly text: string;
  readonly image: MessageImage;
  readonly createdAt: string;
  readonly editedAt: string | null;
}

/**
 * How large the photo is drawn. `feed`: 320 px wide from `md`, the column's whole width on a
 * phone, at most 360 px tall; `thumb`: 192 px wide, at most 240 px tall («Denúncias»).
 */
export type PhotoSize = 'feed' | 'thumb';

const sizeClasses: Readonly<Record<PhotoSize, string>> = {
  feed: 'w-80 max-h-90 max-md:w-full',
  thumb: 'w-48 max-h-60',
};

/** The photo's accessible name: the nickname is not drawn over a photo, so its name carries it. */
function photoName(nickname: string): string {
  return `Foto de @${nickname}`;
}

/**
 * A message that carries a photo (docs/decisions/2026-12-23-diary-images.md): the photo is the
 * message, as WhatsApp shows one, with no bubble, header or footer around it; then its text, if
 * any, as a bubble of its own under it. The nickname is read, not drawn: the avatar beside it
 * and the photo's name say who sent it.
 */
export function PhotoMessageBody({ message, size = 'feed' }: { readonly message: PhotoMessage; readonly size?: PhotoSize }) {
  const { nickname } = message.author;

  return (
    <div className={`flex min-w-0 flex-col items-start gap-1 ${size === 'feed' ? 'max-md:flex-1' : ''}`}>
      <p className="sr-only">@{nickname}</p>
      <MessagePhoto message={message} size={size} />
      {message.text !== '' && (
        <p
          data-photo-caption=""
          className={`min-w-0 max-w-[min(40rem,100%)] rounded-[1.375rem] border border-transparent px-4 py-2.5 whitespace-pre-wrap wrap-anywhere ${authorTone(nickname)}`}
        >
          {message.text}
        </p>
      )}
    </div>
  );
}

/**
 * The photo alone, with the app's 22 px radius, cropped to fill (`object-cover`). Its room is
 * reserved from the image's own width and height before the bytes arrive (a pulsing placeholder
 * of the same size), so nothing in the feed moves when it shows. The time, and «editada» after
 * an edit, sit over its bottom right corner in a small dark pill. A press opens the viewer.
 */
export function MessagePhoto({ message, size = 'feed' }: { readonly message: PhotoMessage; readonly size?: PhotoSize }) {
  const { url, failed } = useImage(message.image.id);
  const [open, setOpen] = useState(false);
  const name = photoName(message.author.nickname);

  return (
    <div
      data-message-photo=""
      style={{ aspectRatio: `${String(message.image.width)} / ${String(message.image.height)}` }}
      className={`relative max-w-full flex-none overflow-hidden rounded-[1.375rem] bg-plant-black/40 ${sizeClasses[size]}`}
    >
      {url === null ? (
        <span
          role="img"
          aria-label={failed ? `${name}: não foi possível carregar` : `${name}: carregando`}
          className="flex size-full flex-col items-center justify-center gap-1 text-green-gray"
        >
          {!failed && <span aria-hidden="true" className="absolute inset-0 bg-off-white/6 motion-safe:animate-pulse" />}
          <DiaryIcon name={failed ? 'alert' : 'image'} size={28} />
          {failed && (
            <span aria-hidden="true" className="text-sm">
              Foto indisponível
            </span>
          )}
        </span>
      ) : (
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={() => {
            setOpen(true);
          }}
          className="block size-full cursor-zoom-in rounded-[1.375rem] -outline-offset-4"
        >
          <img src={url} alt={name} className="size-full object-cover" />
          <span className="sr-only">, ampliar</span>
        </button>
      )}
      <span className="pointer-events-none absolute right-2 bottom-2 rounded-full bg-plant-black/75 px-2 py-0.5 text-xs leading-5 whitespace-nowrap text-off-white forced-colors:border forced-colors:border-[CanvasText]">
        {message.editedAt !== null && 'editada · '}
        <time dateTime={message.createdAt}>{formatDiaryTime(message.createdAt)}</time>
      </span>
      {open && url !== null && (
        <PhotoViewer
          url={url}
          message={message}
          onClose={() => {
            setOpen(false);
          }}
        />
      )}
    </div>
  );
}

/**
 * The photo whole, fitted to the window (`full` dialog): «Foto de @apelido», the day and time it
 * was sent, the photo as large as the room allows without cropping, and «Fechar». Escape closes.
 */
function PhotoViewer({ url, message, onClose }: { readonly url: string; readonly message: PhotoMessage; readonly onClose: () => void }) {
  const { width, height } = message.image;

  return (
    <Dialog
      title={photoName(message.author.nickname)}
      size="full"
      onDismiss={onClose}
      footer={
        <Button variant="secondary" onClick={onClose}>
          Fechar
        </Button>
      }
    >
      <div className="flex h-full min-h-0 flex-col gap-3">
        <p className="text-sm text-green-gray">
          {formatDiaryDay(message.createdAt)} às {formatDiaryTime(message.createdAt)}
        </p>
        {/* A size container: the photo takes the largest width whose height still fits, so its
            rounded corners are the photo's own, never a letterbox's. */}
        <div className="flex min-h-0 flex-1 items-center justify-center [container-type:size]">
          <img
            src={url}
            alt={photoName(message.author.nickname)}
            data-photo-viewer=""
            style={{
              aspectRatio: `${String(width)} / ${String(height)}`,
              width: `min(100cqw, calc(100cqh * ${String(width)} / ${String(height)}))`,
            }}
            className="rounded-[1.375rem] object-cover"
          />
        </div>
      </div>
    </Dialog>
  );
}
