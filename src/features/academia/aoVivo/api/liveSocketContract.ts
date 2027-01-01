import { HttpError, isContractError } from '../../../../lib/httpErrors';
import { hasExactKeys, isRecord } from '../../../../lib/json';
import { isInstant } from '../../../diarios/api/diaryFields';

/*
 * The runtime validator of the room's side of `contracts/academy-live/v1/` («The socket» and
 * `POST /academy/live/{classId}/ticket`): every socket message and the ticket's body are checked
 * here before the room reads them, and anything off-contract throws `LiveSocketContractError`.
 * The messages the app sends are built here too, so they keep the contract's shapes. The
 * other HTTP bodies of the contract are read by `liveContract.ts`.
 */

export class LiveSocketContractError extends Error {
  override readonly name = 'LiveSocketContractError';
}

/** The pass into one class's room: one socket, within 30 seconds (contract, «The model»). */
export interface LiveTicket {
  readonly id: string;
  readonly classId: string;
  readonly expiresAt: string;
}

export const mediaKinds = ['mic', 'camera', 'screen'] as const;

/** The three tracks a person may publish. */
export type MediaKind = (typeof mediaKinds)[number];

export const cameraLayers = ['h', 'm', 'l'] as const;

/** A camera's simulcast layer: high, medium or low. */
export type CameraLayer = (typeof cameraLayers)[number];

export const liveRoles = ['host', 'moderator', 'member'] as const;

export type LiveRole = (typeof liveRoles)[number];

/** A person in the room, as the socket names them: never an account id. */
export interface LivePerson {
  readonly participantId: string;
  readonly nickname: string;
  readonly role: LiveRole;
  readonly micOn: boolean;
  readonly cameraOn: boolean;
  readonly screenOn: boolean;
  readonly handRaisedAt: string | null;
}

/** The tracks the room forwards: at most 6 voices, 6 cameras and one screen (readings chosen 4). */
export interface Forwarded {
  readonly mic: readonly string[];
  readonly camera: readonly string[];
  readonly screen: string | null;
}

export const liveRefusalReasons = ['invalid', 'not-moderator', 'not-forwarded', 'limit', 'unknown-participant', 'not-published', 'busy', 'sfu'] as const;

export type LiveRefusalReason = (typeof liveRefusalReasons)[number];

export const liveClientTypes = ['publish', 'media', 'speaking', 'hand', 'pull', 'layer', 'answer', 'drop', 'stop', 'lower', 'remove', 'end'] as const;

export type LiveClientType = (typeof liveClientTypes)[number];

/** What og-lab-be sends on the room's socket. */
export type LiveServerMessage =
  | {
      readonly type: 'welcome';
      readonly participantId: string;
      readonly classId: string;
      readonly title: string;
      readonly capacity: number;
      readonly role: LiveRole;
      readonly openedAt: string;
      readonly endsAt: string;
    }
  | { readonly type: 'state'; readonly people: readonly LivePerson[]; readonly forwarded: Forwarded }
  | { readonly type: 'published'; readonly kind: MediaKind; readonly sdp: string }
  | { readonly type: 'pulled'; readonly participantId: string; readonly kind: MediaKind; readonly mid: string; readonly sdp: string | null }
  | { readonly type: 'renegotiated' }
  | { readonly type: 'dropped'; readonly mids: readonly string[] }
  | { readonly type: 'stopped'; readonly kind: MediaKind }
  | { readonly type: 'refused'; readonly request: LiveClientType; readonly reason: LiveRefusalReason };

/** What the app sends on the room's socket. */
export type LiveClientMessage =
  | { readonly type: 'publish'; readonly kind: MediaKind; readonly sdp: string; readonly mid: string }
  | { readonly type: 'media'; readonly kind: MediaKind; readonly on: boolean }
  | { readonly type: 'speaking'; readonly on: boolean }
  | { readonly type: 'hand'; readonly up: boolean }
  | { readonly type: 'pull'; readonly participantId: string; readonly kind: MediaKind; readonly layer: CameraLayer | null }
  | { readonly type: 'layer'; readonly mid: string; readonly layer: CameraLayer }
  | { readonly type: 'answer'; readonly sdp: string }
  | { readonly type: 'drop'; readonly mids: readonly string[] }
  | { readonly type: 'stop'; readonly participantId: string; readonly kind: MediaKind }
  | { readonly type: 'lower'; readonly participantId: string }
  | { readonly type: 'remove'; readonly participantId: string }
  | { readonly type: 'end' };

/** At most this many voices and cameras are forwarded at once (readings chosen 4). */
export const maxForwarded = 6;

/** The most media ids one `drop` or `dropped` names: 6 voices, 6 cameras and a screen. */
export const maxMids = 13;

/** The most people a room takes (contract, «The model»). */
export const maxCapacity = 50;

/** The socket's close codes the app tells apart (contract, «The socket»). */
export const liveCloseCodes = {
  elsewhere: 4000,
  removed: 4001,
  closed: 4002,
  tooManyRefusals: 4003,
  ended: 4005,
  serverError: 1011,
} as const;

const isText = (value: unknown): value is string => typeof value === 'string' && value.length > 0;

/** A class's id: `lc-` and 12 lower-case hexadecimal characters. */
export const isLiveClassId = (value: unknown): value is string => typeof value === 'string' && /^lc-[0-9a-f]{12}$/.test(value);

export const isLiveParticipantId = (value: unknown): value is string => typeof value === 'string' && /^p-[0-9a-f]{8}$/.test(value);

const isTicketId = (value: unknown): value is string => typeof value === 'string' && /^[A-Za-z0-9_-]{32}$/.test(value);

const isMid = (value: unknown): value is string => isText(value) && value.length <= 32;

export const isMediaKind = (value: unknown): value is MediaKind => mediaKinds.some((kind) => kind === value);

export const isCameraLayer = (value: unknown): value is CameraLayer => cameraLayers.some((layer) => layer === value);

const isRole = (value: unknown): value is LiveRole => liveRoles.some((role) => role === value);

const isRefusalReason = (value: unknown): value is LiveRefusalReason => liveRefusalReasons.some((reason) => reason === value);

const isClientType = (value: unknown): value is LiveClientType => liveClientTypes.some((type) => type === value);

const isCapacity = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 2 && value <= maxCapacity;

/** The body of `POST /academy/live/{classId}/ticket` (201). */
export function parseLiveTicketBody(data: unknown): LiveTicket {
  if (!hasExactKeys(data, ['ticket'])) {
    throw new LiveSocketContractError('A body without exactly «ticket»');
  }

  const ticket = data['ticket'];

  if (!hasExactKeys(ticket, ['id', 'classId', 'expiresAt'])) {
    throw new LiveSocketContractError('A ticket without exactly its three keys');
  }
  if (!isTicketId(ticket['id']) || !isLiveClassId(ticket['classId']) || !isInstant(ticket['expiresAt'])) {
    throw new LiveSocketContractError('A ticket whose fields are off-contract');
  }
  return { id: ticket['id'], classId: ticket['classId'], expiresAt: ticket['expiresAt'] };
}

const personKeys = ['participantId', 'nickname', 'role', 'micOn', 'cameraOn', 'screenOn', 'handRaisedAt'] as const;

function parsePerson(value: unknown): LivePerson {
  if (!hasExactKeys(value, personKeys)) {
    throw new LiveSocketContractError('A person without exactly their seven keys');
  }

  const { participantId, nickname, role, micOn, cameraOn, screenOn, handRaisedAt } = value;

  if (
    !isLiveParticipantId(participantId) ||
    !isText(nickname) ||
    !isRole(role) ||
    typeof micOn !== 'boolean' ||
    typeof cameraOn !== 'boolean' ||
    typeof screenOn !== 'boolean' ||
    (handRaisedAt !== null && !isInstant(handRaisedAt))
  ) {
    throw new LiveSocketContractError('A person whose fields are off-contract');
  }
  return { participantId, nickname, role, micOn, cameraOn, screenOn, handRaisedAt };
}

function parseIds(value: unknown): readonly string[] {
  if (!Array.isArray(value) || value.length > maxForwarded || !value.every(isLiveParticipantId)) {
    throw new LiveSocketContractError('Forwarded ids that are not at most 6 participant ids');
  }
  return value.filter(isLiveParticipantId);
}

function parseForwarded(value: unknown): Forwarded {
  if (!hasExactKeys(value, ['mic', 'camera', 'screen'])) {
    throw new LiveSocketContractError('«forwarded» without exactly «mic», «camera» and «screen»');
  }

  const { screen } = value;

  if (screen !== null && !isLiveParticipantId(screen)) {
    throw new LiveSocketContractError('A forwarded screen that is not a participant id');
  }
  return { mic: parseIds(value['mic']), camera: parseIds(value['camera']), screen };
}

function parseMids(value: unknown): readonly string[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > maxMids || !value.every(isMid)) {
    throw new LiveSocketContractError('Media ids that are not 1 to 13 strings');
  }
  return value.filter(isMid);
}

const welcomeKeys = ['type', 'participantId', 'classId', 'title', 'capacity', 'role', 'openedAt', 'endsAt'] as const;

function parseWelcome(value: Readonly<Record<string, unknown>>): LiveServerMessage | null {
  if (!hasExactKeys(value, welcomeKeys)) {
    return null;
  }

  const { participantId, classId, title, capacity, role, openedAt, endsAt } = value;

  if (isLiveParticipantId(participantId) && isLiveClassId(classId) && isText(title) && isCapacity(capacity) && isRole(role) && isInstant(openedAt) && isInstant(endsAt)) {
    return { type: 'welcome', participantId, classId, title, capacity, role, openedAt, endsAt };
  }
  return null;
}

function parseState(value: Readonly<Record<string, unknown>>): LiveServerMessage | null {
  const { people } = value;

  if (!hasExactKeys(value, ['type', 'people', 'forwarded']) || !Array.isArray(people) || people.length > maxCapacity) {
    return null;
  }
  return { type: 'state', people: people.map(parsePerson), forwarded: parseForwarded(value['forwarded']) };
}

function parsePulled(value: Readonly<Record<string, unknown>>): LiveServerMessage | null {
  const { participantId, kind, mid, sdp } = value;

  if (hasExactKeys(value, ['type', 'participantId', 'kind', 'mid', 'sdp']) && isLiveParticipantId(participantId) && isMediaKind(kind) && isMid(mid) && (sdp === null || isText(sdp))) {
    return { type: 'pulled', participantId, kind, mid, sdp };
  }
  return null;
}

/** The message of each `type`, or `null` when its fields are off-contract. */
function parseOfType(type: string, value: Readonly<Record<string, unknown>>): LiveServerMessage | null {
  switch (type) {
    case 'welcome':
      return parseWelcome(value);
    case 'state':
      return parseState(value);
    case 'published': {
      const { kind, sdp } = value;
      return hasExactKeys(value, ['type', 'kind', 'sdp']) && isMediaKind(kind) && isText(sdp) ? { type: 'published', kind, sdp } : null;
    }
    case 'pulled':
      return parsePulled(value);
    case 'renegotiated':
      return hasExactKeys(value, ['type']) ? { type } : null;
    case 'dropped':
      return hasExactKeys(value, ['type', 'mids']) ? { type: 'dropped', mids: parseMids(value['mids']) } : null;
    case 'stopped': {
      const { kind } = value;
      return hasExactKeys(value, ['type', 'kind']) && isMediaKind(kind) ? { type: 'stopped', kind } : null;
    }
    case 'refused': {
      const { request, reason } = value;
      return hasExactKeys(value, ['type', 'request', 'reason']) && isClientType(request) && isRefusalReason(reason) ? { type: 'refused', request, reason } : null;
    }
    default:
      throw new LiveSocketContractError('A message of an unknown «type»');
  }
}

/** One server message of the room's socket, from its text frame. */
export function parseLiveServerMessage(text: string): LiveServerMessage {
  let value: unknown;

  try {
    value = JSON.parse(text);
  } catch {
    throw new LiveSocketContractError('A frame that is not JSON');
  }

  if (!isRecord(value) || typeof value['type'] !== 'string') {
    throw new LiveSocketContractError('A message without a «type»');
  }

  const type: string = value['type'];
  const message = parseOfType(type, value);

  if (message === null) {
    throw new LiveSocketContractError(`A «${type}» message off-contract`);
  }
  return message;
}

/** The text frame of a client message. */
export function liveClientFrame(message: LiveClientMessage): string {
  return JSON.stringify(message);
}

/**
 * The refusals of the ticket the room tells apart, by status and exact `error` string, never
 * shown. `liveSocketContract.test.ts` pins them to the fixtures.
 */
export const liveTicketRefusals = {
  notFound: { status: 404, error: 'Live class not found.' },
  forbidden: { status: 403, error: 'Forbidden.' },
  nicknameRequired: { status: 409, error: 'A nickname is required to enter a live class.' },
  roomClosed: { status: 409, error: 'This live class room is not open.' },
  roomPaused: { status: 409, error: "This month's live class hours are used up." },
  roomFull: { status: 409, error: 'This live class room is full.' },
} as const;

export type LiveTicketRefusal = keyof typeof liveTicketRefusals;

export function isLiveTicketRefusal(error: unknown, refusal: LiveTicketRefusal): boolean {
  const { status, error: text } = liveTicketRefusals[refusal];
  return isContractError(error, status, text);
}

/** The pt-BR text of each refusal and failure of the ticket; the server's text is never shown. */
export const liveTicketFailureTexts = {
  notFound: 'Essa aula não está mais disponível.',
  forbidden: 'Sua conta ainda não pode entrar nas aulas ao vivo.',
  nicknameRequired: 'Escolha seu @apelido no Início antes de entrar numa aula ao vivo.',
  roomClosed: 'A sala desta aula não está aberta agora.',
  roomPaused: 'As horas de aula ao vivo deste mês acabaram, e esta sala não abriu.',
  roomFull: 'A sala está cheia. Assim que alguém sair, a vaga abre.',
  invalidInput: 'Esse endereço não é de uma aula ao vivo.',
  rateLimited: 'Muitas tentativas seguidas. Aguarde um minuto e tente de novo.',
  unavailable: 'Não foi possível entrar agora. Tente de novo em instantes.',
} as const;

export type LiveTicketFailure = keyof typeof liveTicketFailureTexts;

const refusalOrder: readonly LiveTicketRefusal[] = ['notFound', 'forbidden', 'nicknameRequired', 'roomClosed', 'roomPaused', 'roomFull'];

/** Which failure a ticket request ended in. */
export function liveTicketFailure(error: unknown): LiveTicketFailure {
  const refusal = refusalOrder.find((candidate) => isLiveTicketRefusal(error, candidate));

  if (refusal !== undefined) {
    return refusal;
  }
  if (error instanceof HttpError && error.status === 400) {
    return 'invalidInput';
  }
  if (error instanceof HttpError && error.status === 429) {
    return 'rateLimited';
  }
  return 'unavailable';
}
