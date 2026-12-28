import { describe, expect, it, vi } from 'vitest';

import socketState from '../../../../contracts/voice/v1/socket.state.json';
import socketWelcome from '../../../../contracts/voice/v1/socket.welcome.json';
import ticketDefault from '../../../../contracts/voice/v1/ticket.default.json';
import { HttpError } from '../../../lib/httpErrors';
import { type FakeDevices, fakeDevices, fakeTrack, settle } from '../../../test/fakeVoiceDevices';
import type { VoiceTicket } from '../api/voiceContract';
import { maxReconnects, pingMs, VoiceConnection } from './voiceConnection';

const me = socketWelcome.message.participantId;
const ticket: VoiceTicket = ticketDefault.body.ticket;

function connect(devices: FakeDevices = fakeDevices(), issue: () => Promise<VoiceTicket> = () => Promise.resolve(ticket)) {
  const connection = new VoiceConnection({
    channelId: ticket.channelId,
    origin: 'https://app.test',
    ticket: issue,
    socketUrl: (origin, channelId, ticketId) => `${origin}/voice/socket?channel=${channelId}&ticket=${ticketId}`,
    devices,
  });

  return { connection, devices };
}

/** A room opened, welcomed and, unless the microphone is refused, published. */
async function welcomed(options: { readonly deny?: boolean; readonly moderator?: boolean } = {}) {
  const { connection, devices } = connect();

  devices.denyMicrophone = options.deny ?? false;
  await connection.open();

  const socket = devices.lastSocket();

  socket.open();
  socket.receive({ ...socketWelcome.message, moderator: options.moderator ?? false });
  await settle();
  if (options.deny !== true) {
    socket.receive({ type: 'published', sdp: 'sfu-answer' });
    await settle();
  }
  return { connection, devices, socket, peer: devices.lastPeer() };
}

describe('VoiceConnection', () => {
  it('spends a ticket on a socket for its channel, and pings while it is open', async () => {
    const { connection, devices } = connect();

    expect(connection.getSnapshot().status).toBe('connecting');
    await connection.open();

    const socket = devices.lastSocket();

    expect(socket.url).toBe(`https://app.test/voice/socket?channel=${ticket.channelId}&ticket=${ticket.id}`);
    socket.open();
    expect(devices.intervals).toEqual([expect.objectContaining({ ms: pingMs, stopped: false })]);
    devices.intervals[0]?.run();
    expect(socket.sent).toEqual(['ping']);
  });

  it('closes as failed and throws when no ticket is issued', async () => {
    const refused = new HttpError(409, 'This voice room is full.');
    const { connection, devices } = connect(fakeDevices(), () => Promise.reject(refused));

    await expect(connection.open()).rejects.toBe(refused);
    expect(connection.getSnapshot()).toMatchObject({ status: 'closed', closeReason: 'failed' });
    expect(devices.sockets).toHaveLength(0);
  });

  it('opens no socket when the reader left while the ticket was on its way', async () => {
    let issue: (value: VoiceTicket) => void = () => undefined;
    const { connection, devices } = connect(fakeDevices(), () => new Promise((resolve) => { issue = resolve; }));
    const opening = connection.open();

    connection.leave();
    issue(ticket);
    await opening;
    expect(devices.sockets).toHaveLength(0);
    expect(connection.getSnapshot().closeReason).toBe('left');
  });

  it('enters muted: publishes the microphone switched off, then turns it on and off with «mic»', async () => {
    const { connection, devices, socket, peer } = await welcomed();
    const listener = vi.fn();

    connection.subscribe(listener);
    expect(connection.getSnapshot()).toMatchObject({ status: 'open', me, capacity: 50, micOn: false, micDenied: false });
    expect(devices.microphones[0]?.track.enabled).toBe(false);
    expect(socket.messages()).toEqual([{ type: 'publish', sdp: 'local-offer', mid: '0' }]);
    expect(peer.remote).toEqual([{ type: 'answer', sdp: 'sfu-answer' }]);

    connection.setMic(true);
    expect(devices.microphones[0]?.track.enabled).toBe(true);
    expect(connection.getSnapshot().micOn).toBe(true);
    expect(listener).toHaveBeenCalled();
    // Again: nothing more is sent.
    connection.setMic(true);

    const local = devices.microphones[0]?.track;
    const onSpeaking = local === undefined ? undefined : devices.watching.get(local);

    onSpeaking?.(true);
    expect(connection.getSnapshot().speaking.has(me)).toBe(true);
    onSpeaking?.(false);
    expect(connection.getSnapshot().speaking.has(me)).toBe(false);
    onSpeaking?.(true);

    connection.setMic(false);
    expect(connection.getSnapshot()).toMatchObject({ micOn: false });
    expect(connection.getSnapshot().speaking.has(me)).toBe(false);
    expect(devices.watching.size).toBe(0);
    expect(socket.messages().slice(1)).toEqual([
      { type: 'mic', on: true },
      { type: 'speaking', on: true },
      { type: 'speaking', on: false },
      { type: 'speaking', on: true },
      { type: 'mic', on: false },
    ]);
  });

  it('pulls each audible voice but the reader’s, one negotiation at a time, and plays it', async () => {
    const { connection, devices, socket, peer } = await welcomed();
    const voice = fakeTrack();

    socket.receive({ ...socketState.message, audible: ['p-1b2c3d4e', 'p-5f6a7b8c', me] });
    expect(connection.getSnapshot().people).toEqual(socketState.message.people);
    expect(socket.messages().slice(1)).toEqual([{ type: 'pull', participantId: 'p-1b2c3d4e' }]);

    socket.receive({ type: 'pulled', participantId: 'p-1b2c3d4e', mid: '1', sdp: 'sfu-offer' });
    await settle();
    expect(peer.remote.at(-1)).toEqual({ type: 'offer', sdp: 'sfu-offer' });
    expect(socket.messages().at(-1)).toEqual({ type: 'answer', sdp: 'local-answer' });

    peer.track('1', voice);
    peer.track('9');
    peer.track(null);
    expect(devices.playing.has(voice)).toBe(true);
    devices.watching.get(voice)?.(true);
    expect(connection.getSnapshot().speaking.has('p-1b2c3d4e')).toBe(true);

    socket.receive({ type: 'renegotiated' });
    expect(socket.messages().at(-1)).toEqual({ type: 'pull', participantId: 'p-5f6a7b8c' });

    // The same state again lines up nothing new.
    socket.receive({ ...socketState.message, audible: ['p-1b2c3d4e', 'p-5f6a7b8c', me] });
    expect(socket.messages().filter((message) => JSON.stringify(message).includes('"pull"'))).toHaveLength(2);

    // A pull with no offer needs no answer.
    socket.receive({ type: 'pulled', participantId: 'p-5f6a7b8c', mid: '2', sdp: null });
    await settle();
    expect(socket.messages().at(-1)).toEqual({ type: 'pull', participantId: 'p-5f6a7b8c' });
  });

  it('drops a voice that leaves «audible», and skips a pull or drop made stale meanwhile', async () => {
    const { connection, devices, socket, peer } = await welcomed();
    const voice = fakeTrack();

    socket.receive({ ...socketState.message, audible: ['p-1b2c3d4e'] });
    socket.receive({ type: 'pulled', participantId: 'p-1b2c3d4e', mid: '1', sdp: 'sfu-offer' });
    await settle();
    peer.track('1', voice);
    devices.watching.get(voice)?.(true);
    socket.receive({ type: 'renegotiated' });

    socket.receive({ ...socketState.message, audible: ['p-5f6a7b8c'] });
    // The pull goes first; the drop waits for it.
    expect(socket.messages().at(-1)).toEqual({ type: 'pull', participantId: 'p-5f6a7b8c' });
    socket.receive({ type: 'refused', request: 'pull', reason: 'not-audible' });
    expect(socket.messages().at(-1)).toEqual({ type: 'drop', mids: ['1'] });
    expect(devices.playing.has(voice)).toBe(false);
    expect(connection.getSnapshot().speaking.has('p-1b2c3d4e')).toBe(false);
    socket.receive({ type: 'dropped', mids: ['1'] });

    // Lined up, then made stale before its turn: neither is sent.
    socket.receive({ ...socketState.message, audible: ['p-9d0e1f2a'] });
    expect(socket.messages().at(-1)).toEqual({ type: 'pull', participantId: 'p-9d0e1f2a' });
    socket.receive({ ...socketState.message, audible: ['p-9d0e1f2a', 'p-3b4c5d6e'] });
    socket.receive({ ...socketState.message, audible: ['p-9d0e1f2a'] });
    const sent = socket.sent.length;
    socket.receive({ type: 'refused', request: 'answer', reason: 'sfu' });
    expect(socket.sent).toHaveLength(sent);
  });

  it('skips a drop when the voice came back to «audible» before its turn', async () => {
    const { socket, peer } = await welcomed();

    socket.receive({ ...socketState.message, audible: ['p-1b2c3d4e'] });
    socket.receive({ type: 'pulled', participantId: 'p-1b2c3d4e', mid: '1', sdp: 'sfu-offer' });
    await settle();
    peer.track('1');
    socket.receive({ ...socketState.message, audible: ['p-5f6a7b8c'] });
    socket.receive({ ...socketState.message, audible: ['p-5f6a7b8c', 'p-1b2c3d4e'] });
    socket.receive({ type: 'renegotiated' });
    expect(socket.messages().at(-1)).toEqual({ type: 'pull', participantId: 'p-5f6a7b8c' });
    socket.receive({ type: 'refused', request: 'pull', reason: 'busy' });
    expect(socket.messages().at(-1)).toEqual({ type: 'pull', participantId: 'p-5f6a7b8c' });
  });

  it('still hears the room when the browser refuses the microphone', async () => {
    const { connection, socket } = await welcomed({ deny: true });

    expect(connection.getSnapshot().micDenied).toBe(true);
    connection.setMic(true);
    expect(connection.getSnapshot().micOn).toBe(false);
    socket.receive({ ...socketState.message, audible: ['p-1b2c3d4e'] });
    expect(socket.messages()).toEqual([{ type: 'pull', participantId: 'p-1b2c3d4e' }]);
  });

  it('moves on when the SFU refuses the microphone, and ignores refusals of the rest', async () => {
    const { connection, devices } = connect();

    await connection.open();

    const socket = devices.lastSocket();

    socket.open();
    socket.receive(socketWelcome.message);
    socket.receive({ ...socketState.message, audible: ['p-1b2c3d4e'] });
    await settle();
    expect(socket.messages()).toEqual([{ type: 'pull', participantId: 'p-1b2c3d4e' }]);
    socket.receive({ type: 'refused', request: 'pull', reason: 'sfu' });
    await settle();
    expect(socket.messages().at(-1)).toEqual({ type: 'publish', sdp: 'local-offer', mid: '0' });
    socket.receive({ type: 'refused', request: 'publish', reason: 'sfu' });
    socket.receive({ type: 'refused', request: 'mute', reason: 'not-moderator' });
    socket.receive({ type: 'refused', request: 'mic', reason: 'invalid' });
    // A second welcome makes no second peer.
    socket.receive(socketWelcome.message);
    await settle();
    expect(devices.peers).toHaveLength(1);
  });

  it('turns the microphone off when a moderator mutes the reader, until the screen acknowledges it', async () => {
    const { connection, devices, socket } = await welcomed();

    connection.setMic(true);
    socket.receive({ type: 'muted' });
    expect(connection.getSnapshot()).toMatchObject({ micOn: false, mutedByModerator: true });
    expect(devices.microphones[0]?.track.enabled).toBe(false);
    connection.acknowledge();
    expect(connection.getSnapshot().mutedByModerator).toBe(false);
  });

  it('sends a moderator’s «mute» and «remove», and ignores frames off the contract and «pong»', async () => {
    const { connection, socket } = await welcomed({ moderator: true });

    expect(connection.getSnapshot().moderator).toBe(true);
    connection.mute('p-1b2c3d4e');
    connection.remove('p-5f6a7b8c');
    socket.receive('pong');
    socket.receive('{"type":"hello"}');
    socket.onmessage?.({ data: new ArrayBuffer(2) });
    expect(socket.messages().slice(1)).toEqual([
      { type: 'mute', participantId: 'p-1b2c3d4e' },
      { type: 'remove', participantId: 'p-5f6a7b8c' },
    ]);
  });

  it('leaves: closes the socket, the peer, the microphone and every voice', async () => {
    const { connection, devices, socket, peer } = await welcomed();
    const voice = fakeTrack();

    socket.receive({ ...socketState.message, audible: ['p-1b2c3d4e'] });
    socket.receive({ type: 'pulled', participantId: 'p-1b2c3d4e', mid: '1', sdp: 'sfu-offer' });
    await settle();
    peer.track('1', voice);
    connection.setMic(true);

    connection.leave();
    connection.leave();
    expect(socket.closedWith).toBe(1000);
    expect(peer.closed).toBe(true);
    expect(devices.microphones[0]?.stopped).toBe(true);
    expect(devices.playing.size).toBe(0);
    expect(devices.intervals[0]?.stopped).toBe(true);
    expect(connection.getSnapshot()).toMatchObject({ status: 'closed', closeReason: 'left', micOn: false });
    // The old socket's close no longer counts.
    socket.drop(1006);
    expect(connection.getSnapshot().closeReason).toBe('left');
  });

  it('stops a microphone granted after the reader left', async () => {
    let grant: () => void = () => undefined;
    const devices = fakeDevices();
    const microphone = devices.microphone;
    const { connection } = connect({
      ...devices,
      microphone: () =>
        new Promise((resolve) => {
          grant = () => {
            void microphone().then(resolve);
          };
        }),
    });

    await connection.open();

    const socket = devices.lastSocket();

    socket.receive(socketWelcome.message);
    await settle();
    connection.leave();
    grant();
    await settle();
    expect(devices.microphones[0]?.stopped).toBe(true);
    expect(socket.messages()).toEqual([]);
  });

  it.each([
    [4000, 'elsewhere'],
    [4001, 'removed'],
    [4002, 'closed'],
    [4004, 'deleted'],
  ] as const)('closes for good on code %i', async (code, reason) => {
    const { connection, devices, socket } = await welcomed();

    socket.drop(code);
    expect(connection.getSnapshot()).toMatchObject({ status: 'closed', closeReason: reason });
    expect(devices.sockets).toHaveLength(1);
  });

  it(`opens the socket again after a drop, up to ${String(maxReconnects)} times in a row`, async () => {
    const { connection, devices, socket } = await welcomed();

    socket.drop(1006);
    expect(connection.getSnapshot()).toMatchObject({ status: 'reconnecting', people: [], micOn: false });
    await settle();
    expect(devices.sockets).toHaveLength(2);

    // Open again: the count starts over.
    devices.lastSocket().open();
    devices.lastSocket().drop(1006);
    await settle();
    for (let attempt = 1; attempt < maxReconnects; attempt += 1) {
      devices.lastSocket().drop(1006);
      await settle();
    }
    expect(devices.sockets).toHaveLength(2 + maxReconnects);
    devices.lastSocket().drop(1006);
    expect(connection.getSnapshot()).toMatchObject({ status: 'closed', closeReason: 'failed' });
  });

  it('closes as failed when the ticket of a reconnection is refused', async () => {
    let refuse = false;
    const devices = fakeDevices();
    const { connection } = connect(devices, () => (refuse ? Promise.reject(new Error('offline')) : Promise.resolve(ticket)));

    await connection.open();
    refuse = true;
    devices.lastSocket().drop(1006);
    await settle();
    expect(connection.getSnapshot()).toMatchObject({ status: 'closed', closeReason: 'failed' });
  });
});
