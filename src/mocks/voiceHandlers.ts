import { HttpResponse, http, ws } from 'msw';

import channelTaken from '../../contracts/voice/v1/channel-taken.json';
import channelsDefault from '../../contracts/voice/v1/channels.default.json';
import forbidden from '../../contracts/voice/v1/forbidden.json';
import invalidInput from '../../contracts/voice/v1/invalid-input.json';
import groupTaken from '../../contracts/voice/v1/group-taken.json';
import nicknameRequired from '../../contracts/voice/v1/nickname-required.json';
import notFound from '../../contracts/voice/v1/not-found.json';
import roomFull from '../../contracts/voice/v1/room-full.json';
import stateFixture from '../../contracts/voice/v1/socket.state.json';
import unavailable from '../../contracts/voice/v1/unavailable.json';
import {
  capacityRange,
  type ChannelGroup,
  channelSlugOf,
  type ClientMessage,
  closeCodes,
  isChannelId,
  isParticipantId,
  maxAudible,
  type RoomListener,
  type RoomPerson,
  type ServerMessage,
  type VoiceChannel,
} from '../features/canais/api/voiceContract';
import { voicePaths } from '../features/canais/api/voicePaths';
import { hasExactKeys, isRecord } from '../lib/json';
import { mockAccessCheck, refuseRequest } from './accessCheck';
import { decide } from './accessStore';
import type { MockAccount } from './mockDirectory';
import { mockNicknameOf } from './profileHandlers';
import { type SessionScenario, bearerToken, fixtureResponse, mockAccountOf } from './sessionHandlers';

/**
 * `default`: the five channels of `channels.default.json`, people in three; `empty`: no channel
 * the reader may see; `full`: every room full; `error`: every voice route answers 503.
 */
export type VoiceScenario = 'default' | 'empty' | 'full' | 'error';

const voiceScenarios: readonly VoiceScenario[] = ['default', 'empty', 'full', 'error'];

export function readVoiceScenario(value: string | null): VoiceScenario {
  return voiceScenarios.find((scenario) => scenario === value) ?? 'default';
}

const noStore = { 'Cache-Control': 'no-store' };

/** The tickets the mock issued, each for one channel and one account, spent by the socket. */
const tickets = new Map<string, { readonly channelId: string; readonly account: MockAccount }>();

/** A channel as the mock keeps it: the fixture's, without the reader's flags. */
type StoredChannel = Omit<VoiceChannel, 'canJoin' | 'canModerate'>;

const seeded: readonly StoredChannel[] = channelsDefault.body.channels.map(({ id, name, description, group, capacity, people, micsOn }) => ({
  id,
  name,
  description,
  group,
  capacity,
  people,
  micsOn,
}));
const seededIds = new Set(seeded.map((channel) => channel.id));

/** The channels and groups, in order; moderators create and delete them (readings chosen 10). */
let channels: StoredChannel[] = [...seeded];
let groups: ChannelGroup[] = groupsOf(seeded);

/** The open stand-in rooms, by channel, so deleting a channel closes its room with `4004`. */
const openRooms = new Map<string, Set<{ close: (code?: number) => void }>>();

function groupsOf(list: readonly StoredChannel[]): ChannelGroup[] {
  return list.reduce<ChannelGroup[]>((found, channel) => (found.some((group) => group.id === channel.group.id) ? found : [...found, channel.group]), []);
}

export function resetMockVoice(): void {
  tickets.clear();
  channels = [...seeded];
  groups = groupsOf(seeded);
  openRooms.clear();
}

/** A seeded channel has a catalogue page of its own; a created one follows the area `canais`. */
function decideChannel(accountId: string, channelId: string, action: 'view' | 'participate' | 'moderate') {
  return decide(accountId, seededIds.has(channelId) ? `canais.${channelId}` : 'canais', action);
}

/**
 * Who is in a room, seen from outside: the socket fixture's people first, then made-up members
 * up to the channel's count, the first `micsOn` with the microphone on and the first speaking.
 */
function listenersOf(channel: StoredChannel): RoomListener[] {
  const named = stateFixture.message.people.filter((person) => person.participantId !== 'p-7f3a9c2e').map((person) => person.nickname);

  return Array.from({ length: channel.people }, (_, index) => ({
    nickname: named[index] ?? `membro${String(index + 1)}`,
    micOn: index < channel.micsOn,
    speaking: index === 0 && channel.micsOn > 0,
  }));
}

/** The body of `POST /voice/channels`, as the contract takes it, else `null`. */
function readNewChannel(body: unknown): { name: string; description: string; capacity: number; groupId?: string; groupName?: string } | null {
  const inGroup = hasExactKeys(body, ['name', 'description', 'capacity', 'groupId']);
  const inNewGroup = hasExactKeys(body, ['name', 'description', 'capacity', 'groupName']);

  if (!isRecord(body) || (!inGroup && !inNewGroup)) {
    return null;
  }

  const { name, description, capacity, groupId, groupName } = body;
  const text = (value: unknown, max: number) => (typeof value === 'string' && value.trim() === value && value.length <= max ? value : null);
  const fields = { name: text(name, 40), description: text(description, 300) };

  if (
    fields.name === null ||
    fields.name === '' ||
    fields.description === null ||
    typeof capacity !== 'number' ||
    !Number.isInteger(capacity) ||
    capacity < capacityRange.min ||
    capacity > capacityRange.max
  ) {
    return null;
  }
  if (inGroup) {
    return isChannelId(groupId) ? { name: fields.name, description: fields.description, capacity, groupId } : null;
  }

  const newName = text(groupName, 60);

  return newName === null || newName === '' ? null : { name: fields.name, description: fields.description, capacity, groupName: newName };
}

function ticketId(): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) => alphabet[byte % alphabet.length]).join('');
}

/** The channels the account may see, with its own `canJoin` and `canModerate`. */
function channelsFor(account: MockAccount, scenario: VoiceScenario): VoiceChannel[] {
  if (scenario === 'empty') {
    return [];
  }
  return channels
    .filter((channel) => decideChannel(account.id, channel.id, 'view').allowed)
    .map((channel) => ({
      ...channel,
      people: scenario === 'full' ? channel.capacity : channel.people,
      canJoin: decideChannel(account.id, channel.id, 'participate').allowed,
      canModerate: decideChannel(account.id, channel.id, 'moderate').allowed,
    }));
}

/** Every socket of the app's origin to `/voice/socket`, whatever its query. */
const voiceRoom = ws.link(/\/voice\/socket(\?.*)?$/);

/**
 * The voice routes of `contracts/voice/v1/`, behind the member checks. No `delay()`. The room
 * itself is `voiceSocketHandlers`: it welcomes the reader, lists the fixture's people with the
 * reader last, turns the microphone on and off and obeys a moderator. It has no SFU, so it
 * refuses `publish` and `pull` with `sfu`; the room still shows and the mute button works.
 */
export function voiceHandlers(scenarios: { readonly voice: VoiceScenario; readonly session?: SessionScenario }) {
  const member = async (request: Request): Promise<Response | MockAccount> => {
    const refused = await refuseRequest(request, scenarios.session === 'expired', mockAccessCheck);

    if (refused !== null) {
      return refused;
    }

    const account = mockAccountOf(bearerToken(request));

    return account ?? fixtureResponse(forbidden);
  };

  /** The reader, if they may manage the channels; else the answer to send. */
  const manager = async (request: Request): Promise<Response | MockAccount> => {
    const reader = await member(request);

    if (reader instanceof Response) {
      return reader;
    }
    if (scenarios.voice === 'error') {
      return fixtureResponse(unavailable);
    }
    return decide(reader.id, 'canais', 'moderate').allowed ? reader : fixtureResponse(forbidden);
  };

  return [
    http.get(voicePaths.manage, async ({ request }) => {
      const reader = await manager(request);

      return reader instanceof Response ? reader : HttpResponse.json({ groups }, { headers: noStore });
    }),
    http.post(voicePaths.channels, async ({ request }) => {
      const reader = await manager(request);

      if (reader instanceof Response) {
        return reader;
      }

      const input = readNewChannel(await request.json().catch(() => null));
      const id = input === null ? '' : channelSlugOf(input.name);
      const newGroupId = input?.groupName === undefined ? null : channelSlugOf(input.groupName);

      if (input === null || id === '' || newGroupId === '') {
        return fixtureResponse(invalidInput);
      }

      const group = input.groupId === undefined ? null : groups.find((each) => each.id === input.groupId);

      if (group === undefined) {
        return fixtureResponse(notFound);
      }
      if (channels.some((channel) => channel.id === id)) {
        return fixtureResponse(channelTaken);
      }
      if (newGroupId !== null && groups.some((each) => each.id === newGroupId)) {
        return fixtureResponse(groupTaken);
      }

      const placed: ChannelGroup = group ?? { id: newGroupId ?? '', name: input.groupName ?? '' };
      const created: StoredChannel = { id, name: input.name, description: input.description, group: placed, capacity: input.capacity, people: 0, micsOn: 0 };
      const after = channels.findLastIndex((channel) => channel.group.id === placed.id);

      channels = after === -1 ? [...channels, created] : [...channels.slice(0, after + 1), created, ...channels.slice(after + 1)];
      groups = group === null ? [...groups, placed] : groups;
      return HttpResponse.json({ channel: { id, name: input.name } }, { status: 201, headers: noStore });
    }),
    http.delete('/voice/channels/:channelId', async ({ request, params }) => {
      const reader = await manager(request);
      const { channelId } = params;

      if (reader instanceof Response) {
        return reader;
      }
      if (!isChannelId(channelId)) {
        return fixtureResponse(invalidInput);
      }

      const gone = channels.find((channel) => channel.id === channelId);

      if (gone === undefined) {
        return fixtureResponse(notFound);
      }
      channels = channels.filter((channel) => channel.id !== channelId);
      groups = groups.filter((group) => channels.some((channel) => channel.group.id === group.id));
      for (const client of openRooms.get(channelId) ?? []) {
        client.close(closeCodes.deleted);
      }
      openRooms.delete(channelId);
      return new HttpResponse(null, { status: 204, headers: noStore });
    }),
    http.get('/voice/channels/:channelId/people', async ({ request, params }) => {
      const reader = await member(request);
      const { channelId } = params;

      if (reader instanceof Response) {
        return reader;
      }
      if (scenarios.voice === 'error') {
        return fixtureResponse(unavailable);
      }
      if (!isChannelId(channelId)) {
        return fixtureResponse(invalidInput);
      }

      const channel = channelsFor(reader, scenarios.voice).find((each) => each.id === channelId);

      return channel === undefined ? fixtureResponse(notFound) : HttpResponse.json({ people: listenersOf(channel) }, { headers: noStore });
    }),
    http.get(voicePaths.channels, async ({ request }) => {
      const reader = await member(request);

      if (reader instanceof Response) {
        return reader;
      }
      if (scenarios.voice === 'error') {
        return fixtureResponse(unavailable);
      }
      return HttpResponse.json({ channels: channelsFor(reader, scenarios.voice) }, { headers: noStore });
    }),
    http.post('/voice/channels/:channelId/ticket', async ({ request, params }) => {
      const reader = await member(request);
      const { channelId } = params;

      if (reader instanceof Response) {
        return reader;
      }
      if (scenarios.voice === 'error') {
        return fixtureResponse(unavailable);
      }
      if (!isChannelId(channelId)) {
        return fixtureResponse(invalidInput);
      }

      const channel = channelsFor(reader, scenarios.voice).find((each) => each.id === channelId);

      if (channel === undefined) {
        return fixtureResponse(notFound);
      }
      if (!channel.canJoin) {
        return fixtureResponse(forbidden);
      }
      if (mockNicknameOf(reader) === null) {
        return fixtureResponse(nicknameRequired);
      }
      if (channel.people >= channel.capacity) {
        return fixtureResponse(roomFull);
      }

      const id = ticketId();

      tickets.set(id, { channelId, account: reader });
      return HttpResponse.json(
        { ticket: { id, channelId, expiresAt: new Date(Date.now() + 30_000).toISOString() } },
        { status: 201, headers: noStore },
      );
    }),
  ];
}

/**
 * The stand-in room on the socket, apart from the HTTP routes so `getResponse` can take those:
 * the dev worker adds it (browser.ts).
 */
export function voiceSocketHandlers() {
  return [
    voiceRoom.addEventListener('connection', ({ client }) => {
      const url = new URL(client.url);
      const ticket = tickets.get(url.searchParams.get('ticket') ?? '');
      const channelId = url.searchParams.get('channel');

      if (ticket === undefined || ticket.channelId !== channelId) {
        client.close(closeCodes.closed);
        return;
      }
      tickets.delete(url.searchParams.get('ticket') ?? '');
      openRooms.set(channelId, (openRooms.get(channelId) ?? new Set()).add(client));

      const me = 'p-0a0b0c0d';
      const moderator = decideChannel(ticket.account.id, channelId, 'moderate').allowed;
      let people: RoomPerson[] = [
        ...stateFixture.message.people.filter((person) => person.participantId !== me && person.participantId !== 'p-7f3a9c2e'),
        { participantId: me, nickname: mockNicknameOf(ticket.account) ?? 'voce', micOn: false, moderator },
      ];
      const send = (message: ServerMessage) => {
        client.send(JSON.stringify(message));
      };
      const sendState = () => {
        send({ type: 'state', people, audible: people.filter((person) => person.micOn).map((person) => person.participantId).slice(0, maxAudible) });
      };

      send({ type: 'welcome', participantId: me, channelId, capacity: 50, moderator });
      sendState();

      client.addEventListener('message', ({ data }) => {
        if (data === 'ping') {
          client.send('pong');
          return;
        }

        const message = readClientMessage(data);

        if (message === null) {
          send({ type: 'refused', request: 'mic', reason: 'invalid' });
          return;
        }
        switch (message.type) {
          case 'mic':
            people = people.map((person) => (person.participantId === me ? { ...person, micOn: message.on } : person));
            sendState();
            return;
          case 'mute':
          case 'remove':
            if (!moderator) {
              send({ type: 'refused', request: message.type, reason: 'not-moderator' });
              return;
            }
            people = message.type === 'remove'
              ? people.filter((person) => person.participantId !== message.participantId)
              : people.map((person) => (person.participantId === message.participantId ? { ...person, micOn: false } : person));
            sendState();
            return;
          case 'speaking':
            return;
          default:
            send({ type: 'refused', request: message.type, reason: 'sfu' });
        }
      });
    }),
  ];
}

/** The few client messages the stand-in room reads; anything else is `null`. */
function readClientMessage(data: unknown): ClientMessage | null {
  if (typeof data !== 'string') {
    return null;
  }

  let value: unknown;

  try {
    value = JSON.parse(data);
  } catch {
    return null;
  }
  if (!isRecord(value)) {
    return null;
  }

  const { type, on, participantId } = value;

  if ((type === 'mic' || type === 'speaking') && hasExactKeys(value, ['type', 'on']) && typeof on === 'boolean') {
    return { type, on };
  }
  if ((type === 'mute' || type === 'remove') && hasExactKeys(value, ['type', 'participantId']) && isParticipantId(participantId)) {
    return { type, participantId };
  }
  if (type === 'publish' || type === 'pull' || type === 'answer' || type === 'drop') {
    return type === 'publish' ? { type, sdp: '', mid: '0' } : type === 'pull' ? { type, participantId: '' } : type === 'answer' ? { type, sdp: '' } : { type, mids: [] };
  }
  return null;
}
