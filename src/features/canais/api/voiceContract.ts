import { HttpError, isContractError } from '../../../lib/httpErrors';
import { hasExactKeys, isRecord } from '../../../lib/json';
import { isInstant } from '../../diarios/api/diaryFields';
import { invalidInputMessage } from '../../perfil/api/profileContract';

/*
 * The runtime validator of `contracts/voice/v1/`: every body and every socket message the app
 * reads is checked here before a screen sees it, and anything off-contract throws
 * `VoiceContractError`. The messages the app sends are built here too, so they keep its shapes.
 */

export class VoiceContractError extends Error {
  override readonly name = 'VoiceContractError';
}

export interface ChannelGroup {
  readonly id: string;
  readonly name: string;
}

/** A voice channel the reader may view (contract, «The model»). */
export interface VoiceChannel {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly group: ChannelGroup;
  readonly capacity: number;
  readonly people: number;
  readonly micsOn: number;
  /** Whether the reader holds `participate` on the channel's page. */
  readonly canJoin: boolean;
  /** Whether the reader holds `moderate` on it. */
  readonly canModerate: boolean;
}

/** The pass into one channel's room: one socket, within 30 seconds. */
export interface VoiceTicket {
  readonly id: string;
  readonly channelId: string;
  readonly expiresAt: string;
}

/** A person in a room as a reader outside it sees them (contract, readings chosen 11). */
export interface RoomListener {
  readonly nickname: string;
  readonly micOn: boolean;
  /** Speaking now; never with the microphone off. */
  readonly speaking: boolean;
}

/** Where a new channel goes: an existing group, or a new one with its name. */
export type NewChannelPlace = { readonly groupId: string } | { readonly groupName: string };

/** A new channel as `POST /voice/channels` takes it (readings chosen 10). */
export interface NewChannel {
  readonly name: string;
  readonly description: string;
  readonly capacity: number;
  readonly place: NewChannelPlace;
}

/** A channel just created: its id, made from its name, and its name. */
export interface CreatedChannel {
  readonly id: string;
  readonly name: string;
}

/** A person in the room, as the socket names them: never an account id. */
export interface RoomPerson {
  readonly participantId: string;
  readonly nickname: string;
  readonly micOn: boolean;
  readonly moderator: boolean;
}

export const refusalReasons = [
  'invalid',
  'not-moderator',
  'not-audible',
  'limit',
  'unknown-participant',
  'not-published',
  'busy',
  'sfu',
] as const;

export type RefusalReason = (typeof refusalReasons)[number];

export const clientTypes = ['publish', 'mic', 'speaking', 'pull', 'answer', 'drop', 'mute', 'remove'] as const;

export type ClientType = (typeof clientTypes)[number];

/** What og-lab-be sends on the room's socket. */
export type ServerMessage =
  | { readonly type: 'welcome'; readonly participantId: string; readonly channelId: string; readonly capacity: number; readonly moderator: boolean }
  | { readonly type: 'state'; readonly people: readonly RoomPerson[]; readonly audible: readonly string[] }
  | { readonly type: 'published'; readonly sdp: string }
  | { readonly type: 'pulled'; readonly participantId: string; readonly mid: string; readonly sdp: string | null }
  | { readonly type: 'renegotiated' }
  | { readonly type: 'dropped'; readonly mids: readonly string[] }
  | { readonly type: 'muted' }
  | { readonly type: 'refused'; readonly request: ClientType; readonly reason: RefusalReason };

/** What the app sends on the room's socket. */
export type ClientMessage =
  | { readonly type: 'publish'; readonly sdp: string; readonly mid: string }
  | { readonly type: 'mic'; readonly on: boolean }
  | { readonly type: 'speaking'; readonly on: boolean }
  | { readonly type: 'pull'; readonly participantId: string }
  | { readonly type: 'answer'; readonly sdp: string }
  | { readonly type: 'drop'; readonly mids: readonly string[] }
  | { readonly type: 'mute'; readonly participantId: string }
  | { readonly type: 'remove'; readonly participantId: string };

/** At most this many voices are transmitted at once (readings chosen 4). */
export const maxAudible = 6;

/** The socket's close codes the app tells apart (contract, «The socket»). */
export const closeCodes = {
  elsewhere: 4000,
  removed: 4001,
  closed: 4002,
  tooManyRefusals: 4003,
  deleted: 4004,
} as const;

/** The most people a room takes, and the least (contract, «The model»). */
export const capacityRange = { min: 2, max: 50 } as const;

const isText = (value: unknown): value is string => typeof value === 'string' && value.length > 0;
const isCount = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0;

/** A channel's id: the slug of its page `canais.<id>`, 1 to 40 of `a-z`, `0-9` and `-`. */
export const isChannelId = (value: unknown): value is string => typeof value === 'string' && /^[a-z0-9-]{1,40}$/.test(value);

export const isParticipantId = (value: unknown): value is string => typeof value === 'string' && /^p-[0-9a-f]{8}$/.test(value);

const isTicketId = (value: unknown): value is string => typeof value === 'string' && /^[A-Za-z0-9_-]{32}$/.test(value);

const isMid = (value: unknown): value is string => isText(value) && value.length <= 32;

function parseGroup(value: unknown): ChannelGroup {
  if (!hasExactKeys(value, ['id', 'name']) || !isText(value['id']) || !isText(value['name'])) {
    throw new VoiceContractError('A group without exactly a string «id» and «name»');
  }
  return { id: value['id'], name: value['name'] };
}

const channelKeys = ['id', 'name', 'description', 'group', 'capacity', 'people', 'micsOn', 'canJoin', 'canModerate'] as const;

export function parseChannel(value: unknown): VoiceChannel {
  if (!hasExactKeys(value, channelKeys)) {
    throw new VoiceContractError('A channel without exactly its nine keys');
  }

  const { id, name, description, capacity, people, micsOn, canJoin, canModerate } = value;

  if (!isChannelId(id) || !isText(name) || typeof description !== 'string') {
    throw new VoiceContractError('A channel whose id, name or description is off-contract');
  }
  if (!isCount(capacity) || capacity < 2 || capacity > 50 || !isCount(people) || !isCount(micsOn) || micsOn > people) {
    throw new VoiceContractError('A channel whose counts are off-contract');
  }
  if (typeof canJoin !== 'boolean' || typeof canModerate !== 'boolean') {
    throw new VoiceContractError('A channel whose flags are not booleans');
  }
  return { id, name, description, group: parseGroup(value['group']), capacity, people, micsOn, canJoin, canModerate };
}

export function parseChannelsBody(data: unknown): readonly VoiceChannel[] {
  if (!hasExactKeys(data, ['channels']) || !Array.isArray(data['channels'])) {
    throw new VoiceContractError('A list without exactly «channels»');
  }
  return data['channels'].map(parseChannel);
}

export function parseTicketBody(data: unknown): VoiceTicket {
  if (!hasExactKeys(data, ['ticket'])) {
    throw new VoiceContractError('A body without exactly «ticket»');
  }

  const ticket = data['ticket'];

  if (!hasExactKeys(ticket, ['id', 'channelId', 'expiresAt'])) {
    throw new VoiceContractError('A ticket without exactly its three keys');
  }
  if (!isTicketId(ticket['id']) || !isChannelId(ticket['channelId']) || !isInstant(ticket['expiresAt'])) {
    throw new VoiceContractError('A ticket whose fields are off-contract');
  }
  return { id: ticket['id'], channelId: ticket['channelId'], expiresAt: ticket['expiresAt'] };
}

export function parsePeopleBody(data: unknown): readonly RoomListener[] {
  if (!hasExactKeys(data, ['people']) || !Array.isArray(data['people'])) {
    throw new VoiceContractError('A body without exactly «people»');
  }
  return data['people'].map((value: unknown) => {
    if (!hasExactKeys(value, ['nickname', 'micOn', 'speaking'])) {
      throw new VoiceContractError('A listener without exactly their three keys');
    }

    const { nickname, micOn, speaking } = value;

    if (!isText(nickname) || typeof micOn !== 'boolean' || typeof speaking !== 'boolean' || (speaking && !micOn)) {
      throw new VoiceContractError('A listener whose fields are off-contract');
    }
    return { nickname, micOn, speaking };
  });
}

export function parseManageBody(data: unknown): readonly ChannelGroup[] {
  if (!hasExactKeys(data, ['groups']) || !Array.isArray(data['groups'])) {
    throw new VoiceContractError('A body without exactly «groups»');
  }
  return data['groups'].map(parseGroup);
}

export function parseCreatedBody(data: unknown): CreatedChannel {
  if (!hasExactKeys(data, ['channel'])) {
    throw new VoiceContractError('A body without exactly «channel»');
  }

  const channel = data['channel'];

  if (!hasExactKeys(channel, ['id', 'name']) || !isChannelId(channel['id']) || !isText(channel['name'])) {
    throw new VoiceContractError('A created channel off-contract');
  }
  return { id: channel['id'], name: channel['name'] };
}

/** A 204 sends no body; anything else is off-contract. */
export function parseNoContent(data: unknown): null {
  if (data !== null) {
    throw new VoiceContractError('A 204 with a body');
  }
  return null;
}

/** The body of `POST /voice/channels`. */
export function newChannelBody(channel: NewChannel): Record<string, string | number> {
  return { name: channel.name, description: channel.description, capacity: channel.capacity, ...channel.place };
}

/**
 * A channel's or a group's id as og-lab-be makes it from its name (readings chosen 10), so the
 * dialog shows it beforehand: NFD, the marks dropped, lower case, each run of anything but `a`
 * to `z` one `-`, the `-` at both ends dropped, cut at 40 and the `-` at the end dropped again.
 */
export function channelSlugOf(name: string): string {
  return name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/, '');
}

function parsePerson(value: unknown): RoomPerson {
  if (!hasExactKeys(value, ['participantId', 'nickname', 'micOn', 'moderator'])) {
    throw new VoiceContractError('A person without exactly their four keys');
  }

  const { participantId, nickname, micOn, moderator } = value;

  if (!isParticipantId(participantId) || !isText(nickname) || typeof micOn !== 'boolean' || typeof moderator !== 'boolean') {
    throw new VoiceContractError('A person whose fields are off-contract');
  }
  return { participantId, nickname, micOn, moderator };
}

function parseMids(value: unknown): readonly string[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > maxAudible || !value.every(isMid)) {
    throw new VoiceContractError('Media ids that are not 1 to 6 strings');
  }
  return value.filter(isMid);
}

const isRefusalReason = (value: unknown): value is RefusalReason => refusalReasons.some((reason) => reason === value);
const isClientType = (value: unknown): value is ClientType => clientTypes.some((type) => type === value);

/** One server message of the room's socket, from its text frame. */
export function parseServerMessage(text: string): ServerMessage {
  let value: unknown;

  try {
    value = JSON.parse(text);
  } catch {
    throw new VoiceContractError('A frame that is not JSON');
  }

  if (!isRecord(value) || typeof value['type'] !== 'string') {
    throw new VoiceContractError('A message without a «type»');
  }

  const type: string = value['type'];

  switch (type) {
    case 'welcome': {
      if (!hasExactKeys(value, ['type', 'participantId', 'channelId', 'capacity', 'moderator'])) {
        break;
      }
      const { participantId, channelId, capacity, moderator } = value;
      if (isParticipantId(participantId) && isChannelId(channelId) && isCount(capacity) && typeof moderator === 'boolean') {
        return { type: 'welcome', participantId, channelId, capacity, moderator };
      }
      break;
    }
    case 'state': {
      const { people, audible } = value;
      if (
        hasExactKeys(value, ['type', 'people', 'audible']) &&
        Array.isArray(people) &&
        Array.isArray(audible) &&
        audible.length <= maxAudible &&
        audible.every(isParticipantId)
      ) {
        return { type: 'state', people: people.map(parsePerson), audible: audible.filter(isParticipantId) };
      }
      break;
    }
    case 'published':
      if (hasExactKeys(value, ['type', 'sdp']) && isText(value['sdp'])) {
        return { type: 'published', sdp: value['sdp'] };
      }
      break;
    case 'pulled': {
      const { participantId, mid, sdp } = value;
      if (hasExactKeys(value, ['type', 'participantId', 'mid', 'sdp']) && isParticipantId(participantId) && isMid(mid) && (sdp === null || isText(sdp))) {
        return { type: 'pulled', participantId, mid, sdp };
      }
      break;
    }
    case 'renegotiated':
    case 'muted':
      if (hasExactKeys(value, ['type'])) {
        return { type };
      }
      break;
    case 'dropped':
      if (hasExactKeys(value, ['type', 'mids'])) {
        return { type: 'dropped', mids: parseMids(value['mids']) };
      }
      break;
    case 'refused': {
      const { request, reason } = value;
      if (hasExactKeys(value, ['type', 'request', 'reason']) && isClientType(request) && isRefusalReason(reason)) {
        return { type: 'refused', request, reason };
      }
      break;
    }
    default:
      throw new VoiceContractError('A message of an unknown «type»');
  }
  throw new VoiceContractError(`A «${type}» message off-contract`);
}

/** The text frame of a client message. */
export function clientFrame(message: ClientMessage): string {
  return JSON.stringify(message);
}

/**
 * The refusals of `contracts/voice/v1/` the screens tell apart, by status and exact `error`
 * string, never shown. `voiceContract.test.ts` pins them to the fixtures.
 */
export const voiceRefusals = {
  notFound: { status: 404, error: 'Voice channel not found.' },
  forbidden: { status: 403, error: 'This voice action is not allowed.' },
  nicknameRequired: { status: 409, error: 'A nickname is required to join a voice room.' },
  roomFull: { status: 409, error: 'This voice room is full.' },
  channelTaken: { status: 409, error: 'A voice channel with this name already exists.' },
  groupTaken: { status: 409, error: 'A voice group with this name already exists.' },
} as const;

export type VoiceRefusal = keyof typeof voiceRefusals;

export function isVoiceRefusal(error: unknown, refusal: VoiceRefusal): boolean {
  const { status, error: text } = voiceRefusals[refusal];
  return isContractError(error, status, text);
}

/** The pt-BR text of each refusal and failure; the server's text is never shown. */
export const voiceFailureTexts = {
  notFound: 'Esse canal não está mais disponível.',
  forbidden: 'Sua conta pode ver esta sala, mas ainda não entrar nela.',
  nicknameRequired: 'Escolha seu @apelido no Início antes de entrar numa sala.',
  roomFull: 'A sala está cheia. Assim que alguém sair, a vaga abre.',
  channelTaken: 'Já existe um canal com esse nome. Escolha outro.',
  groupTaken: 'Já existe um grupo com esse nome. Escolha outro.',
  invalidInput: invalidInputMessage,
  rateLimited: 'Muitas tentativas seguidas. Aguarde um minuto e tente de novo.',
  unavailable: 'Não foi possível entrar agora. Tente de novo em instantes.',
} as const;

const refusalOrder: readonly VoiceRefusal[] = ['notFound', 'forbidden', 'nicknameRequired', 'roomFull', 'channelTaken', 'groupTaken'];

/** The pt-BR text for a failed voice request. */
export function voiceFailureMessage(error: unknown): string {
  const refusal = refusalOrder.find((candidate) => isVoiceRefusal(error, candidate));

  if (refusal !== undefined) {
    return voiceFailureTexts[refusal];
  }
  if (error instanceof HttpError && error.status === 400) {
    return voiceFailureTexts.invalidInput;
  }
  if (error instanceof HttpError && error.status === 429) {
    return voiceFailureTexts.rateLimited;
  }
  return voiceFailureTexts.unavailable;
}
