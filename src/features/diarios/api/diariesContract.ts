import { HttpError, isContractError } from '../../../lib/httpErrors';
import { hasExactKeys } from '../../../lib/json';
import {
  DiariesContractError,
  type FeedChanges,
  isCursor,
  isInstant,
  type MessageImage,
  parseAuthor,
  parseFeedChanges,
  parseMessageImage,
  parseStrains,
} from './diaryFields';
import { invalidInputMessage } from '../../perfil/api/profileContract';

/** Who may read a diary (`contracts/diaries/v1/`, «The model»). */
export type DiaryVisibility = 'members' | 'public';

/** A diary as a signed-in member reads it; the four last flags are about that reader. */
export interface Diary {
  readonly id: string;
  readonly title: string;
  readonly strains: readonly string[];
  readonly visibility: DiaryVisibility;
  readonly owner: { readonly nickname: string };
  readonly createdAt: string;
  readonly lastActivityAt: string;
  /** The last settings change: the `expectedUpdatedAt` of the next save. */
  readonly updatedAt: string;
  readonly isOwner: boolean;
  readonly canDelete: boolean;
  readonly pinned: boolean;
  readonly hasNew: boolean;
}

/** A message of a diary's feed; the three flags are about the reader. */
export interface DiaryMessage {
  readonly id: string;
  readonly author: { readonly nickname: string };
  /** `""` for a message that is only an image. */
  readonly text: string;
  /** The message's one image, or `null` (readings chosen 19). */
  readonly image: MessageImage | null;
  readonly createdAt: string;
  readonly editedAt: string | null;
  readonly canEdit: boolean;
  readonly canDelete: boolean;
  readonly canReport: boolean;
}

/** A page of the list, newest activity first; `nextCursor` is `null` on the last page. */
export interface DiaryPage {
  readonly diaries: readonly Diary[];
  readonly nextCursor: string | null;
}

/** A page of the feed, oldest first; `nextBefore` reads the older page, `null` when there is none. */
export interface MessagePage {
  readonly messages: readonly DiaryMessage[];
  readonly nextBefore: string | null;
}

export { DiariesContractError, type FeedChanges, type MessageImage } from './diaryFields';

const diaryKeys = [
  'id',
  'title',
  'strains',
  'visibility',
  'owner',
  'createdAt',
  'lastActivityAt',
  'updatedAt',
  'isOwner',
  'canDelete',
  'pinned',
  'hasNew',
] as const;

export function parseDiary(value: unknown): Diary {
  if (!hasExactKeys(value, diaryKeys)) {
    throw new DiariesContractError('A diary without exactly its twelve keys');
  }

  const { id, title, visibility, createdAt, lastActivityAt, updatedAt, isOwner, canDelete, pinned, hasNew } = value;

  if (typeof id !== 'string' || typeof title !== 'string') {
    throw new DiariesContractError('A diary whose id or title is not a string');
  }
  if (visibility !== 'members' && visibility !== 'public') {
    throw new DiariesContractError('A diary with an unknown visibility');
  }
  if (!isInstant(createdAt) || !isInstant(lastActivityAt) || !isInstant(updatedAt)) {
    throw new DiariesContractError('A diary whose dates are not instants');
  }
  if (
    typeof isOwner !== 'boolean' ||
    typeof canDelete !== 'boolean' ||
    typeof pinned !== 'boolean' ||
    typeof hasNew !== 'boolean'
  ) {
    throw new DiariesContractError('A diary whose reader flags are not booleans');
  }
  return {
    id,
    title,
    strains: parseStrains(value['strains']),
    visibility,
    owner: parseAuthor(value['owner'], 'An owner'),
    createdAt,
    lastActivityAt,
    updatedAt,
    isOwner,
    canDelete,
    pinned,
    hasNew,
  };
}

const messageKeys = ['id', 'author', 'text', 'image', 'createdAt', 'editedAt', 'canEdit', 'canDelete', 'canReport'] as const;

export function parseMessage(value: unknown): DiaryMessage {
  if (!hasExactKeys(value, messageKeys)) {
    throw new DiariesContractError('A message without exactly its nine keys');
  }

  const { id, text, createdAt, editedAt, canEdit, canDelete, canReport } = value;

  if (typeof id !== 'string' || typeof text !== 'string') {
    throw new DiariesContractError('A message whose id or text is not a string');
  }
  if (!isInstant(createdAt) || (editedAt !== null && !isInstant(editedAt))) {
    throw new DiariesContractError('A message whose dates are not instants');
  }
  if (typeof canEdit !== 'boolean' || typeof canDelete !== 'boolean' || typeof canReport !== 'boolean') {
    throw new DiariesContractError('A message whose reader flags are not booleans');
  }
  return {
    id,
    author: parseAuthor(value['author'], 'An author'),
    text,
    image: parseMessageImage(value['image'], 'A message'),
    createdAt,
    editedAt,
    canEdit,
    canDelete,
    canReport,
  };
}

/** `diaries.default.json`, `diaries.empty.json`. */
export function parseDiaryPage(data: unknown): DiaryPage {
  if (!hasExactKeys(data, ['diaries', 'nextCursor']) || !Array.isArray(data['diaries'])) {
    throw new DiariesContractError('A list body without exactly «diaries» and «nextCursor»');
  }

  const nextCursor = data['nextCursor'];

  if (!isCursor(nextCursor)) {
    throw new DiariesContractError('A list whose cursor is off-contract');
  }
  return { diaries: data['diaries'].map(parseDiary), nextCursor };
}

/** `diary.default.json`, `diary.created.json`: `{ "diary": … }`. */
export function parseDiaryBody(data: unknown): Diary {
  if (!hasExactKeys(data, ['diary'])) {
    throw new DiariesContractError('A diary body without exactly the key «diary»');
  }
  return parseDiary(data['diary']);
}

/** `pinned.default.json`, `pinned.none.json`: `{ "diary": diary | null }`. */
export function parsePinnedBody(data: unknown): Diary | null {
  if (!hasExactKeys(data, ['diary'])) {
    throw new DiariesContractError('A pinned body without exactly the key «diary»');
  }
  return data['diary'] === null ? null : parseDiary(data['diary']);
}

/** `messages.default.json`. */
export function parseMessagePage(data: unknown): MessagePage {
  if (!hasExactKeys(data, ['messages', 'nextBefore']) || !Array.isArray(data['messages'])) {
    throw new DiariesContractError('A feed body without exactly «messages» and «nextBefore»');
  }

  const nextBefore = data['nextBefore'];

  if (!isCursor(nextBefore)) {
    throw new DiariesContractError('A feed whose cursor is off-contract');
  }
  return { messages: data['messages'].map(parseMessage), nextBefore };
}

/** `changes.default.json`, `changes.none.json`, `changes.reset.json`. */
export function parseMessageChanges(data: unknown): FeedChanges<DiaryMessage> {
  return parseFeedChanges(data, parseMessage);
}

/** `message.created.json`, `message.default.json`: `{ "message": … }`. */
export function parseMessageBody(data: unknown): DiaryMessage {
  if (!hasExactKeys(data, ['message'])) {
    throw new DiariesContractError('A message body without exactly the key «message»');
  }
  return parseMessage(data['message']);
}

/** A 204 sends no body; anything else is off-contract. */
export function parseNoContent(data: unknown): null {
  if (data !== null) {
    throw new DiariesContractError('A 204 with a body');
  }
  return null;
}

/**
 * The refusals of `contracts/diaries/v1/` that the screens tell apart, by status and exact
 * `error` string, never shown. `diariesContract.test.ts` pins them to the fixtures.
 */
export const diaryRefusals = {
  notFound: { status: 404, error: 'Not found.' },
  stale: { status: 409, error: 'The diary changed since it was read.' },
  nicknameRequired: { status: 409, error: 'This account needs a nickname first.' },
  forbidden: { status: 403, error: 'This request cannot use diaries.' },
  imageUnusable: { status: 422, error: 'The image cannot be attached.' },
} as const;

export type DiaryRefusal = keyof typeof diaryRefusals;

export function isDiaryRefusal(error: unknown, refusal: DiaryRefusal): boolean {
  const { status, error: text } = diaryRefusals[refusal];
  return isContractError(error, status, text);
}

export const diaryGoneMessage = 'Este diário não existe mais ou você não tem acesso a ele.';
export const messageGoneMessage = 'Esta mensagem não existe mais.';
export const staleDiaryMessage = 'Este diário mudou em outra aba. Os dados foram atualizados: confira e salve de novo.';
export const nicknameRequiredMessage = 'Escolha seu @apelido no Início antes de escrever em Diários.';
const forbiddenMessage = 'Sua conta não pode fazer isso em Diários.';
const rateLimitedMessage = 'Muitas ações seguidas. Aguarde um minuto e tente de novo.';
const unavailableMessage = 'Não foi possível concluir agora. Tente de novo em instantes.';

/** The pt-BR text for a failed diary write; `gone` names what a 404 lost. The server's text is never shown. */
export function diaryFailureMessage(error: unknown, gone: 'diary' | 'message' = 'diary'): string {
  if (isDiaryRefusal(error, 'notFound')) {
    return gone === 'diary' ? diaryGoneMessage : messageGoneMessage;
  }
  if (isDiaryRefusal(error, 'stale')) {
    return staleDiaryMessage;
  }
  if (isDiaryRefusal(error, 'nicknameRequired')) {
    return nicknameRequiredMessage;
  }
  if (isDiaryRefusal(error, 'forbidden')) {
    return forbiddenMessage;
  }
  if (error instanceof HttpError && error.status === 400) {
    return invalidInputMessage;
  }
  if (error instanceof HttpError && error.status === 429) {
    return rateLimitedMessage;
  }
  return unavailableMessage;
}

/**
 * The short pt-BR text for a message the text box could not send: one line under the box, so
 * shorter than a dialog's.
 */
export function sendFailureMessage(error: unknown): string {
  if (isDiaryRefusal(error, 'imageUnusable')) {
    return imageUnusableMessage;
  }
  if (isDiaryRefusal(error, 'notFound')) {
    return sendFailureMessages[0];
  }
  if (isDiaryRefusal(error, 'nicknameRequired')) {
    return sendFailureMessages[1];
  }
  if (isDiaryRefusal(error, 'forbidden')) {
    return sendFailureMessages[2];
  }
  if (error instanceof HttpError && error.status === 400) {
    return sendFailureMessages[3];
  }
  if (error instanceof HttpError && error.status === 429) {
    return sendFailureMessages[4];
  }
  return sendFailureMessages[5];
}

/** A photo the server would not attach (expired, already used, never sent): choose it again. */
export const imageUnusableMessage = 'Não foi possível anexar esta foto. Escolha de novo.';

/** Every text `sendFailureMessage` can return. */
export const sendFailureMessages = [
  'Este diário não existe mais.',
  'Escolha seu @apelido no Início.',
  'Sua conta não pode escrever aqui.',
  'A mensagem não foi aceita. Confira o texto.',
  'Muitas mensagens seguidas. Aguarde um minuto.',
  'Não foi possível enviar. Tente de novo.',
  imageUnusableMessage,
] as const;

/** Every text `diaryFailureMessage` can return: the room a diary's request alert keeps. */
export const diaryFailureMessages: readonly string[] = [
  diaryGoneMessage,
  messageGoneMessage,
  staleDiaryMessage,
  nicknameRequiredMessage,
  forbiddenMessage,
  invalidInputMessage,
  rateLimitedMessage,
  unavailableMessage,
];

export const diaryTitleMax = 80;
export const strainMax = 60;
export const strainsMax = 10;
export const messageMax = 4000;
/** The composer shows its count from here on, near the limit. */
export const messageCountFrom = 3500;

/** Code points after NFC and trimming, as og-lab-be counts them. */
export function textLength(value: string): number {
  return Array.from(value.normalize('NFC').trim()).length;
}

/** No control or format character, except a line feed where line breaks are allowed. */
function hasForbiddenCharacter(value: string, lineBreaks: boolean): boolean {
  return /[\p{Cc}\p{Cf}]/u.test(lineBreaks ? value.replaceAll('\n', '') : value);
}

/** What is sent: NFC, trimmed, line breaks as line feeds. */
export function cleanText(value: string): string {
  return value.replaceAll('\r\n', '\n').normalize('NFC').trim();
}

/** Every error `diaryTitleError` can return: the room «Nome do diário» keeps. */
export const diaryTitleMessages = [
  'Dê um nome ao diário.',
  `O nome pode ter até ${String(diaryTitleMax)} caracteres.`,
  'O nome tem um caractere que não pode ser usado.',
] as const;

export function diaryTitleError(value: string): string | undefined {
  const length = textLength(value);

  if (length === 0) {
    return diaryTitleMessages[0];
  }
  if (length > diaryTitleMax) {
    return diaryTitleMessages[1];
  }
  return hasForbiddenCharacter(cleanText(value), false) ? diaryTitleMessages[2] : undefined;
}

/** Every error the strains can show: the room «Genéticas» keeps. */
export const strainMessages = [
  'Adicione pelo menos uma genética.',
  `Cada genética pode ter até ${String(strainMax)} caracteres.`,
  'Essa genética já está na lista.',
  `O diário pode ter até ${String(strainsMax)} genéticas.`,
  'A genética tem um caractere que não pode ser usado.',
  'Escreva o nome da genética.',
] as const;

const sameStrain = (a: string, b: string) => cleanText(a).toLocaleLowerCase('pt-BR') === cleanText(b).toLocaleLowerCase('pt-BR');

/** Why `candidate` cannot join `strains`, or `undefined`. */
export function newStrainError(candidate: string, strains: readonly string[]): string | undefined {
  const length = textLength(candidate);

  if (length === 0) {
    return strainMessages[5];
  }
  if (length > strainMax) {
    return strainMessages[1];
  }
  if (hasForbiddenCharacter(cleanText(candidate), false)) {
    return strainMessages[4];
  }
  if (strains.some((strain) => sameStrain(strain, candidate))) {
    return strainMessages[2];
  }
  return strains.length >= strainsMax ? strainMessages[3] : undefined;
}

/** Why a whole set of strains cannot be saved, or `undefined`. */
export function strainsError(strains: readonly string[]): string | undefined {
  return strains.length === 0 ? strainMessages[0] : undefined;
}

/** Every error `messageTextError` can return. */
export const messageTextMessages = [
  'Escreva a mensagem.',
  `A mensagem pode ter até ${messageMax.toLocaleString('pt-BR')} caracteres.`,
  'A mensagem tem um caractere que não pode ser usado.',
] as const;

/**
 * Why a message's text cannot be sent, or `undefined`. `withImage`: beside an image the text may
 * be empty (readings chosen 19), when posting one or editing a message that has one.
 */
export function messageTextError(value: string, withImage = false): string | undefined {
  const length = textLength(value);

  if (length === 0) {
    return withImage ? undefined : messageTextMessages[0];
  }
  if (length > messageMax) {
    return messageTextMessages[1];
  }
  return hasForbiddenCharacter(cleanText(value), true) ? messageTextMessages[2] : undefined;
}
