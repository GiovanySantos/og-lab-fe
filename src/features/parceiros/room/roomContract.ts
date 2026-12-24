import { HttpError, isContractError } from '../../../lib/httpErrors';
import { hasExactKeys } from '../../../lib/json';
import { imageUnusableMessage } from '../../diarios/api/diariesContract';
import { type FeedChanges, isCursor, isInstant, parseFeedChanges } from '../../diarios/api/diaryFields';
import { type MessageImage, readMessageImage } from '../../media/api/messageImage';

/*
 * The runtime validator of `contracts/creator-rooms/v1/`: the room of a creator's space in
 * Parceiros. Every body the room reads is checked here before the screen sees it, and anything
 * off-contract throws `RoomContractError`.
 */

export class RoomContractError extends Error {
  override readonly name = 'RoomContractError';
}

/** A message of a room (contract, «The model»): the flags are about the reader. */
export interface RoomMessage {
  readonly id: string;
  readonly author: { readonly nickname: string };
  /** The space's owner wrote it. */
  readonly isCreator: boolean;
  /** `""` for a message that is only an image. */
  readonly text: string;
  /** The message's one image, or `null` (readings chosen 9). */
  readonly image: MessageImage | null;
  readonly createdAt: string;
  readonly editedAt: string | null;
  readonly canEdit: boolean;
  readonly canDelete: boolean;
  readonly canReport: boolean;
}

/** A page of the feed, oldest first; `nextBefore` reads the older page. */
export interface RoomMessagePage {
  readonly messages: readonly RoomMessage[];
  readonly nextBefore: string | null;
}

const messageKeys = ['id', 'author', 'isCreator', 'text', 'image', 'createdAt', 'editedAt', 'canEdit', 'canDelete', 'canReport'] as const;
const flagKeys = ['isCreator', 'canEdit', 'canDelete', 'canReport'] as const;

export function parseRoomMessage(value: unknown): RoomMessage {
  if (!hasExactKeys(value, messageKeys)) {
    throw new RoomContractError('A room message without exactly its ten keys');
  }

  const { id, author, text, createdAt, editedAt } = value;
  const image = readMessageImage(value['image']);

  if (typeof id !== 'string' || id === '' || typeof text !== 'string') {
    throw new RoomContractError('A room message whose id or text is off-contract');
  }
  if (image === undefined || (text === '' && image === null)) {
    throw new RoomContractError('A room message whose image is off-contract, or with neither text nor image');
  }
  if (!hasExactKeys(author, ['nickname']) || typeof author['nickname'] !== 'string' || author['nickname'] === '') {
    throw new RoomContractError('A room message without exactly a «nickname» for its author');
  }
  if (!isInstant(createdAt) || (editedAt !== null && !isInstant(editedAt))) {
    throw new RoomContractError('A room message whose dates are not instants');
  }
  if (!flagKeys.every((key) => typeof value[key] === 'boolean')) {
    throw new RoomContractError('A room message whose flags are not booleans');
  }
  return {
    id,
    author: { nickname: author['nickname'] },
    isCreator: value['isCreator'] === true,
    text,
    image,
    createdAt,
    editedAt,
    canEdit: value['canEdit'] === true,
    canDelete: value['canDelete'] === true,
    canReport: value['canReport'] === true,
  };
}

/** `messages.default.json`, `messages.empty.json`. */
export function parseRoomMessagePage(data: unknown): RoomMessagePage {
  if (!hasExactKeys(data, ['messages', 'nextBefore']) || !Array.isArray(data['messages'])) {
    throw new RoomContractError('A room feed without exactly «messages» and «nextBefore»');
  }

  const nextBefore = data['nextBefore'];

  if (!isCursor(nextBefore)) {
    throw new RoomContractError('A room feed whose cursor is off-contract');
  }
  return { messages: data['messages'].map(parseRoomMessage), nextBefore };
}

/** `changes.default.json`, `changes.none.json`, `changes.reset.json`. */
export function parseRoomChanges(data: unknown): FeedChanges<RoomMessage> {
  return parseFeedChanges(data, parseRoomMessage);
}

/** `message.created.json`, `message.created-image.json`, `message.default.json`: `{ "message": … }`. */
export function parseRoomMessageBody(data: unknown): RoomMessage {
  if (!hasExactKeys(data, ['message'])) {
    throw new RoomContractError('A room message body without exactly the key «message»');
  }
  return parseRoomMessage(data['message']);
}

/** A 204 sends no body; anything else is off-contract. */
export function parseRoomNoContent(data: unknown): null {
  if (data !== null) {
    throw new RoomContractError('A 204 with a body');
  }
  return null;
}

/**
 * The refusals of `contracts/creator-rooms/v1/` the screen tells apart, by status and exact
 * `error` string, never shown. `roomContract.test.ts` pins them to the fixtures.
 */
export const roomRefusals = {
  notFound: { status: 404, error: 'Room or message not found.' },
  forbidden: { status: 403, error: 'This account cannot do that in this room.' },
  nicknameRequired: { status: 409, error: 'This account needs a nickname first.' },
  imageUnusable: { status: 422, error: 'The image cannot be attached.' },
} as const;

export type RoomRefusal = keyof typeof roomRefusals;

export function isRoomRefusal(error: unknown, refusal: RoomRefusal): boolean {
  const { status, error: text } = roomRefusals[refusal];
  return isContractError(error, status, text);
}

/** The pt-BR text of each failure of a room write; the server's text is never shown. */
export const roomFailureTexts = {
  gone: 'Esta mensagem não existe mais, ou a sala fechou.',
  nicknameRequired: 'Escolha seu @apelido no Início antes de escrever na sala.',
  forbidden: 'Sua conta não pode fazer isso nesta sala.',
  invalid: 'A mensagem não foi aceita. Confira o texto.',
  imageUnusable: imageUnusableMessage,
  rateLimited: 'Muitas ações seguidas. Aguarde um minuto e tente de novo.',
  unavailable: 'Não foi possível concluir agora. Tente de novo em instantes.',
} as const;

/** Every text `roomFailureMessage` can return: the room a dialog's request alert keeps. */
export const roomFailureMessages: readonly string[] = Object.values(roomFailureTexts);

export function roomFailureMessage(error: unknown): string {
  if (isRoomRefusal(error, 'notFound')) {
    return roomFailureTexts.gone;
  }
  if (isRoomRefusal(error, 'nicknameRequired')) {
    return roomFailureTexts.nicknameRequired;
  }
  if (isRoomRefusal(error, 'forbidden')) {
    return roomFailureTexts.forbidden;
  }
  if (isRoomRefusal(error, 'imageUnusable')) {
    return roomFailureTexts.imageUnusable;
  }
  if (error instanceof HttpError && error.status === 400) {
    return roomFailureTexts.invalid;
  }
  if (error instanceof HttpError && error.status === 429) {
    return roomFailureTexts.rateLimited;
  }
  return roomFailureTexts.unavailable;
}

/** The short pt-BR line under the text box when a message was not sent. */
export const roomSendFailures = {
  gone: 'A sala fechou.',
  nicknameRequired: 'Escolha seu @apelido no Início.',
  forbidden: 'Sua conta não pode escrever aqui.',
  invalid: 'A mensagem não foi aceita. Confira o texto.',
  imageUnusable: imageUnusableMessage,
  rateLimited: 'Muitas mensagens seguidas. Aguarde um minuto.',
  unavailable: 'Não foi possível enviar. Tente de novo.',
} as const;

export function roomSendFailure(error: unknown): string {
  if (isRoomRefusal(error, 'notFound')) {
    return roomSendFailures.gone;
  }
  if (isRoomRefusal(error, 'nicknameRequired')) {
    return roomSendFailures.nicknameRequired;
  }
  if (isRoomRefusal(error, 'forbidden')) {
    return roomSendFailures.forbidden;
  }
  if (isRoomRefusal(error, 'imageUnusable')) {
    return roomSendFailures.imageUnusable;
  }
  if (error instanceof HttpError && error.status === 400) {
    return roomSendFailures.invalid;
  }
  if (error instanceof HttpError && error.status === 429) {
    return roomSendFailures.rateLimited;
  }
  return roomSendFailures.unavailable;
}
