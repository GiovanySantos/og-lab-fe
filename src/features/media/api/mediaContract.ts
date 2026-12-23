import { HttpError, isContractError } from '../../../lib/httpErrors';
import { hasExactKeys } from '../../../lib/json';

/** A body outside `contracts/media/v1/`. */
export class MediaContractError extends Error {
  override readonly name = 'MediaContractError';
}

/** Where an image is used: the profile photo, or an image in a conversation. */
export const imageUses = ['avatar', 'message'] as const;
export type ImageUse = (typeof imageUses)[number];

/** The types og-lab-be accepts, read from the file's own bytes. */
export const imageTypes = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type ImageType = (typeof imageTypes)[number];

/** A sent image, pending until an area attaches it (`contracts/media/v1/`, «The model»). */
export interface UploadedImage {
  readonly id: string;
  readonly use: ImageUse;
  readonly contentType: ImageType;
  readonly bytes: number;
  readonly width: number;
  readonly height: number;
  readonly expiresAt: string;
}

/** The limits of media v1, «Limits», and the size the app reduces to before sending (reading 5). */
export const mediaLimits = {
  maxBytes: { avatar: 1_048_576, message: 5_242_880 },
  maxSide: 4096,
  reduceTo: { avatar: 512, message: 2048 },
} as const satisfies {
  readonly maxBytes: Readonly<Record<ImageUse, number>>;
  readonly maxSide: number;
  readonly reduceTo: Readonly<Record<ImageUse, number>>;
};

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function fail(what: string): never {
  throw new MediaContractError(`${what} outside contracts/media/v1`);
}

function side(value: unknown): number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= mediaLimits.maxSide
    ? value
    : fail('An image side');
}

const imageKeys = ['id', 'use', 'contentType', 'bytes', 'width', 'height', 'expiresAt'] as const;

/** `upload.default.json`, `upload.avatar.json`: `{ "image": … }`. */
export function parseUploadedImage(data: unknown): UploadedImage {
  if (!hasExactKeys(data, ['image'])) {
    return fail('An upload body');
  }
  const image = data['image'];
  if (!hasExactKeys(image, imageKeys)) {
    return fail('An image');
  }

  const { id, use, contentType, bytes, expiresAt } = image;
  const knownUse = imageUses.find((option) => option === use) ?? fail('An image use');
  const knownType = imageTypes.find((option) => option === contentType) ?? fail('An image type');
  if (typeof id !== 'string' || !uuidPattern.test(id)) {
    return fail('An image id');
  }
  if (typeof bytes !== 'number' || !Number.isInteger(bytes) || bytes < 1 || bytes > mediaLimits.maxBytes[knownUse]) {
    return fail('An image size');
  }
  if (typeof expiresAt !== 'string' || Number.isNaN(Date.parse(expiresAt))) {
    return fail('An image expiry');
  }
  return { id, use: knownUse, contentType: knownType, bytes, width: side(image['width']), height: side(image['height']), expiresAt };
}

/** The image's address on the app's own origin. */
export function imagePath(id: string): string {
  return `/media/images/${encodeURIComponent(id)}`;
}

/** The refusals the app tells apart, by status and exact `error`; `mediaContract.test.ts` pins them. */
export const mediaRefusals = {
  tooLarge: { status: 413, error: 'The image is too large.' },
  invalidImage: { status: 422, error: 'The file is not an accepted image.' },
} as const;

export type MediaRefusal = keyof typeof mediaRefusals;

export function isMediaRefusal(error: unknown, refusal: MediaRefusal): boolean {
  const { status, error: message } = mediaRefusals[refusal];
  return isContractError(error, status, message);
}

/** A chosen file this browser cannot open as an image (`UnreadableImageError`), before any upload. */
export const imageUnreadableMessage = 'Não foi possível abrir esta imagem. Use JPEG, PNG, WebP ou HEIC.';

/** The types a member may choose: HEIC and HEIF are converted where the browser can read them (reading 5). */
export const imageAccept = 'image/jpeg,image/png,image/webp,image/heic,image/heif';

/** Every text `mediaFailureMessage` can return. */
export const mediaFailureMessages = [
  'A imagem é grande demais.',
  'Este arquivo não é uma imagem aceita. Use JPEG, PNG ou WebP.',
  'Muitas imagens seguidas. Aguarde um pouco e tente de novo.',
  'Não foi possível enviar a imagem.',
] as const;

/** The pt-BR text for a failed upload (reading 7); the server's text is never shown. */
export function mediaFailureMessage(error: unknown): string {
  if (isMediaRefusal(error, 'tooLarge')) {
    return mediaFailureMessages[0];
  }
  if (isMediaRefusal(error, 'invalidImage')) {
    return mediaFailureMessages[1];
  }
  if (error instanceof HttpError && error.status === 429) {
    return mediaFailureMessages[2];
  }
  return mediaFailureMessages[3];
}
