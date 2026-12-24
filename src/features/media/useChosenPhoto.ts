import { useQueryClient } from '@tanstack/react-query';
import { type ChangeEvent, type ClipboardEvent, type RefObject, useEffect, useRef, useState } from 'react';

import { mediaKeys, uploadImage, useUploadsStatus } from './api/mediaApi';
import { imageUnreadableMessage, isMediaRefusal, mediaFailureMessage, mediaFailureMessages, mediaLimits } from './api/mediaContract';
import { photoPausedNote } from './photoNotes';
import { ImageTooLargeError, reduceImage } from './reduceImage';

/** A photo chosen and reduced, waiting to be posted, with the address of its thumbnail. */
export interface ChosenPhoto {
  readonly blob: Blob;
  readonly url: string;
}

/** The upload of a chosen photo failed: the failure is media v1's, not the post's. */
class PhotoUploadError extends Error {
  override readonly name = 'PhotoUploadError';
}

/**
 * The pt-BR text of a post that failed because its photo's upload failed, in media v1's words,
 * or `undefined` when the failure is the post's own.
 */
export function photoUploadFailure(error: unknown): string | undefined {
  return error instanceof PhotoUploadError ? mediaFailureMessage(error.cause) : undefined;
}

export interface ChosenPhotoState {
  /** The photo waiting to be posted, or `null`. */
  readonly photo: ChosenPhoto | null;
  /** A file is being reduced. */
  readonly preparing: boolean;
  /** Uploads are paused now (media v1, reading 8): no new photo may be chosen. */
  readonly paused: boolean;
  /** The hidden file input («Anexar foto» presses it). */
  readonly inputRef: RefObject<HTMLInputElement | null>;
  /** The file input's change: reduces the file chosen and keeps it. */
  readonly choose: (event: ChangeEvent<HTMLInputElement>) => Promise<void>;
  /**
   * A paste into the composer: an image copied to the clipboard (a screenshot, «Copiar imagem»)
   * is taken as the chosen photo, as if picked. A paste with plain text in it stays text, so cells
   * or rich text copied with a picture of themselves paste as words.
   */
  readonly paste: (event: ClipboardEvent<HTMLElement>) => void;
  /** Opens the file picker, unless uploads are paused. */
  readonly pick: () => void;
  /** Drops the photo. */
  readonly remove: () => void;
  /**
   * The id of `attached`'s upload (`use=message`), sending it once: a post that failed for
   * another reason reuses it. A failed upload throws what `photoUploadFailure` reads.
   */
  readonly upload: (attached: ChosenPhoto) => Promise<string>;
  /**
   * After a failed post: reads the pause again when the upload found it, and drops the photo when
   * og-lab-be would not attach it (`unusable`, 422), so it is chosen again.
   */
  readonly settleFailure: (error: unknown, unusable: boolean) => void;
}

/**
 * One photo for a message (docs/decisions/2026-12-23-diary-images.md): chosen with the hidden
 * file input or pasted from the clipboard, reduced here to 2048 px and 5 MiB, then sent with `use=message` when the message
 * is posted. `onStart` runs as a file is chosen (to clear an earlier error), `onFail` with the
 * pt-BR text when it cannot be used. Diários' and Discussões' composers and «Nova discussão» share it.
 */
export function useChosenPhoto({
  onStart,
  onFail,
}: {
  readonly onStart: () => void;
  readonly onFail: (message: string) => void;
}): ChosenPhotoState {
  const queryClient = useQueryClient();
  const paused = useUploadsStatus().data?.paused === true;
  const inputRef = useRef<HTMLInputElement>(null);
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

  const take = async (file: File) => {
    onStart();
    setPreparing(true);
    try {
      const blob = await reduceImage(file, mediaLimits.reduceTo.message, mediaLimits.maxBytes.message);
      uploaded.current = null;
      setPhoto({ blob, url: URL.createObjectURL(blob) });
    } catch (failure) {
      onFail(failure instanceof ImageTooLargeError ? mediaFailureMessages[0] : imageUnreadableMessage);
    } finally {
      setPreparing(false);
    }
  };

  const remove = () => {
    setPhoto(null);
    uploaded.current = null;
  };

  return {
    photo,
    preparing,
    paused,
    inputRef,
    choose: async (event) => {
      const file = event.currentTarget.files?.[0];
      event.currentTarget.value = '';
      if (file !== undefined) {
        await take(file);
      }
    },
    paste: (event) => {
      const { clipboardData } = event;
      const image = Array.from(clipboardData.files).find((file) => file.type.startsWith('image/'));
      if (image === undefined || clipboardData.types.includes('text/plain')) {
        return;
      }
      event.preventDefault();
      if (paused) {
        onFail(photoPausedNote);
      } else if (!preparing) {
        void take(image);
      }
    },
    pick: () => {
      if (!paused) {
        inputRef.current?.click();
      }
    },
    remove,
    upload: async (attached) => {
      if (uploaded.current?.photo === attached) {
        return uploaded.current.id;
      }
      try {
        const { id } = await uploadImage('message', attached.blob);
        uploaded.current = { photo: attached, id };
        return id;
      } catch (failure) {
        throw new PhotoUploadError('The photo was not sent', { cause: failure });
      }
    },
    settleFailure: (error, unusable) => {
      // Paused since the status was read: read it again, so «Anexar foto» says so too.
      if (error instanceof PhotoUploadError && isMediaRefusal(error.cause, 'paused')) {
        void queryClient.invalidateQueries({ queryKey: mediaKeys.uploads });
      }
      // The image can no longer be attached (expired, say): it must be chosen again.
      if (unusable) {
        remove();
      }
    },
  };
}
