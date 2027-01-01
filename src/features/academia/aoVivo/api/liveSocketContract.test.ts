import { describe, expect, it } from 'vitest';

import forbidden from '../../../../../contracts/academy-live/v1/forbidden.json';
import invalidInput from '../../../../../contracts/academy-live/v1/invalid-input.json';
import nicknameRequired from '../../../../../contracts/academy-live/v1/nickname-required.json';
import notFound from '../../../../../contracts/academy-live/v1/not-found.json';
import rateLimited from '../../../../../contracts/academy-live/v1/rate-limited.json';
import roomClosed from '../../../../../contracts/academy-live/v1/room-closed.json';
import roomFull from '../../../../../contracts/academy-live/v1/room-full.json';
import roomPaused from '../../../../../contracts/academy-live/v1/room-paused.json';
import socketAnswer from '../../../../../contracts/academy-live/v1/socket.answer.json';
import socketDrop from '../../../../../contracts/academy-live/v1/socket.drop.json';
import socketDropped from '../../../../../contracts/academy-live/v1/socket.dropped.json';
import socketEnd from '../../../../../contracts/academy-live/v1/socket.end.json';
import socketHand from '../../../../../contracts/academy-live/v1/socket.hand.json';
import socketLayer from '../../../../../contracts/academy-live/v1/socket.layer.json';
import socketLower from '../../../../../contracts/academy-live/v1/socket.lower.json';
import socketMedia from '../../../../../contracts/academy-live/v1/socket.media.json';
import socketPublish from '../../../../../contracts/academy-live/v1/socket.publish.json';
import socketPublished from '../../../../../contracts/academy-live/v1/socket.published.json';
import socketPull from '../../../../../contracts/academy-live/v1/socket.pull.json';
import socketPulled from '../../../../../contracts/academy-live/v1/socket.pulled.json';
import socketRefused from '../../../../../contracts/academy-live/v1/socket.refused.json';
import socketRemove from '../../../../../contracts/academy-live/v1/socket.remove.json';
import socketRenegotiated from '../../../../../contracts/academy-live/v1/socket.renegotiated.json';
import socketSpeaking from '../../../../../contracts/academy-live/v1/socket.speaking.json';
import socketState from '../../../../../contracts/academy-live/v1/socket.state.json';
import socketStop from '../../../../../contracts/academy-live/v1/socket.stop.json';
import socketStopped from '../../../../../contracts/academy-live/v1/socket.stopped.json';
import socketWelcome from '../../../../../contracts/academy-live/v1/socket.welcome.json';
import ticketDefault from '../../../../../contracts/academy-live/v1/ticket.default.json';
import unavailable from '../../../../../contracts/academy-live/v1/unavailable.json';
import { HttpError, NetworkError } from '../../../../lib/httpErrors';
import {
  type LiveClientMessage,
  LiveSocketContractError,
  isLiveClassId,
  isLiveParticipantId,
  isLiveTicketRefusal,
  liveClientFrame,
  liveTicketFailure,
  liveTicketRefusals,
  parseLiveServerMessage,
  parseLiveTicketBody,
} from './liveSocketContract';

const refusal = (fixture: { readonly status: number; readonly body: { readonly error: string } }) => new HttpError(fixture.status, fixture.body.error);
const frame = (message: unknown) => JSON.stringify(message);
const [host] = socketState.message.people;

if (host === undefined) {
  throw new Error('socket.state.json lists nobody');
}

describe('the live room contract', () => {
  it('reads the ticket of the fixture, and refuses one off the contract', () => {
    expect(ticketDefault.status).toBe(201);
    expect(parseLiveTicketBody(ticketDefault.body)).toEqual(ticketDefault.body.ticket);
    expect(() => parseLiveTicketBody({ ticket: ticketDefault.body.ticket, more: 1 })).toThrow(LiveSocketContractError);
    expect(() => parseLiveTicketBody({ ticket: { ...ticketDefault.body.ticket, more: 1 } })).toThrow(LiveSocketContractError);
    expect(() => parseLiveTicketBody({ ticket: { ...ticketDefault.body.ticket, id: 'short' } })).toThrow(LiveSocketContractError);
    expect(() => parseLiveTicketBody({ ticket: { ...ticketDefault.body.ticket, classId: 'lc-floracao' } })).toThrow(LiveSocketContractError);
    expect(() => parseLiveTicketBody({ ticket: { ...ticketDefault.body.ticket, expiresAt: 'soon' } })).toThrow(LiveSocketContractError);
  });

  it('tells class and participant ids by their shapes', () => {
    expect(isLiveClassId('lc-3f9a1c2b7d4e')).toBe(true);
    expect(isLiveClassId('lc-3F9A1C2B7D4E')).toBe(false);
    expect(isLiveClassId(undefined)).toBe(false);
    expect(isLiveParticipantId('p-0a1b2c3d')).toBe(true);
    expect(isLiveParticipantId('p-0a1b2c3')).toBe(false);
  });

  it.each([socketWelcome, socketState, socketPublished, socketPulled, socketRenegotiated, socketDropped, socketStopped, socketRefused])(
    'reads the server message of $message.type as the fixture has it',
    (fixture) => {
      expect(fixture.endpoint).toBe('WebSocket /academy/live/socket');
      expect(fixture.direction).toBe('server');
      expect(parseLiveServerMessage(frame(fixture.message))).toEqual(fixture.message);
    },
  );

  it('reads a pull with no offer and a state with no screen', () => {
    const pulled = { ...socketPulled.message, sdp: null };
    const state = { ...socketState.message, forwarded: { mic: [], camera: [], screen: null } };

    expect(parseLiveServerMessage(frame(pulled))).toEqual(pulled);
    expect(parseLiveServerMessage(frame(state))).toEqual(state);
  });

  it('builds every client message as the fixtures have it', () => {
    const built: readonly [{ readonly direction: string; readonly message: unknown }, LiveClientMessage][] = [
      [socketPublish, { type: 'publish', kind: 'camera', sdp: socketPublish.message.sdp, mid: '1' }],
      [socketMedia, { type: 'media', kind: 'mic', on: true }],
      [socketSpeaking, { type: 'speaking', on: true }],
      [socketHand, { type: 'hand', up: true }],
      [socketPull, { type: 'pull', participantId: 'p-0a1b2c3d', kind: 'camera', layer: 'm' }],
      [socketLayer, { type: 'layer', mid: '3', layer: 'l' }],
      [socketAnswer, { type: 'answer', sdp: socketAnswer.message.sdp }],
      [socketDrop, { type: 'drop', mids: ['3', '4'] }],
      [socketStop, { type: 'stop', participantId: 'p-8c9d0e1f', kind: 'camera' }],
      [socketLower, { type: 'lower', participantId: 'p-4e5f6a7b' }],
      [socketRemove, { type: 'remove', participantId: 'p-4e5f6a7b' }],
      [socketEnd, { type: 'end' }],
    ];

    for (const [fixture, message] of built) {
      expect(fixture.direction).toBe('client');
      expect(JSON.parse(liveClientFrame(message))).toEqual(fixture.message);
    }
  });

  it.each([
    ['text that is not JSON', '{'],
    ['a message with no type', '{"sdp":"x"}'],
    ['a list', '[]'],
    ['an unknown type', '{"type":"hello"}'],
    ['a welcome with another key', frame({ ...socketWelcome.message, more: 1 })],
    ['a welcome with a bad class id', frame({ ...socketWelcome.message, classId: 'lc-floracao' })],
    ['a welcome with a capacity over 50', frame({ ...socketWelcome.message, capacity: 51 })],
    ['a welcome with an unknown role', frame({ ...socketWelcome.message, role: 'admin' })],
    ['a welcome with no opening time', frame({ ...socketWelcome.message, openedAt: 'now' })],
    ['a state with another key', frame({ ...socketState.message, more: 1 })],
    ['a state whose people are not a list', frame({ ...socketState.message, people: {} })],
    ['a state with 51 people', frame({ ...socketState.message, people: Array.from({ length: 51 }, () => host) })],
    ['a state with a person missing a key', frame({ ...socketState.message, people: [{ ...host, screenOn: undefined }] })],
    ['a state with a person of an unknown role', frame({ ...socketState.message, people: [{ ...host, role: 'admin' }] })],
    ['a state with a hand raised at no time', frame({ ...socketState.message, people: [{ ...host, handRaisedAt: 'soon' }] })],
    ['a state with a camera flag that is not boolean', frame({ ...socketState.message, people: [{ ...host, cameraOn: 1 }] })],
    ['a state with forwarded missing a key', frame({ ...socketState.message, forwarded: { mic: [], camera: [] } })],
    ['a state with seven voices', frame({ ...socketState.message, forwarded: { ...socketState.message.forwarded, mic: Array.from({ length: 7 }, () => host.participantId) } })],
    ['a state with a bad camera id', frame({ ...socketState.message, forwarded: { ...socketState.message.forwarded, camera: ['x'] } })],
    ['a state with a bad screen id', frame({ ...socketState.message, forwarded: { ...socketState.message.forwarded, screen: 'x' } })],
    ['an empty answer', frame({ type: 'published', kind: 'mic', sdp: '' })],
    ['an answer of an unknown kind', frame({ type: 'published', kind: 'audio', sdp: 'x' })],
    ['a pull of an unknown kind', frame({ ...socketPulled.message, kind: 'video' })],
    ['a pull with a long media id', frame({ ...socketPulled.message, mid: 'm'.repeat(33) })],
    ['a renegotiated with another key', frame({ type: 'renegotiated', sdp: 'x' })],
    ['a dropped with no media id', frame({ type: 'dropped', mids: [] })],
    ['a dropped with 14 media ids', frame({ type: 'dropped', mids: Array.from({ length: 14 }, (_, index) => String(index)) })],
    ['a dropped with another key', frame({ ...socketDropped.message, more: 1 })],
    ['a stopped of an unknown kind', frame({ type: 'stopped', kind: 'hand' })],
    ['a refusal of an unknown request', frame({ type: 'refused', request: 'mute', reason: 'invalid' })],
    ['a refusal for an unknown reason', frame({ type: 'refused', request: 'pull', reason: 'not-audible' })],
  ])('refuses %s', (_case, text) => {
    expect(() => parseLiveServerMessage(text)).toThrow(LiveSocketContractError);
  });

  it('pins the refusals it tells apart to the fixtures', () => {
    const pinned = [
      [notFound, 'notFound'],
      [forbidden, 'forbidden'],
      [nicknameRequired, 'nicknameRequired'],
      [roomClosed, 'roomClosed'],
      [roomPaused, 'roomPaused'],
      [roomFull, 'roomFull'],
    ] as const;

    for (const [fixture, name] of pinned) {
      expect(liveTicketRefusals[name]).toEqual({ status: fixture.status, error: fixture.body.error });
      expect(isLiveTicketRefusal(refusal(fixture), name)).toBe(true);
      expect(liveTicketFailure(refusal(fixture))).toBe(name);
    }
    expect(isLiveTicketRefusal(refusal(roomFull), 'roomClosed')).toBe(false);
  });

  it('tells the other failures of the ticket apart', () => {
    expect(liveTicketFailure(refusal(invalidInput))).toBe('invalidInput');
    expect(liveTicketFailure(refusal(rateLimited))).toBe('rateLimited');
    expect(liveTicketFailure(refusal(unavailable))).toBe('unavailable');
    expect(liveTicketFailure(new NetworkError('offline'))).toBe('unavailable');
    expect(liveTicketFailure(new HttpError(409, 'Something else.'))).toBe('unavailable');
  });
});
