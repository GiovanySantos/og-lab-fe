import { describe, expect, it, vi } from 'vitest';

import {
  type HandshakeOptions,
  type MessageTarget,
  type RoomMessageEvent,
  type RoomRequest,
  parseJoinRequest,
  parseStartRequest,
  startHandshake,
} from './handshake';
import { testJoin, testStart } from './test/testJoin';

const appOrigin = 'https://app.oglab.example';

/** The room's window and the app's, with a log of what happened in which order. */
function setUp(overrides: Partial<HandshakeOptions> = {}) {
  const order: string[] = [];
  const listeners = new Set<(event: RoomMessageEvent) => void>();
  const self: MessageTarget = {
    addEventListener: (_type, listener) => {
      order.push('listen');
      listeners.add(listener);
    },
    removeEventListener: (_type, listener) => {
      listeners.delete(listener);
    },
  };
  const parent = {
    postMessage: vi.fn<(message: unknown, targetOrigin: string) => void>(() => {
      order.push('post');
    }),
  };
  const onJoin = vi.fn<(request: RoomRequest) => void>();
  const onLeave = vi.fn(() => undefined);
  const handshake = startHandshake({ appOrigin, self, parent, onJoin, onLeave, ...overrides });

  const send = (data: unknown, from: { readonly origin?: string; readonly source?: unknown } = {}) => {
    const event: RoomMessageEvent = {
      origin: from.origin ?? appOrigin,
      source: 'source' in from ? from.source : parent,
      data,
    };

    for (const listener of listeners) {
      listener(event);
    }
  };

  return { handshake, parent, onJoin, onLeave, send, order, listeners };
}

const joinMessage = { type: 'join', view: 'component', join: testJoin };
const startMessage = { type: 'start', view: 'component', start: testStart };

describe('startHandshake', () => {
  it('listens before it posts ready, to the exact app origin', () => {
    const { parent, order } = setUp();

    expect(order).toEqual(['listen', 'post']);
    expect(parent.postMessage).toHaveBeenCalledExactlyOnceWith({ type: 'ready' }, appOrigin);
  });

  it('hands on the first well-formed join from the app', () => {
    const { send, onJoin } = setUp();

    send(joinMessage);

    expect(onJoin).toHaveBeenCalledExactlyOnceWith({ view: 'component', join: testJoin });
  });

  it('rejects a join with an extra key instead of dropping it (contract, Readings chosen 6)', () => {
    const { send, onJoin } = setUp();

    send({ ...joinMessage, join: { ...testJoin, extra: 'kept out' } });

    expect(onJoin).not.toHaveBeenCalled();
  });

  it.each([
    ['another origin', { origin: 'https://evil.example' }],
    ['the app origin with another port', { origin: 'https://app.oglab.example:8443' }],
    ['another window', { source: { postMessage: vi.fn() } }],
    ['no window', { source: null }],
  ])('ignores a join from %s', (_case, from) => {
    const { send, onJoin } = setUp();

    send(joinMessage, from);

    expect(onJoin).not.toHaveBeenCalled();
  });

  it('accepts only the first join', () => {
    const { send, onJoin } = setUp();

    send(joinMessage);
    send({ ...joinMessage, view: 'client' });

    expect(onJoin).toHaveBeenCalledOnce();
    expect(onJoin).toHaveBeenCalledWith({ view: 'component', join: testJoin });
  });

  it("hands on a teacher's start, from the app alone", () => {
    const { send, onJoin } = setUp();

    send(startMessage, { origin: 'https://evil.example' });
    expect(onJoin).not.toHaveBeenCalled();

    send(startMessage);
    expect(onJoin).toHaveBeenCalledExactlyOnceWith({ view: 'component', start: testStart });
  });

  it.each([
    ['a start after a join', joinMessage, startMessage],
    ['a join after a start', startMessage, joinMessage],
  ])('takes one entry per document: never %s', (_case, first, second) => {
    const { send, onJoin } = setUp();

    send(first);
    send(second);

    expect(onJoin).toHaveBeenCalledOnce();
  });

  it('ignores malformed messages and still takes a later well-formed join', () => {
    const { send, onJoin } = setUp();

    send('join');
    send(null);
    send([joinMessage]);
    send({ type: 'unknown' });
    send({ ...joinMessage, join: { ...testJoin, signature: 1 } });
    expect(onJoin).not.toHaveBeenCalled();

    send({ ...joinMessage, view: 'client' });
    expect(onJoin).toHaveBeenCalledExactlyOnceWith({ view: 'client', join: testJoin });
  });

  it('hands on the first leave once, and takes no join after it', () => {
    const { send, onJoin, onLeave } = setUp();

    send({ type: 'leave' }, { origin: 'https://evil.example' });
    expect(onLeave).not.toHaveBeenCalled();

    send({ type: 'leave' });
    send({ type: 'leave' });
    send(joinMessage);

    expect(onLeave).toHaveBeenCalledOnce();
    expect(onJoin).not.toHaveBeenCalled();
  });

  it('posts data-free statuses to the exact app origin, never "*"', () => {
    const { handshake, parent } = setUp();

    handshake.postStatus('connecting');
    handshake.postStatus('connected');

    expect(parent.postMessage).toHaveBeenNthCalledWith(2, { type: 'status', value: 'connecting' }, appOrigin);
    expect(parent.postMessage).toHaveBeenNthCalledWith(3, { type: 'status', value: 'connected' }, appOrigin);
    for (const [, targetOrigin] of parent.postMessage.mock.calls) {
      expect(targetOrigin).toBe(appOrigin);
    }
  });

  it('stops listening once disposed', () => {
    const { handshake, send, onJoin, listeners } = setUp();

    handshake.dispose();
    send(joinMessage);

    expect(listeners.size).toBe(0);
    expect(onJoin).not.toHaveBeenCalled();
  });
});

describe('parseStartRequest', () => {
  it('reads exactly the five keys', () => {
    expect(parseStartRequest({ ...startMessage, view: 'client' })).toEqual({ view: 'client', start: testStart });
  });

  it.each([
    ['a join', joinMessage],
    ['a start under the type of a join', { ...startMessage, type: 'join' }],
    ['an unknown view', { ...startMessage, view: 'mobile' }],
    ['no start object', { type: 'start', view: 'client' }],
    ['an extra key in the message', { ...startMessage, join: testJoin }],
    ['an extra key in the start', { ...startMessage, start: { ...testStart, registrantToken: 'x' } }],
    ['a blank host key', { ...startMessage, start: { ...testStart, zak: ' ' } }],
    ['no host key', { ...startMessage, start: { ...testStart, zak: undefined } }],
    ['a numeric meeting number', { ...startMessage, start: { ...testStart, meetingNumber: 987654321012 } }],
    ['a meeting number of 8 digits', { ...startMessage, start: { ...testStart, meetingNumber: '98765432' } }],
  ])('rejects %s', (_case, data) => {
    expect(parseStartRequest(data)).toBeNull();
  });

  it("a member's join never carries a host key", () => {
    expect(parseJoinRequest({ ...joinMessage, join: { ...testJoin, zak: testStart.zak } })).toBeNull();
  });
});

describe('parseJoinRequest', () => {
  it('keeps a 12-digit meeting number as a string', () => {
    expect(parseJoinRequest(joinMessage)?.join.meetingNumber).toBe('987654321012');
  });

  it.each([
    ['another type', { ...joinMessage, type: 'ready' }],
    ['an unknown view', { ...joinMessage, view: 'mobile' }],
    ['no join object', { type: 'join', view: 'client' }],
    ['a join array', { ...joinMessage, join: [testJoin] }],
    ['a numeric meeting number', { ...joinMessage, join: { ...testJoin, meetingNumber: 987654321012 } }],
    ['a meeting number with a letter', { ...joinMessage, join: { ...testJoin, meetingNumber: '98765432101a' } }],
    ['a meeting number of 8 digits', { ...joinMessage, join: { ...testJoin, meetingNumber: '98765432' } }],
    ['an empty passcode', { ...joinMessage, join: { ...testJoin, passcode: '' } }],
    ['a whitespace-only passcode', { ...joinMessage, join: { ...testJoin, passcode: ' \t ' } }],
    ['a whitespace-only user name', { ...joinMessage, join: { ...testJoin, userName: '   ' } }],
    ['an extra key in the join', { ...joinMessage, join: { ...testJoin, joinUrl: 'https://zoom.example' } }],
    [
      'a missing key in the join',
      { ...joinMessage, join: Object.fromEntries(Object.entries(testJoin).filter(([key]) => key !== 'registrantToken')) },
    ],
    ['an extra key in the message', { ...joinMessage, extra: true }],
    ['no signature', { ...joinMessage, join: { ...testJoin, signature: undefined } }],
    ['a numeric user name', { ...joinMessage, join: { ...testJoin, userName: 7 } }],
    ['no user e-mail', { ...joinMessage, join: { ...testJoin, userEmail: null } }],
    ['no registrant token', { ...joinMessage, join: { ...testJoin, registrantToken: undefined } }],
  ])('rejects %s', (_case, data) => {
    expect(parseJoinRequest(data)).toBeNull();
  });
});
