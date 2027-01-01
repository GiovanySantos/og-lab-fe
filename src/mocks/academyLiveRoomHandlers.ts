import { HttpResponse, http, ws } from 'msw';

import forbidden from '../../contracts/academy-live/v1/forbidden.json';
import invalidInput from '../../contracts/academy-live/v1/invalid-input.json';
import nicknameRequired from '../../contracts/academy-live/v1/nickname-required.json';
import roomClosed from '../../contracts/academy-live/v1/room-closed.json';
import roomFull from '../../contracts/academy-live/v1/room-full.json';
import roomPaused from '../../contracts/academy-live/v1/room-paused.json';
import stateFixture from '../../contracts/academy-live/v1/socket.state.json';
import welcomeFixture from '../../contracts/academy-live/v1/socket.welcome.json';
import unavailable from '../../contracts/academy-live/v1/unavailable.json';
import {
  type LiveClientMessage,
  type LivePerson,
  type LiveServerMessage,
  type MediaKind,
  isLiveClassId,
  isLiveParticipantId,
  isMediaKind,
  liveCloseCodes,
  maxForwarded,
} from '../features/academia/aoVivo/api/liveSocketContract';
import { hasExactKeys, isRecord } from '../lib/json';
import { mockAccessCheck, refuseRequest } from './accessCheck';
import { decide } from './accessStore';
import type { MockAccount } from './mockDirectory';
import { mockNicknameOf } from './profileHandlers';
import { type SessionScenario, bearerToken, fixtureResponse, mockAccountOf } from './sessionHandlers';

/**
 * The ticket of a class's room (`POST /academy/live/{classId}/ticket`): `default` issues one for
 * any well-formed class id; `closed`, `paused` and `full` answer those 409s; `error` answers 503.
 */
export type LiveRoomScenario = 'default' | 'closed' | 'paused' | 'full' | 'error';

const liveRoomScenarios: readonly LiveRoomScenario[] = ['default', 'closed', 'paused', 'full', 'error'];

export function readLiveRoomScenario(value: string | null): LiveRoomScenario {
  return liveRoomScenarios.find((scenario) => scenario === value) ?? 'default';
}

const noStore = { 'Cache-Control': 'no-store' };

/** The tickets the mock issued, each for one class and one account, spent by the socket. */
const tickets = new Map<string, { readonly classId: string; readonly account: MockAccount }>();

export function resetMockLiveRoom(): void {
  tickets.clear();
}

function ticketId(): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) => alphabet[byte % alphabet.length]).join('');
}

/** The ticket route, behind the member checks. No `delay()`. */
export function academyLiveRoomHandlers(scenarios: { readonly liveRoom: LiveRoomScenario; readonly session?: SessionScenario }) {
  return [
    http.post('/academy/live/:classId/ticket', async ({ request, params }) => {
      const refused = await refuseRequest(request, scenarios.session === 'expired', mockAccessCheck);

      if (refused !== null) {
        return refused;
      }

      const reader = mockAccountOf(bearerToken(request));
      const { classId } = params;

      if (reader === null || !decide(reader.id, 'academia.aula-ao-vivo', 'view').allowed) {
        return fixtureResponse(forbidden);
      }
      if (!isLiveClassId(classId)) {
        return fixtureResponse(invalidInput);
      }

      const refusal = { closed: roomClosed, paused: roomPaused, full: roomFull, error: unavailable, default: null }[scenarios.liveRoom];

      if (refusal !== null) {
        return fixtureResponse(refusal);
      }
      if (mockNicknameOf(reader) === null) {
        return fixtureResponse(nicknameRequired);
      }

      const id = ticketId();

      tickets.set(id, { classId, account: reader });
      return HttpResponse.json({ ticket: { id, classId, expiresAt: new Date(Date.now() + 30_000).toISOString() } }, { status: 201, headers: noStore });
    }),
  ];
}

/** Every socket of the app's origin to `/academy/live/socket`, whatever its query. */
const liveRoomSocket = ws.link(/\/academy\/live\/socket(\?.*)?$/);

/**
 * The stand-in room on the socket, for `npm run dev` (browser.ts): it welcomes the reader into
 * the fixture's class with the fixture's people, turns their tracks and hand on and off, obeys a
 * moderator and ends the class for the host. It has no SFU, so it refuses `publish` and `pull`
 * with `sfu`: the room still shows, with avatars in place of cameras.
 */
export function academyLiveRoomSocketHandlers() {
  return [
    liveRoomSocket.addEventListener('connection', ({ client }) => {
      const url = new URL(client.url);
      const ticket = tickets.get(url.searchParams.get('ticket') ?? '');
      const classId = url.searchParams.get('class');

      if (ticket === undefined || ticket.classId !== classId) {
        client.close(liveCloseCodes.closed);
        return;
      }
      tickets.delete(url.searchParams.get('ticket') ?? '');

      const me = 'p-0a0b0c0d';
      const role = decide(ticket.account.id, 'academia', 'moderate').allowed ? 'moderator' : 'member';
      let people: LivePerson[] = [
        ...stateFixture.message.people.map((person): LivePerson => ({ ...person, role: person.role === 'host' ? 'host' : person.role === 'moderator' ? 'moderator' : 'member' })),
        { participantId: me, nickname: mockNicknameOf(ticket.account) ?? 'voce', role, micOn: false, cameraOn: false, screenOn: false, handRaisedAt: null },
      ];
      const send = (message: LiveServerMessage) => {
        client.send(JSON.stringify(message));
      };
      const sendState = () => {
        const on = (kind: 'micOn' | 'cameraOn') => people.filter((person) => person[kind]).map((person) => person.participantId).slice(0, maxForwarded);

        send({ type: 'state', people, forwarded: { mic: on('micOn'), camera: on('cameraOn'), screen: people.find((person) => person.screenOn)?.participantId ?? null } });
      };
      const change = (participantId: string, patch: Partial<LivePerson>) => {
        people = people.map((person) => (person.participantId === participantId ? { ...person, ...patch } : person));
        sendState();
      };

      send({ ...welcomeFixture.message, type: 'welcome', participantId: me, classId, role, openedAt: new Date(Date.now() - 12 * 60_000).toISOString() });
      sendState();

      client.addEventListener('message', ({ data }) => {
        if (data === 'ping') {
          client.send('pong');
          return;
        }

        const message = readClientMessage(data);

        if (message === null) {
          send({ type: 'refused', request: 'media', reason: 'invalid' });
          return;
        }
        switch (message.type) {
          case 'media':
            change(me, flag(message.kind, message.on));
            return;
          case 'hand':
            change(me, { handRaisedAt: message.up ? new Date().toISOString() : null });
            return;
          case 'speaking':
            return;
          case 'stop':
          case 'lower':
          case 'remove':
          case 'end':
            if (role === 'member') {
              send({ type: 'refused', request: message.type, reason: 'not-moderator' });
              return;
            }
            if (message.type === 'end') {
              client.close(liveCloseCodes.ended);
              return;
            }
            if (message.type === 'remove') {
              people = people.filter((person) => person.participantId !== message.participantId);
              sendState();
              return;
            }
            change(message.participantId, message.type === 'lower' ? { handRaisedAt: null } : flag(message.kind, false));
            return;
          default:
            send({ type: 'refused', request: message.type, reason: 'sfu' });
        }
      });
    }),
  ];
}

/** A person's flag of that track. */
function flag(kind: MediaKind, on: boolean): Partial<LivePerson> {
  return kind === 'mic' ? { micOn: on } : kind === 'camera' ? { cameraOn: on } : { screenOn: on };
}

/** The client messages the stand-in room reads; anything else is `null`. */
function readClientMessage(data: unknown): LiveClientMessage | null {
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

  const { type, kind, on, up, participantId } = value;

  if (type === 'media' && hasExactKeys(value, ['type', 'kind', 'on']) && isMediaKind(kind) && typeof on === 'boolean') {
    return { type, kind, on };
  }
  if (type === 'speaking' && hasExactKeys(value, ['type', 'on']) && typeof on === 'boolean') {
    return { type, on };
  }
  if (type === 'hand' && hasExactKeys(value, ['type', 'up']) && typeof up === 'boolean') {
    return { type, up };
  }
  if (type === 'stop' && hasExactKeys(value, ['type', 'participantId', 'kind']) && isLiveParticipantId(participantId) && isMediaKind(kind)) {
    return { type, participantId, kind };
  }
  if ((type === 'lower' || type === 'remove') && hasExactKeys(value, ['type', 'participantId']) && isLiveParticipantId(participantId)) {
    return { type, participantId };
  }
  if (type === 'end') {
    return { type };
  }
  if (type === 'publish' || type === 'pull' || type === 'answer' || type === 'drop' || type === 'layer') {
    return type === 'answer' ? { type, sdp: '' } : type === 'drop' ? { type, mids: [] } : type === 'layer' ? { type, mid: '', layer: 'l' } : type === 'publish' ? { type, kind: 'mic', sdp: '', mid: '' } : { type, participantId: '', kind: 'mic', layer: null };
  }
  return null;
}
