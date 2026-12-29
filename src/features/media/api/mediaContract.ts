import { HttpError, isContractError } from '../../../lib/httpErrors';
import { hasExactKeys } from '../../../lib/json';

/** A body outside `contracts/media/v1/`. */
export class MediaContractError extends Error {
  override readonly name = 'MediaContractError';
}

/** Where an image is used: the profile photo, an image in a conversation, or one in a Biblioteca text (reading 10). */
export const imageUses = ['avatar', 'message', 'library'] as const;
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
  maxBytes: { avatar: 1_048_576, message: 5_242_880, library: 5_242_880 },
  maxSide: 4096,
  reduceTo: { avatar: 512, message: 2048, library: 2048 },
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
  forbidden: { status: 403, error: 'This request cannot send images.' },
  /** Reading 8: uploads are paused near the free tier. */
  paused: { status: 507, error: 'Uploads are paused.' },
  /** Reading 8: a decision that would leave the uploads paused with `held` false. */
  ceilingTooLow: { status: 422, error: 'The ceiling leaves uploads paused.' },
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
  'O envio de imagens está pausado enquanto a equipe revisa o espaço.',
] as const;

/** The pt-BR text for a failed upload (reading 7); the server's text is never shown. */
export function mediaFailureMessage(error: unknown): string {
  if (isMediaRefusal(error, 'tooLarge')) {
    return mediaFailureMessages[0];
  }
  if (isMediaRefusal(error, 'invalidImage')) {
    return mediaFailureMessages[1];
  }
  if (isMediaRefusal(error, 'paused')) {
    return mediaFailureMessages[4];
  }
  if (error instanceof HttpError && error.status === 429) {
    return mediaFailureMessages[2];
  }
  return mediaFailureMessages[3];
}

/** `uploads.open.json`, `uploads.paused.json`: whether a member may send an image now (reading 8). */
export interface UploadsStatus {
  readonly paused: boolean;
}

/** `GET /media/uploads`: `{ "uploads": { "paused" } }`. */
export function parseUploadsStatus(data: unknown): UploadsStatus {
  if (!hasExactKeys(data, ['uploads'])) {
    return fail('An uploads body');
  }
  const uploads = data['uploads'];
  if (!hasExactKeys(uploads, ['paused']) || typeof uploads['paused'] !== 'boolean') {
    return fail('The uploads status');
  }
  return { paused: uploads['paused'] };
}

export const mediaEnvs = ['prod', 'beta'] as const;
export type MediaEnv = (typeof mediaEnvs)[number];

/** `paused` from 90 % of the ceiling or while held, `warning` from 80 %, `open` below (reading 8). */
export const spaceStates = ['open', 'warning', 'paused'] as const;
export type SpaceState = (typeof spaceStates)[number];

/** An admin's decision: the ceiling they set and whether they held the uploads. */
export interface SpaceDecision {
  /** The admin's display name, `""` without one. */
  readonly by: string;
  readonly at: string;
  readonly ceilingBytes: number;
  readonly held: boolean;
}

/** The environment's image space (`space.default.json`, `space.warning.json`, `space.paused.json`). */
export interface MediaSpace {
  readonly env: MediaEnv;
  readonly usedBytes: number;
  readonly ceilingBytes: number;
  readonly state: SpaceState;
  readonly held: boolean;
  readonly lastDecision: SpaceDecision | null;
}

/** The ceilings `PUT /admin/media/space` accepts, in bytes: 1 GB to 100 GB. */
export const spaceCeilingLimits = { min: 1_000_000_000, max: 100_000_000_000 } as const;

function wholeBytes(value: unknown, min: number, what: string): number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= min ? value : fail(what);
}

function held(value: unknown): boolean {
  return typeof value === 'boolean' ? value : fail('A hold');
}

function decision(value: unknown): SpaceDecision | null {
  if (value === null) {
    return null;
  }
  if (!hasExactKeys(value, ['by', 'at', 'ceilingBytes', 'held'])) {
    return fail('A space decision');
  }
  const { by, at } = value;
  if (typeof by !== 'string') {
    return fail('The author of a decision');
  }
  if (typeof at !== 'string' || Number.isNaN(Date.parse(at))) {
    return fail('The time of a decision');
  }
  return { by, at, ceilingBytes: wholeBytes(value['ceilingBytes'], 1, 'The ceiling of a decision'), held: held(value['held']) };
}

const spaceKeys = ['env', 'usedBytes', 'ceilingBytes', 'state', 'held', 'lastDecision'] as const;

/** `GET` and `PUT /admin/media/space`: `{ "space": … }`. */
export function parseMediaSpace(data: unknown): MediaSpace {
  if (!hasExactKeys(data, ['space'])) {
    return fail('A space body');
  }
  const space = data['space'];
  if (!hasExactKeys(space, spaceKeys)) {
    return fail('A space');
  }
  return {
    env: mediaEnvs.find((option) => option === space['env']) ?? fail('A space environment'),
    usedBytes: wholeBytes(space['usedBytes'], 0, 'A space in use'),
    ceilingBytes: wholeBytes(space['ceilingBytes'], 1, 'A ceiling'),
    state: spaceStates.find((option) => option === space['state']) ?? fail('A space state'),
    held: held(space['held']),
    lastDecision: decision(space['lastDecision']),
  };
}

/** Every text `spaceFailureMessage` can return. */
export const spaceFailureMessages = [
  'Esse teto ainda deixa os envios pausados. Escolha um teto maior ou mantenha pausado.',
  'Sua conta não tem acesso à gestão.',
  'Confira o teto e tente de novo.',
  'Muitas ações seguidas. Aguarde um minuto e tente de novo.',
  'Não foi possível salvar agora. Tente de novo em instantes.',
] as const;

/** The pt-BR text for a refused or failed decision on the space; the server's text is never shown. */
export function spaceFailureMessage(error: unknown): string {
  if (isMediaRefusal(error, 'ceilingTooLow')) {
    return spaceFailureMessages[0];
  }
  if (isMediaRefusal(error, 'forbidden')) {
    return spaceFailureMessages[1];
  }
  if (error instanceof HttpError && error.status === 400) {
    return spaceFailureMessages[2];
  }
  if (error instanceof HttpError && error.status === 429) {
    return spaceFailureMessages[3];
  }
  return spaceFailureMessages[4];
}
