import { HttpError, isContractError } from '../../../lib/httpErrors';
import { hasExactKeys } from '../../../lib/json';
import { type FeedChanges, isCursor, isInstant, parseFeedChanges } from '../../diarios/api/diaryFields';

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
  readonly text: string;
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

const messageKeys = ['id', 'author', 'isCreator', 'text', 'createdAt', 'editedAt', 'canEdit', 'canDelete', 'canReport'] as const;
const flagKeys = ['isCreator', 'canEdit', 'canDelete', 'canReport'] as const;

export function parseRoomMessage(value: unknown): RoomMessage {
  if (!hasExactKeys(value, messageKeys)) {
    throw new RoomContractError('A room message without exactly its nine keys');
  }

  const { id, author, text, createdAt, editedAt } = value;

  if (typeof id !== 'string' || id === '' || typeof text !== 'string' || text === '') {
    throw new RoomContractError('A room message whose id or text is off-contract');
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

/** `message.created.json`, `message.default.json`: `{ "message": … }`. */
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
  if (error instanceof HttpError && error.status === 400) {
    return roomSendFailures.invalid;
  }
  if (error instanceof HttpError && error.status === 429) {
    return roomSendFailures.rateLimited;
  }
  return roomSendFailures.unavailable;
}
