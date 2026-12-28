import { HttpResponse, http, ws } from 'msw';

import channelsDefault from '../../contracts/voice/v1/channels.default.json';
import forbidden from '../../contracts/voice/v1/forbidden.json';
import invalidInput from '../../contracts/voice/v1/invalid-input.json';
import nicknameRequired from '../../contracts/voice/v1/nickname-required.json';
import notFound from '../../contracts/voice/v1/not-found.json';
import roomFull from '../../contracts/voice/v1/room-full.json';
import stateFixture from '../../contracts/voice/v1/socket.state.json';
import unavailable from '../../contracts/voice/v1/unavailable.json';
import {
  type ClientMessage,
  closeCodes,
  isChannelId,
  isParticipantId,
  maxAudible,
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

export function resetMockVoice(): void {
  tickets.clear();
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
  return channelsDefault.body.channels
    .filter((channel) => decide(account.id, `canais.${channel.id}`, 'view').allowed)
    .map((channel) => ({
      ...channel,
      people: scenario === 'full' ? channel.capacity : channel.people,
      canJoin: decide(account.id, `canais.${channel.id}`, 'participate').allowed,
      canModerate: decide(account.id, `canais.${channel.id}`, 'moderate').allowed,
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

  return [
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

      const me = 'p-0a0b0c0d';
      const moderator = decide(ticket.account.id, `canais.${channelId}`, 'moderate').allowed;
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
