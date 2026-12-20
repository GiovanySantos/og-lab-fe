import { HttpResponse, http } from 'msw';

import forbidden from '../../contracts/creator-rooms/v1/forbidden.json';
import invalidInput from '../../contracts/creator-rooms/v1/invalid-input.json';
import nicknameRequired from '../../contracts/creator-rooms/v1/nickname-required.json';
import noContent from '../../contracts/creator-rooms/v1/no-content.json';
import notFound from '../../contracts/creator-rooms/v1/not-found.json';
import rateLimited from '../../contracts/creator-rooms/v1/rate-limited.json';
import unavailable from '../../contracts/creator-rooms/v1/unavailable.json';
import { partnerPaths } from '../features/parceiros/api/partnerPaths';
import type { RoomMessage } from '../features/parceiros/room/roomContract';
import { isRecord } from '../lib/json';
import { mockAccessCheck, refuseRequest } from './accessCheck';
import { decide } from './accessStore';
import type { MockAccount } from './mockDirectory';
import { type MockRoomSpace, type PartnerWriteScenario, type PartnersScenario, mockRoomSpace } from './partnersHandlers';
import { mockNicknameOf } from './profileHandlers';
import {
  type StoredRoomMessage,
  closeRoomReports,
  findMockRoomMessage,
  mockDeleteRoomMessage,
  mockEditRoomMessage,
  mockPostRoomMessage,
  mockReportRoomMessage,
  mockRoomChanges,
  mockRoomPage,
  mockRoomReports,
} from './roomStore';
import { type SessionScenario, bearerToken, fixtureResponse, mockAccountOf, noContentResponse } from './sessionHandlers';

interface Reader {
  readonly account: MockAccount;
  readonly nickname: string | null;
}

type Params = Readonly<Record<string, string | readonly string[] | undefined>>;
type Route = (request: Request, reader: Reader, room: MockRoomSpace, params: Params) => Response | Promise<Response>;

/** The room routes, under a space's id (`roomPaths` encodes the ids, so the patterns are written out). */
const rooms = `${partnerPaths.list}/:id/messages`;
const noStore = { 'Cache-Control': 'no-store' };
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const maxBody = 16 * 1024;
const maxText = 4000;

function param(params: Params, name: string): string {
  const value = params[name];
  return typeof value === 'string' ? value : '';
}

/** `text` (contract, «Requests»): NFC, 1 to 4000 characters after trimming, line breaks allowed. */
async function readText(request: Request): Promise<string | null> {
  const raw = await request.text();

  if (new TextEncoder().encode(raw).length > maxBody) {
    return null;
  }

  let data: unknown;

  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(data) || Object.keys(data).length !== 1 || typeof data['text'] !== 'string') {
    return null;
  }

  const text = data['text'].normalize('NFC').trim();
  const length = Array.from(text).length;

  return length < 1 || length > maxText || /[\p{Cf}]|(?!\n)\p{Cc}/u.test(text) ? null : text;
}

/** The one query key a read takes, or `undefined` when the query is off-contract. */
function readQuery(request: Request, key: string): string | null | undefined {
  const url = new URL(request.url);
  const keys = [...url.searchParams.keys()];

  if (keys.length > 1 || keys.some((item) => item !== key)) {
    return undefined;
  }

  const value = url.searchParams.get(key);

  return value !== null && value.length > 200 ? undefined : value;
}

/** A message as this reader sees it (contract, «The model»). */
function messageBody(message: StoredRoomMessage, room: MockRoomSpace, reader: Reader): RoomMessage {
  const mine = reader.nickname !== null && message.author === reader.nickname;
  const owner = room.ownerId === reader.account.id;

  return {
    id: message.id,
    author: { nickname: message.author },
    isCreator: message.author === room.owner,
    text: message.text,
    createdAt: message.createdAt,
    editedAt: message.editedAt,
    canEdit: mine,
    canDelete: mine || owner,
    canReport: !mine,
  };
}

/**
 * The routes of `contracts/creator-rooms/v1/` over the room store. They share Parceiros'
 * scenarios: `error` answers 503 everywhere, and a write scenario refuses the writes.
 */
export function roomHandlers(scenarios: {
  readonly partners: PartnersScenario;
  readonly writes?: PartnerWriteScenario;
  readonly session?: SessionScenario;
}) {
  const writes = scenarios.writes ?? 'default';

  const guard =
    (route: Route) =>
    async ({ request, params }: { readonly request: Request; readonly params: Params }) => {
      if (scenarios.partners === 'error') {
        return fixtureResponse(unavailable);
      }

      const refused = await refuseRequest(request, scenarios.session === 'expired', mockAccessCheck);

      if (refused !== null) {
        return refused;
      }

      const account = mockAccountOf(bearerToken(request));

      if (account === null) {
        return fixtureResponse(unavailable);
      }

      const id = param(params, 'id');
      const messageId = params['messageId'];

      if (!uuidPattern.test(id) || (messageId !== undefined && !uuidPattern.test(param(params, 'messageId')))) {
        return fixtureResponse(invalidInput);
      }
      if (request.method !== 'GET') {
        if (request.headers.get('Sec-Fetch-Site') === 'cross-site' || writes === 'forbidden') {
          return fixtureResponse(forbidden);
        }
        if (writes === 'rate-limited') {
          return fixtureResponse(rateLimited);
        }
        if (writes === 'error') {
          return fixtureResponse(unavailable);
        }
      }
      if (!decide(account.id, 'parceiros.criadores', 'view').allowed) {
        return fixtureResponse(forbidden);
      }

      const room = mockRoomSpace(id);

      return room?.open === true ? route(request, { account, nickname: mockNicknameOf(account) }, room, params) : fixtureResponse(notFound);
    };

  /** The message the path names, in this room. */
  const messageOf = (room: MockRoomSpace, params: Params) => findMockRoomMessage(room.id, param(params, 'messageId'));
  const messageAnswer = (message: StoredRoomMessage, room: MockRoomSpace, reader: Reader, status = 200) =>
    HttpResponse.json({ message: messageBody(message, room, reader) }, { status, headers: noStore });

  return [
    http.get(
      `${rooms}/changes`,
      guard((request, reader, room) => {
        const since = readQuery(request, 'since');
        const changes = since === undefined ? null : mockRoomChanges(room.id, since);

        if (changes === null) {
          return fixtureResponse(invalidInput);
        }
        return HttpResponse.json(
          { ...changes, messages: changes.messages.map((message) => messageBody(message, room, reader)) },
          { headers: noStore },
        );
      }),
    ),
    http.get(
      rooms,
      guard((request, reader, room) => {
        const before = readQuery(request, 'before');
        const found = before === undefined ? null : mockRoomPage(room.id, before);

        if (found === null) {
          return fixtureResponse(invalidInput);
        }
        return HttpResponse.json(
          { messages: found.messages.map((message) => messageBody(message, room, reader)), nextBefore: found.nextBefore },
          { headers: noStore },
        );
      }),
    ),
    http.post(
      rooms,
      guard(async (request, reader, room) => {
        const text = await readText(request);

        if (text === null) {
          return fixtureResponse(invalidInput);
        }
        if (reader.nickname === null) {
          return fixtureResponse(nicknameRequired);
        }
        return messageAnswer(mockPostRoomMessage(room.id, reader.nickname, text), room, reader, 201);
      }),
    ),
    http.put(
      `${rooms}/:messageId`,
      guard(async (request, reader, room, params) => {
        const text = await readText(request);
        const message = messageOf(room, params);

        if (text === null) {
          return fixtureResponse(invalidInput);
        }
        if (message === undefined) {
          return fixtureResponse(notFound);
        }
        if (message.author !== reader.nickname) {
          return fixtureResponse(forbidden);
        }
        mockEditRoomMessage(message, text);
        return messageAnswer(message, room, reader);
      }),
    ),
    http.delete(
      `${rooms}/:messageId`,
      guard((_request, reader, room, params) => {
        const message = messageOf(room, params);

        if (message === undefined) {
          return fixtureResponse(notFound);
        }
        if (message.author !== reader.nickname && room.ownerId !== reader.account.id) {
          return fixtureResponse(forbidden);
        }
        mockDeleteRoomMessage(message);
        return noContentResponse(noContent);
      }),
    ),
    http.post(
      `${rooms}/:messageId/reports`,
      guard(async (request, reader, room, params) => {
        const message = messageOf(room, params);

        if ((await request.text()) !== '') {
          return fixtureResponse(invalidInput);
        }
        if (message === undefined) {
          return fixtureResponse(notFound);
        }
        if (message.author === reader.nickname) {
          return fixtureResponse(forbidden);
        }
        mockReportRoomMessage(message, reader.nickname ?? reader.account.id);
        return noContentResponse(noContent);
      }),
    ),
  ];
}

/** A room message with open reports, as the admins' queue shows it (`contracts/diaries/v1/`, readings chosen 18). */
export interface MockRoomReportEntry {
  readonly messageId: string;
  readonly room: { readonly id: string; readonly name: string };
  readonly author: string;
  readonly text: string;
  readonly sentAt: string;
  readonly reports: readonly { readonly reporter: string; readonly at: string }[];
}

/** The reported messages of every creator's room, paused ones included (readings chosen 18). */
export function mockRoomReportQueue(seeded = true): readonly MockRoomReportEntry[] {
  return mockRoomReports(seeded).flatMap(({ message, reports }) => {
    const room = mockRoomSpace(message.roomId);

    return room === undefined
      ? []
      : [{ messageId: message.id, room: { id: room.id, name: room.name }, author: message.author, text: message.text, sentAt: message.createdAt, reports }];
  });
}

/**
 * Resolves a reported room message from the queue: `ignore` closes its reports; `delete` deletes
 * it for good, as its author would. `false` when the message has no open report.
 */
export function mockResolveRoomReport(messageId: string, action: 'ignore' | 'delete'): boolean {
  const entry = mockRoomReports().find((item) => item.message.id === messageId);

  if (entry === undefined) {
    return false;
  }
  if (action === 'delete') {
    mockDeleteRoomMessage(entry.message);
  } else {
    closeRoomReports(messageId);
  }
  return true;
}
