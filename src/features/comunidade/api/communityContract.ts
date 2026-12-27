import { HttpError, isContractError } from '../../../lib/httpErrors';
import { hasExactKeys } from '../../../lib/json';
import { imageUnusableMessage } from '../../diarios/api/diariesContract';
import { isCursor, isFeedVersion, isInstant } from '../../diarios/api/diaryFields';
import { type MessageImage, readMessageImage } from '../../media/api/messageImage';
import { invalidInputMessage } from '../../perfil/api/profileContract';

/*
 * The runtime validator of `contracts/community/v1/`: every body the app reads is checked here
 * before a screen sees it, and anything off-contract throws `CommunityContractError`.
 */

export class CommunityContractError extends Error {
  override readonly name = 'CommunityContractError';
}

/** A fixed group of tabs (readings chosen 2): «Comunidade OG», «Boteco do OG», «Grupo da T.I.». */
export interface TabGroup {
  readonly id: string;
  readonly name: string;
}

/** The newest message of a tab, removed ones included, as the list shows it. */
export interface TabLastMessage {
  readonly author: { readonly nickname: string };
  /** `""` for a message that is only an image; `null` once removed. */
  readonly text: string | null;
  readonly hasImage: boolean;
  readonly removed: boolean;
  readonly createdAt: string;
}

/** A tab the reader may view: a Discord text channel, created by the team alone (contract, «The model»). */
export interface CommunityTab {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly group: TabGroup;
  readonly lastMessage: TabLastMessage | null;
  readonly lastActivityAt: string | null;
  readonly hasNew: boolean;
  readonly pinned: boolean;
  /** Whether the reader holds `participate` on the tab's page. */
  readonly canPost: boolean;
}

/** A message of a tab's feed; a removed one has `text` and `image` `null` and every flag `false`. */
export interface CommunityMessage {
  readonly id: string;
  readonly author: { readonly nickname: string };
  /** `""` for a message that is only an image; `null` once removed. */
  readonly text: string | null;
  readonly image: MessageImage | null;
  readonly createdAt: string;
  readonly editedAt: string | null;
  readonly removed: boolean;
  readonly canEdit: boolean;
  readonly canDelete: boolean;
  readonly canReport: boolean;
  readonly canRemove: boolean;
}

export interface CommunityMessagePage {
  readonly messages: readonly CommunityMessage[];
  readonly nextBefore: string | null;
}

export interface CommunityFeedChanges {
  readonly feedVersion: string;
  readonly reset: boolean;
  readonly messages: readonly CommunityMessage[];
  readonly deletedIds: readonly string[];
}

const isText = (value: unknown): value is string => typeof value === 'string' && value.length > 0;

/** A tab's id: the slug of its catalogue page `comunidade.<id>`, 1 to 40 of `a-z`, `0-9` and `-`. */
const isTabId = (value: unknown): value is string => typeof value === 'string' && /^[a-z0-9-]{1,40}$/.test(value);

function parseList<T>(value: unknown, parse: (item: unknown) => T, what: string): readonly T[] {
  if (!Array.isArray(value)) {
    throw new CommunityContractError(`${what} that is not a list`);
  }
  return value.map(parse);
}

function parseNickname(value: unknown): { readonly nickname: string } {
  if (!hasExactKeys(value, ['nickname']) || !isText(value['nickname'])) {
    throw new CommunityContractError('An author without exactly a string «nickname»');
  }
  return { nickname: value['nickname'] };
}

function parseGroup(value: unknown): TabGroup {
  if (!hasExactKeys(value, ['id', 'name']) || !isText(value['id']) || !isText(value['name'])) {
    throw new CommunityContractError('A group without exactly a string «id» and «name»');
  }
  return { id: value['id'], name: value['name'] };
}

function parseLastMessage(value: unknown): TabLastMessage | null {
  if (value === null) {
    return null;
  }
  if (!hasExactKeys(value, ['author', 'text', 'hasImage', 'removed', 'createdAt'])) {
    throw new CommunityContractError('A last message without exactly its five keys');
  }

  const { text, hasImage, removed, createdAt } = value;

  if (typeof hasImage !== 'boolean' || typeof removed !== 'boolean' || !isInstant(createdAt)) {
    throw new CommunityContractError('A last message whose flags or date are off-contract');
  }
  if (removed ? text !== null || hasImage : typeof text !== 'string' || (text === '' && !hasImage)) {
    throw new CommunityContractError('A removed last message with text or an image, or a last message with neither');
  }
  return { author: parseNickname(value['author']), text: typeof text === 'string' ? text : null, hasImage, removed, createdAt };
}

const tabKeys = ['id', 'name', 'description', 'group', 'lastMessage', 'lastActivityAt', 'hasNew', 'pinned', 'canPost'] as const;

export function parseTab(value: unknown): CommunityTab {
  if (!hasExactKeys(value, tabKeys)) {
    throw new CommunityContractError('A tab without exactly its nine keys');
  }

  const { id, name, description, lastActivityAt, hasNew, pinned, canPost } = value;

  if (!isTabId(id) || !isText(name) || typeof description !== 'string') {
    throw new CommunityContractError('A tab whose id or names are off-contract');
  }
  if ((lastActivityAt !== null && !isInstant(lastActivityAt)) || typeof hasNew !== 'boolean' || typeof pinned !== 'boolean' || typeof canPost !== 'boolean') {
    throw new CommunityContractError('A tab whose date or reader flags are off-contract');
  }
  return {
    id,
    name,
    description,
    group: parseGroup(value['group']),
    lastMessage: parseLastMessage(value['lastMessage']),
    lastActivityAt,
    hasNew,
    pinned,
    canPost,
  };
}

const messageKeys = ['id', 'author', 'text', 'image', 'createdAt', 'editedAt', 'removed', 'canEdit', 'canDelete', 'canReport', 'canRemove'] as const;

export function parseCommunityMessage(value: unknown): CommunityMessage {
  if (!hasExactKeys(value, messageKeys)) {
    throw new CommunityContractError('A message without exactly its eleven keys');
  }

  const image = readMessageImage(value['image']);
  const { id, text, createdAt, editedAt, removed, canEdit, canDelete, canReport, canRemove } = value;
  const flags = [removed, canEdit, canDelete, canReport, canRemove];

  if (!isText(id) || !isInstant(createdAt) || (editedAt !== null && !isInstant(editedAt))) {
    throw new CommunityContractError('A message whose id or dates are off-contract');
  }
  if (!flags.every((flag) => typeof flag === 'boolean')) {
    throw new CommunityContractError('A message whose flags are not booleans');
  }
  if (removed === true ? text !== null || canEdit === true || canDelete === true || canReport === true || canRemove === true : typeof text !== 'string') {
    throw new CommunityContractError('A removed message with text or abilities, or a message without text');
  }
  if (image === undefined || (removed === true && image !== null) || (text === '' && image === null)) {
    throw new CommunityContractError('A message whose image is off-contract, a removed message with an image, or an empty message');
  }
  return {
    id,
    author: parseNickname(value['author']),
    text: typeof text === 'string' ? text : null,
    image,
    createdAt,
    editedAt,
    removed: removed === true,
    canEdit: canEdit === true,
    canDelete: canDelete === true,
    canReport: canReport === true,
    canRemove: canRemove === true,
  };
}

/** `tabs.default.json`, `tabs.empty.json`: `{ "tabs": [...] }`, in the catalogue's order. */
export function parseTabsBody(data: unknown): readonly CommunityTab[] {
  if (!hasExactKeys(data, ['tabs'])) {
    throw new CommunityContractError('A tabs body without exactly the key «tabs»');
  }
  return parseList(data['tabs'], parseTab, 'Tabs');
}

/** `pinned.default.json`, `pinned.none.json`: `{ "tabs": [...] }`, the most recently pinned first. */
export const parsePinnedTabs = parseTabsBody;

/** `tab.default.json`: `{ "tab": … }`. */
export function parseTabBody(data: unknown): CommunityTab {
  if (!hasExactKeys(data, ['tab'])) {
    throw new CommunityContractError('A tab body without exactly the key «tab»');
  }
  return parseTab(data['tab']);
}

/** `messages.default.json`, `messages.empty.json`. */
export function parseCommunityMessagePage(data: unknown): CommunityMessagePage {
  if (!hasExactKeys(data, ['messages', 'nextBefore']) || !isCursor(data['nextBefore'])) {
    throw new CommunityContractError('A feed body without exactly «messages» and a cursor');
  }
  return { messages: parseList(data['messages'], parseCommunityMessage, 'Messages'), nextBefore: data['nextBefore'] };
}

/** `message.created.json`, `message.created-image.json`, `message.default.json`: `{ "message": … }`. */
export function parseCommunityMessageBody(data: unknown): CommunityMessage {
  if (!hasExactKeys(data, ['message'])) {
    throw new CommunityContractError('A message body without exactly the key «message»');
  }
  return parseCommunityMessage(data['message']);
}

/** `changes.default.json`, `changes.none.json`, `changes.reset.json`. */
export function parseCommunityChanges(data: unknown): CommunityFeedChanges {
  if (!hasExactKeys(data, ['feedVersion', 'reset', 'messages', 'deletedIds'])) {
    throw new CommunityContractError('A changes body without exactly its four keys');
  }

  const { feedVersion, reset } = data;

  if (!isFeedVersion(feedVersion) || typeof reset !== 'boolean') {
    throw new CommunityContractError('A changes body whose version or reset is off-contract');
  }
  return {
    feedVersion,
    reset,
    messages: parseList(data['messages'], parseCommunityMessage, 'Changed messages'),
    deletedIds: parseList(
      data['deletedIds'],
      (id) => {
        if (!isText(id)) {
          throw new CommunityContractError('A deleted id that is not a string');
        }
        return id;
      },
      'Deleted ids',
    ),
  };
}

/** A tab as the admins manage it (readings chosen 12 and 13): archived ones included. */
export interface ManagedTab {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly group: TabGroup;
  readonly archived: boolean;
  /** Its messages, removed ones included. */
  readonly messageCount: number;
  /** The images its messages still carry. */
  readonly imageCount: number;
}

/** `managed.default.json`: every group and every tab, in their order. */
export interface ManagedTabs {
  readonly groups: readonly TabGroup[];
  readonly tabs: readonly ManagedTab[];
}

const isCount = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;

const managedKeys = ['id', 'name', 'description', 'group', 'archived', 'messageCount', 'imageCount'] as const;

export function parseManagedTab(value: unknown): ManagedTab {
  if (!hasExactKeys(value, managedKeys)) {
    throw new CommunityContractError('A managed tab without exactly its seven keys');
  }

  const { id, name, description, archived, messageCount, imageCount } = value;

  if (!isTabId(id) || !isText(name) || typeof description !== 'string') {
    throw new CommunityContractError('A managed tab whose id or names are off-contract');
  }
  if (typeof archived !== 'boolean' || !isCount(messageCount) || !isCount(imageCount)) {
    throw new CommunityContractError('A managed tab whose flag or counts are off-contract');
  }
  return { id, name, description, group: parseGroup(value['group']), archived, messageCount, imageCount };
}

/** `managed.default.json`: `{ "groups": [...], "tabs": [...] }`. */
export function parseManagedTabs(data: unknown): ManagedTabs {
  if (!hasExactKeys(data, ['groups', 'tabs'])) {
    throw new CommunityContractError('A managed tabs body without exactly «groups» and «tabs»');
  }
  return { groups: parseList(data['groups'], parseGroup, 'Groups'), tabs: parseList(data['tabs'], parseManagedTab, 'Managed tabs') };
}

/** `managed-tab.created.json`, `managed-tab.default.json`: `{ "tab": … }`. */
export function parseManagedTabBody(data: unknown): ManagedTab {
  if (!hasExactKeys(data, ['tab'])) {
    throw new CommunityContractError('A managed tab body without exactly the key «tab»');
  }
  return parseManagedTab(data['tab']);
}

/**
 * A tab's or a group's id as og-lab-be makes it from its name (readings chosen 12), so the
 * dialog shows it beforehand: NFD, the marks dropped, lower case, each run of anything but `a`
 * to `z` one `-`, the `-` at both ends dropped, cut at 40 and the `-` at the end dropped again.
 */
export function slugOf(name: string): string {
  return name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/, '');
}

/** A 204 sends no body; anything else is off-contract. */
export function parseNoContent(data: unknown): null {
  if (data !== null) {
    throw new CommunityContractError('A 204 with a body');
  }
  return null;
}

/**
 * The refusals of `contracts/community/v1/` the screens tell apart, by status and exact `error`
 * string, never shown. `communityContract.test.ts` pins them to the fixtures.
 */
export const communityRefusals = {
  notFound: { status: 404, error: 'Community tab or message not found.' },
  forbidden: { status: 403, error: 'This community action is not allowed.' },
  nicknameRequired: { status: 409, error: 'A nickname is required to post.' },
  pinsFull: { status: 409, error: 'Too many pinned feeds.' },
  imageUnusable: { status: 422, error: 'The image cannot be attached.' },
  nameTaken: { status: 409, error: 'A community tab with this name already exists.' },
  groupTaken: { status: 409, error: 'A community group with this name already exists.' },
} as const;

export type CommunityRefusal = keyof typeof communityRefusals;

export function isCommunityRefusal(error: unknown, refusal: CommunityRefusal): boolean {
  const { status, error: text } = communityRefusals[refusal];
  return isContractError(error, status, text);
}

/** The pt-BR text of each refusal and failure; the server's text is never shown. */
export const communityFailureTexts = {
  notFound: 'Esta aba ou mensagem não existe mais ou você não tem acesso a ela.',
  forbidden: 'Sua conta não pode fazer isso na Comunidade.',
  nicknameRequired: 'Escolha seu @apelido no Início antes de escrever na Comunidade.',
  pinsFull: 'Você já tem 10 feeds fixados no Início. Desafixe um antes.',
  imageUnusable: imageUnusableMessage,
  nameTaken: 'Já existe uma aba com esse nome. Escolha outro.',
  groupTaken: 'Já existe um grupo com esse nome. Escolha outro.',
  invalidInput: invalidInputMessage,
  rateLimited: 'Muitas ações seguidas. Aguarde um minuto e tente de novo.',
  unavailable: 'Não foi possível concluir agora. Tente de novo em instantes.',
} as const;

const refusalOrder: readonly CommunityRefusal[] = ['notFound', 'forbidden', 'nicknameRequired', 'pinsFull', 'imageUnusable', 'nameTaken', 'groupTaken'];

/** The pt-BR text for a failed community request. */
export function communityFailureMessage(error: unknown): string {
  const refusal = refusalOrder.find((candidate) => isCommunityRefusal(error, candidate));

  if (refusal !== undefined) {
    return communityFailureTexts[refusal];
  }
  if (error instanceof HttpError && error.status === 400) {
    return communityFailureTexts.invalidInput;
  }
  if (error instanceof HttpError && error.status === 429) {
    return communityFailureTexts.rateLimited;
  }
  return communityFailureTexts.unavailable;
}
