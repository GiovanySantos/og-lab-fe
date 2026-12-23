import { type ReactNode, useState } from 'react';

import { Button } from '../../components/Button';
import { Dialog } from '../../components/Dialog';
import { formatDiaryDay, formatDiaryTime } from '../diarios/api/diaryDates';
import { authorTone } from '../diarios/authorTones';
import { DiaryIcon } from '../diarios/diaryIcons';
import { useImage } from './api/mediaApi';
import type { MessageImage } from './api/messageImage';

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

interface PhotoProps {
  readonly message: PhotoMessage;
  readonly size?: PhotoSize;
  /**
   * Marks over the photo's top left corner (`PhotoMark`), as Discussões' «Abertura» and
   * «Resposta», which a bubble would carry in its header.
   */
  readonly marks?: ReactNode;
  /** Rings the photo in `success-green`, as Discussões ring the reply that solved them. */
  readonly highlight?: boolean;
}

/**
 * A message that carries a photo (docs/decisions/2026-12-23-diary-images.md and
 * 2026-12-23-discussion-images.md): the photo is the message, as WhatsApp shows one, with no
 * bubble, header or footer around it; then its text, if any, as a bubble of its own under it.
 * The nickname is read, not drawn: the avatar beside it and the photo's name say who sent it.
 * Diários, Discussões and «Denúncias» share it.
 */
export function PhotoMessageBody({ message, size = 'feed', marks, highlight = false }: PhotoProps) {
  const { nickname } = message.author;

  return (
    <div className={`flex min-w-0 flex-col items-start gap-1 ${size === 'feed' ? 'max-md:flex-1' : ''}`}>
      <p className="sr-only">@{nickname}</p>
      <MessagePhoto message={message} size={size} marks={marks} highlight={highlight} />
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

/** The dark pill drawn over a photo: readable on any image, bordered in forced colours. */
const overlayPillClasses =
  'rounded-full bg-plant-black/75 px-2 py-0.5 text-xs leading-5 whitespace-nowrap text-off-white forced-colors:border forced-colors:border-[CanvasText]';

/** A mark over a photo's top left corner: the time pill's look, with an optional icon. */
export function PhotoMark({ icon, children }: { readonly icon?: ReactNode; readonly children: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1 ${overlayPillClasses}`}>
      {icon}
      {children}
    </span>
  );
}

/**
 * The photo alone, with the app's 22 px radius, cropped to fill (`object-cover`). Its room is
 * reserved from the image's own width and height before the bytes arrive (a pulsing placeholder
 * of the same size), so nothing in the feed moves when it shows. The time, and «editada» after
 * an edit, sit over its bottom right corner in a small dark pill; `marks`, over its top left. A
 * press opens the viewer.
 */
export function MessagePhoto({ message, size = 'feed', marks, highlight = false }: PhotoProps) {
  const { url, failed } = useImage(message.image.id);
  const [open, setOpen] = useState(false);
  const name = photoName(message.author.nickname);

  return (
    <div
      data-message-photo=""
      style={{ aspectRatio: `${String(message.image.width)} / ${String(message.image.height)}` }}
      className={`relative max-w-full flex-none overflow-hidden rounded-[1.375rem] bg-plant-black/40 ${sizeClasses[size]} ${highlight ? 'ring-2 ring-success-green' : ''}`}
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
      {marks !== undefined && (
        <span data-photo-marks="" className="pointer-events-none absolute top-2 left-2 flex flex-wrap gap-1">
          {marks}
        </span>
      )}
      <span className={`pointer-events-none absolute right-2 bottom-2 ${overlayPillClasses}`}>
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
