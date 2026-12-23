import { HttpError, isContractError } from '../../../lib/httpErrors';
import { hasExactKeys } from '../../../lib/json';
import { isCursor, isFeedVersion, isInstant } from '../../diarios/api/diaryFields';
import { cleanText, imageUnusableMessage, textLength } from '../../diarios/api/diariesContract';
import { type MessageImage, readMessageImage } from '../../media/api/messageImage';
import { invalidInputMessage } from '../../perfil/api/profileContract';

/*
 * The runtime validator of `contracts/discussions/v1/`: every body the app reads is checked here
 * before a screen sees it, and anything off-contract throws `DiscussionsContractError`.
 */

export class DiscussionsContractError extends Error {
  override readonly name = 'DiscussionsContractError';
}

/** A fixed topic of a forum, with what the reader may see in it. */
export interface ForumTopic {
  readonly id: string;
  readonly name: string;
  readonly discussionCount: number;
  readonly hasNew: boolean;
}

/** A forum the reader may view; `canCreate` is the reader's `create-space` on its page. */
export interface Forum {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly topics: readonly ForumTopic[];
  readonly discussionCount: number;
  readonly lastActivityAt: string | null;
  readonly hasNew: boolean;
  readonly canCreate: boolean;
}

export type DiscussionStatus = 'open' | 'resolved';

/** What the reader may do with a discussion (contract, «The model»). */
export interface DiscussionAbilities {
  readonly edit: boolean;
  readonly delete: boolean;
  readonly resolve: boolean;
  readonly reply: boolean;
  readonly moderate: boolean;
}

export interface NamedRef {
  readonly id: string;
  readonly name: string;
}

export interface Discussion {
  readonly id: string;
  readonly forum: NamedRef;
  readonly topics: readonly NamedRef[];
  readonly title: string;
  readonly author: { readonly nickname: string };
  readonly status: DiscussionStatus;
  readonly locked: boolean;
  readonly featured: boolean;
  readonly answerMessageId: string | null;
  readonly replyCount: number;
  readonly createdAt: string;
  readonly lastActivityAt: string;
  /** The last change of title, topics, status or moderation: the `expectedUpdatedAt` of the next save. */
  readonly updatedAt: string;
  readonly pinned: boolean;
  readonly hasNew: boolean;
  readonly can: DiscussionAbilities;
}

/** A message of a discussion's feed; a removed one has `text` and `image` `null` and every flag `false`. */
export interface DiscussionMessage {
  readonly id: string;
  readonly author: { readonly nickname: string };
  /** `""` for a message that is only an image; `null` once removed. */
  readonly text: string | null;
  /** The message's one image, or `null` (readings chosen 15). */
  readonly image: MessageImage | null;
  readonly createdAt: string;
  readonly editedAt: string | null;
  readonly isOpening: boolean;
  readonly removed: boolean;
  readonly canEdit: boolean;
  readonly canDelete: boolean;
  readonly canReport: boolean;
  readonly canRemove: boolean;
}

export interface DiscussionPage {
  readonly discussions: readonly Discussion[];
  readonly nextCursor: string | null;
}

export interface DiscussionMessagePage {
  readonly messages: readonly DiscussionMessage[];
  readonly nextBefore: string | null;
}

export interface DiscussionFeedChanges {
  readonly feedVersion: string;
  readonly reset: boolean;
  readonly messages: readonly DiscussionMessage[];
  readonly deletedIds: readonly string[];
}

const isCount = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
const isText = (value: unknown): value is string => typeof value === 'string' && value.length > 0;

function parseList<T>(value: unknown, parse: (item: unknown) => T, what: string): readonly T[] {
  if (!Array.isArray(value)) {
    throw new DiscussionsContractError(`${what} that is not a list`);
  }
  return value.map(parse);
}

function parseNamed(value: unknown): NamedRef {
  if (!hasExactKeys(value, ['id', 'name']) || !isText(value['id']) || !isText(value['name'])) {
    throw new DiscussionsContractError('A forum or topic reference without exactly a string «id» and «name»');
  }
  return { id: value['id'], name: value['name'] };
}

function parseNickname(value: unknown): { readonly nickname: string } {
  if (!hasExactKeys(value, ['nickname']) || !isText(value['nickname'])) {
    throw new DiscussionsContractError('An author without exactly a string «nickname»');
  }
  return { nickname: value['nickname'] };
}

function parseTopic(value: unknown): ForumTopic {
  if (!hasExactKeys(value, ['id', 'name', 'discussionCount', 'hasNew'])) {
    throw new DiscussionsContractError('A topic without exactly its four keys');
  }

  const { id, name, discussionCount, hasNew } = value;

  if (!isText(id) || !isText(name) || !isCount(discussionCount) || typeof hasNew !== 'boolean') {
    throw new DiscussionsContractError('A topic with a field of the wrong type');
  }
  return { id, name, discussionCount, hasNew };
}

const forumKeys = ['id', 'name', 'description', 'topics', 'discussionCount', 'lastActivityAt', 'hasNew', 'canCreate'] as const;

export function parseForum(value: unknown): Forum {
  if (!hasExactKeys(value, forumKeys)) {
    throw new DiscussionsContractError('A forum without exactly its eight keys');
  }

  const { id, name, description, discussionCount, lastActivityAt, hasNew, canCreate } = value;

  if (!isText(id) || !isText(name) || typeof description !== 'string' || !isCount(discussionCount)) {
    throw new DiscussionsContractError('A forum whose names or count are off-contract');
  }
  if ((lastActivityAt !== null && !isInstant(lastActivityAt)) || typeof hasNew !== 'boolean' || typeof canCreate !== 'boolean') {
    throw new DiscussionsContractError('A forum whose date or reader flags are off-contract');
  }
  return {
    id,
    name,
    description,
    topics: parseList(value['topics'], parseTopic, 'Topics'),
    discussionCount,
    lastActivityAt,
    hasNew,
    canCreate,
  };
}

const abilityKeys = ['edit', 'delete', 'resolve', 'reply', 'moderate'] as const;

function parseAbilities(value: unknown): DiscussionAbilities {
  if (!hasExactKeys(value, abilityKeys) || !abilityKeys.every((key) => typeof value[key] === 'boolean')) {
    throw new DiscussionsContractError('A discussion whose «can» is not exactly its five booleans');
  }
  return {
    edit: value['edit'] === true,
    delete: value['delete'] === true,
    resolve: value['resolve'] === true,
    reply: value['reply'] === true,
    moderate: value['moderate'] === true,
  };
}

const discussionKeys = [
  'id',
  'forum',
  'topics',
  'title',
  'author',
  'status',
  'locked',
  'featured',
  'answerMessageId',
  'replyCount',
  'createdAt',
  'lastActivityAt',
  'updatedAt',
  'pinned',
  'hasNew',
  'can',
] as const;

export function parseDiscussion(value: unknown): Discussion {
  if (!hasExactKeys(value, discussionKeys)) {
    throw new DiscussionsContractError('A discussion without exactly its sixteen keys');
  }

  const { id, title, status, locked, featured, answerMessageId, replyCount, createdAt, lastActivityAt, updatedAt, pinned, hasNew } = value;

  if (!isText(id) || !isText(title) || !isCount(replyCount)) {
    throw new DiscussionsContractError('A discussion whose id, title or count is off-contract');
  }
  if (status !== 'open' && status !== 'resolved') {
    throw new DiscussionsContractError('A discussion with an unknown status');
  }
  if (answerMessageId !== null && (status !== 'resolved' || !isText(answerMessageId))) {
    throw new DiscussionsContractError('An answer on a discussion that is not resolved, or not a string');
  }
  if (!isInstant(createdAt) || !isInstant(lastActivityAt) || !isInstant(updatedAt)) {
    throw new DiscussionsContractError('A discussion whose dates are not instants');
  }
  if (typeof locked !== 'boolean' || typeof featured !== 'boolean' || typeof pinned !== 'boolean' || typeof hasNew !== 'boolean') {
    throw new DiscussionsContractError('A discussion whose flags are not booleans');
  }
  return {
    id,
    forum: parseNamed(value['forum']),
    topics: parseList(value['topics'], parseNamed, 'Discussion topics'),
    title,
    author: parseNickname(value['author']),
    status,
    locked,
    featured,
    answerMessageId,
    replyCount,
    createdAt,
    lastActivityAt,
    updatedAt,
    pinned,
    hasNew,
    can: parseAbilities(value['can']),
  };
}

const messageKeys = [
  'id',
  'author',
  'text',
  'image',
  'createdAt',
  'editedAt',
  'isOpening',
  'removed',
  'canEdit',
  'canDelete',
  'canReport',
  'canRemove',
] as const;

export function parseDiscussionMessage(value: unknown): DiscussionMessage {
  if (!hasExactKeys(value, messageKeys)) {
    throw new DiscussionsContractError('A message without exactly its twelve keys');
  }

  const image = readMessageImage(value['image']);
  const { id, text, createdAt, editedAt, isOpening, removed, canEdit, canDelete, canReport, canRemove } = value;
  const flags = [isOpening, removed, canEdit, canDelete, canReport, canRemove];

  if (!isText(id) || !isInstant(createdAt) || (editedAt !== null && !isInstant(editedAt))) {
    throw new DiscussionsContractError('A message whose id or dates are off-contract');
  }
  if (!flags.every((flag) => typeof flag === 'boolean')) {
    throw new DiscussionsContractError('A message whose flags are not booleans');
  }
  if (removed === true ? text !== null || canEdit === true || canDelete === true || canReport === true || canRemove === true : typeof text !== 'string') {
    throw new DiscussionsContractError('A removed message with text or abilities, or a message without text');
  }
  if (image === undefined || (removed === true && image !== null)) {
    throw new DiscussionsContractError('A message whose image is off-contract, or a removed message with an image');
  }
  return {
    id,
    author: parseNickname(value['author']),
    text: typeof text === 'string' ? text : null,
    image,
    createdAt,
    editedAt,
    isOpening: isOpening === true,
    removed: removed === true,
    canEdit: canEdit === true,
    canDelete: canDelete === true,
    canReport: canReport === true,
    canRemove: canRemove === true,
  };
}

/** `forums.default.json`, `forums.empty.json`. */
export function parseForumsBody(data: unknown): readonly Forum[] {
  if (!hasExactKeys(data, ['forums'])) {
    throw new DiscussionsContractError('A forums body without exactly the key «forums»');
  }
  return parseList(data['forums'], parseForum, 'Forums');
}

/** `discussions.default.json`, `discussions.empty.json`. */
export function parseDiscussionPage(data: unknown): DiscussionPage {
  if (!hasExactKeys(data, ['discussions', 'nextCursor']) || !isCursor(data['nextCursor'])) {
    throw new DiscussionsContractError('A list body without exactly «discussions» and a cursor');
  }
  return { discussions: parseList(data['discussions'], parseDiscussion, 'Discussions'), nextCursor: data['nextCursor'] };
}

/** `discussion.default.json`, `discussion.created.json`: `{ "discussion": … }`. */
export function parseDiscussionBody(data: unknown): Discussion {
  if (!hasExactKeys(data, ['discussion'])) {
    throw new DiscussionsContractError('A discussion body without exactly the key «discussion»');
  }
  return parseDiscussion(data['discussion']);
}

/** `pinned.default.json`, `pinned.none.json`: `{ "discussions": [...] }`. */
export function parsePinnedDiscussions(data: unknown): readonly Discussion[] {
  if (!hasExactKeys(data, ['discussions'])) {
    throw new DiscussionsContractError('A pinned body without exactly the key «discussions»');
  }
  return parseList(data['discussions'], parseDiscussion, 'Pinned discussions');
}

/** `messages.default.json`. */
export function parseDiscussionMessagePage(data: unknown): DiscussionMessagePage {
  if (!hasExactKeys(data, ['messages', 'nextBefore']) || !isCursor(data['nextBefore'])) {
    throw new DiscussionsContractError('A feed body without exactly «messages» and a cursor');
  }
  return { messages: parseList(data['messages'], parseDiscussionMessage, 'Messages'), nextBefore: data['nextBefore'] };
}

/** `message.created.json`, `message.default.json`: `{ "message": … }`. */
export function parseDiscussionMessageBody(data: unknown): DiscussionMessage {
  if (!hasExactKeys(data, ['message'])) {
    throw new DiscussionsContractError('A message body without exactly the key «message»');
  }
  return parseDiscussionMessage(data['message']);
}

/** `changes.default.json`, `changes.none.json`, `changes.reset.json`. */
export function parseDiscussionChanges(data: unknown): DiscussionFeedChanges {
  if (!hasExactKeys(data, ['feedVersion', 'reset', 'messages', 'deletedIds'])) {
    throw new DiscussionsContractError('A changes body without exactly its four keys');
  }

  const { feedVersion, reset, deletedIds } = data;

  if (!isFeedVersion(feedVersion) || typeof reset !== 'boolean') {
    throw new DiscussionsContractError('A changes body whose version or reset is off-contract');
  }
  return {
    feedVersion,
    reset,
    messages: parseList(data['messages'], parseDiscussionMessage, 'Changed messages'),
    deletedIds: parseList(
      deletedIds,
      (id) => {
        if (!isText(id)) {
          throw new DiscussionsContractError('A deleted id that is not a string');
        }
        return id;
      },
      'Deleted ids',
    ),
  };
}

/** A 204 sends no body; anything else is off-contract. */
export function parseNoContent(data: unknown): null {
  if (data !== null) {
    throw new DiscussionsContractError('A 204 with a body');
  }
  return null;
}

/**
 * The refusals of `contracts/discussions/v1/` the screens tell apart, by status and exact
 * `error` string, never shown. `discussionsContract.test.ts` pins them to the fixtures.
 */
export const discussionRefusals = {
  notFound: { status: 404, error: 'Not found.' },
  forbidden: { status: 403, error: 'This request cannot use discussions.' },
  stale: { status: 409, error: 'The discussion changed since it was read.' },
  nicknameRequired: { status: 409, error: 'This account needs a nickname first.' },
  locked: { status: 409, error: 'The discussion is locked.' },
  hasReplies: { status: 409, error: 'The discussion has replies by others.' },
  pinsFull: { status: 409, error: 'Too many pinned feeds.' },
  imageUnusable: { status: 422, error: 'The image cannot be attached.' },
} as const;

export type DiscussionRefusal = keyof typeof discussionRefusals;

export function isDiscussionRefusal(error: unknown, refusal: DiscussionRefusal): boolean {
  const { status, error: text } = discussionRefusals[refusal];
  return isContractError(error, status, text);
}

/** The pt-BR text of each refusal and failure; the server's text is never shown. */
export const discussionFailureTexts = {
  notFound: 'Esta discussão não existe mais ou você não tem acesso a ela.',
  forbidden: 'Sua conta não pode fazer isso em Discussões.',
  stale: 'Esta discussão mudou em outra aba. Os dados foram atualizados: confira e salve de novo.',
  nicknameRequired: 'Escolha seu @apelido no Início antes de escrever em Discussões.',
  locked: 'Discussão trancada pela moderação.',
  hasReplies: 'Outras pessoas já responderam. Agora só a moderação pode remover esta discussão.',
  pinsFull: 'Você já tem 10 feeds fixados no Início. Desafixe um antes.',
  imageUnusable: imageUnusableMessage,
  invalidInput: invalidInputMessage,
  rateLimited: 'Muitas ações seguidas. Aguarde um minuto e tente de novo.',
  unavailable: 'Não foi possível concluir agora. Tente de novo em instantes.',
} as const;

const refusalOrder: readonly DiscussionRefusal[] = [
  'notFound',
  'forbidden',
  'stale',
  'nicknameRequired',
  'locked',
  'hasReplies',
  'pinsFull',
  'imageUnusable',
];

/** The pt-BR text for a failed discussions request. */
export function discussionFailureMessage(error: unknown): string {
  const refusal = refusalOrder.find((candidate) => isDiscussionRefusal(error, candidate));

  if (refusal !== undefined) {
    return discussionFailureTexts[refusal];
  }
  if (error instanceof HttpError && error.status === 400) {
    return discussionFailureTexts.invalidInput;
  }
  if (error instanceof HttpError && error.status === 429) {
    return discussionFailureTexts.rateLimited;
  }
  return discussionFailureTexts.unavailable;
}

export const discussionTitleMin = 3;
export const discussionTitleMax = 120;
export const topicsMax = 3;
export const removalReasonMax = 500;
export { type MessageImage } from '../../media/api/messageImage';
export { messageMax, messageTextError, messageTextMessages, cleanText, textLength } from '../../diarios/api/diariesContract';

const hasForbiddenCharacter = (value: string) => /[\p{Cc}\p{Cf}]/u.test(value);

/** Every error `discussionTitleError` can return: the room «Título» keeps. */
export const discussionTitleMessages = [
  'Dê um título à discussão.',
  `O título precisa de pelo menos ${String(discussionTitleMin)} caracteres.`,
  `O título pode ter até ${String(discussionTitleMax)} caracteres.`,
  'O título tem um caractere que não pode ser usado.',
] as const;

export function discussionTitleError(value: string): string | undefined {
  const length = textLength(value);

  if (length === 0) {
    return discussionTitleMessages[0];
  }
  if (length < discussionTitleMin) {
    return discussionTitleMessages[1];
  }
  if (length > discussionTitleMax) {
    return discussionTitleMessages[2];
  }
  return hasForbiddenCharacter(cleanText(value)) ? discussionTitleMessages[3] : undefined;
}

/** Every error `topicIdsError` can return. */
export const topicMessages = ['Escolha pelo menos um tema.', `Escolha até ${String(topicsMax)} temas.`] as const;

/** Why a set of topics cannot be sent to a forum with `available` topics, or `undefined`. */
export function topicIdsError(topicIds: readonly string[], available: number): string | undefined {
  if (available === 0) {
    return undefined;
  }
  if (topicIds.length === 0) {
    return topicMessages[0];
  }
  return topicIds.length > topicsMax ? topicMessages[1] : undefined;
}

/** Every error `removalReasonError` can return. */
export const removalReasonMessages = [
  'Escreva o motivo.',
  `O motivo pode ter até ${String(removalReasonMax)} caracteres.`,
  'O motivo tem um caractere que não pode ser usado.',
] as const;

export function removalReasonError(value: string): string | undefined {
  const length = textLength(value);

  if (length === 0) {
    return removalReasonMessages[0];
  }
  if (length > removalReasonMax) {
    return removalReasonMessages[1];
  }
  return hasForbiddenCharacter(cleanText(value)) ? removalReasonMessages[2] : undefined;
}
