import { describe, expect, it } from 'vitest';

import socketState from '../../../../../contracts/academy-live/v1/socket.state.json';
import socketWelcome from '../../../../../contracts/academy-live/v1/socket.welcome.json';
import { HttpError } from '../../../../lib/httpErrors';
import { settle } from '../../../../test/fakeVoiceDevices';
import { type FakeLiveDevices, fakeLiveDevices } from '../../../../test/fakeLiveDevices';
import type { LivePerson, LiveTicket } from '../api/liveSocketContract';
import { liveRoomPaths } from '../api/liveRoomPaths';
import { LiveConnection, maxReconnects, pingMs, videoKey } from './liveConnection';
import { cameraEncodings } from './liveDevices';

const classId = 'lc-3f9a1c2b7d4e';
const me = socketWelcome.message.participantId;
const ticketOf = (id: string): LiveTicket => ({ id: id.padEnd(32, 'x'), classId, expiresAt: '2027-01-08T22:05:30.000Z' });

/** The fixture's people, the reader (mari, `p-8c9d0e1f`) with everything off. */
function people(change: (person: LivePerson) => Partial<LivePerson> = () => ({})): LivePerson[] {
  return socketState.message.people.map((person): LivePerson => {
    const role = person.role === 'host' ? 'host' : person.role === 'moderator' ? 'moderator' : 'member';
    const base: LivePerson = { ...person, role, ...(person.participantId === me ? { micOn: false, cameraOn: false, screenOn: false } : {}) };

    return { ...base, ...change(base) };
  });
}

function state(forwarded: { mic?: string[]; camera?: string[]; screen?: string | null } = {}, list: LivePerson[] = people()) {
  return { type: 'state', people: list, forwarded: { mic: [], camera: [], screen: null, ...forwarded } };
}

interface Setup {
  readonly devices: FakeLiveDevices;
  readonly connection: LiveConnection;
  readonly tickets: string[];
}

function setup(ticket: (id: string) => Promise<LiveTicket> = () => Promise.resolve(ticketOf('t'))): Setup {
  const devices = fakeLiveDevices();
  const tickets: string[] = [];
  const connection = new LiveConnection({
    classId,
    origin: 'https://oglab.example',
    ticket: (id) => {
      tickets.push(id);
      return ticket(id);
    },
    socketUrl: liveRoomPaths.socket,
    devices,
  });

  return { devices, connection, tickets };
}

/** Enters the room: the ticket, the socket, `welcome` and the first `state`. */
async function enter(options: { readonly role?: string; readonly forwarded?: Parameters<typeof state>[0] } = {}): Promise<Setup> {
  const entered = setup();

  await entered.connection.open();
  entered.devices.lastSocket().open();
  entered.devices.lastSocket().receive({ ...socketWelcome.message, role: options.role ?? 'member' });
  entered.devices.lastSocket().receive(state(options.forwarded));
  await settle();
  return entered;
}

const sent = (devices: FakeLiveDevices) => devices.lastSocket().messages();
const lastSent = (devices: FakeLiveDevices) => sent(devices).at(-1);

describe('LiveConnection', () => {
  it('spends a ticket, opens the socket on the page origin and pings every 20 seconds', async () => {
    const { devices, connection, tickets } = setup();

    expect(connection.getSnapshot().status).toBe('connecting');
    await connection.open();
    expect(tickets).toEqual([classId]);
    expect(devices.lastSocket().url).toBe(`wss://oglab.example/academy/live/socket?class=${classId}&ticket=${'t'.padEnd(32, 'x')}`);

    devices.lastSocket().open();
    expect(devices.intervals[0]?.ms).toBe(pingMs);
    devices.intervals[0]?.run();
    expect(devices.lastSocket().sent).toEqual(['ping']);
    devices.lastSocket().receive('pong');
    devices.lastSocket().onmessage?.({ data: 7 });
    devices.lastSocket().receive('{');
    expect(connection.getSnapshot().status).toBe('connecting');
  });

  it('opens with the welcome and lists the people and what is forwarded', async () => {
    const { connection, devices } = await enter({ role: 'moderator' });
    const snapshot = connection.getSnapshot();
    let calls = 0;
    const unsubscribe = connection.subscribe(() => {
      calls += 1;
    });

    expect(snapshot).toMatchObject({
      status: 'open',
      me,
      role: 'moderator',
      title: socketWelcome.message.title,
      capacity: socketWelcome.message.capacity,
      openedAt: socketWelcome.message.openedAt,
      endsAt: socketWelcome.message.endsAt,
      local: { mic: false, camera: false, screen: false },
    });
    expect(snapshot.people).toHaveLength(4);
    expect(devices.peers).toHaveLength(1);
    // A second welcome (no reconnection) keeps the peer.
    devices.lastSocket().receive({ ...socketWelcome.message, role: 'member' });
    expect(devices.peers).toHaveLength(1);
    expect(calls).toBeGreaterThan(0);
    unsubscribe();
  });

  it('refuses a ticket with its reason and closes', async () => {
    const { connection, devices } = setup(() => Promise.reject(new HttpError(409, 'This live class room is full.')));

    await connection.open();
    expect(connection.getSnapshot()).toMatchObject({ status: 'closed', closeReason: 'failed', ticketFailure: 'roomFull' });
    expect(devices.sockets).toHaveLength(0);
  });

  it('pulls the forwarded voices, cameras and screen of the others, one negotiation at a time', async () => {
    const { connection, devices } = await enter({ forwarded: { mic: ['p-0a1b2c3d', me], camera: ['p-0a1b2c3d', 'p-4e5f6a7b'], screen: 'p-0a1b2c3d' } });
    const socket = devices.lastSocket();
    const peer = devices.lastPeer();

    // joao's camera is forwarded but off: not pulled. The reader's own voice never is.
    expect(socket.messages()).toEqual([{ type: 'pull', participantId: 'p-0a1b2c3d', kind: 'mic', layer: null }]);

    socket.receive({ type: 'pulled', participantId: 'p-0a1b2c3d', kind: 'mic', mid: '3', sdp: 'sfu-offer' });
    await settle();
    expect(peer.remote).toEqual([{ type: 'offer', sdp: 'sfu-offer' }]);
    expect(lastSent(devices)).toEqual({ type: 'answer', sdp: 'local-answer' });

    const voice = peer.track('3');

    expect(devices.playing.has(voice)).toBe(true);
    devices.watching.get(voice)?.(true);
    expect(connection.getSnapshot().speaking.has('p-0a1b2c3d')).toBe(true);
    expect(connection.getSnapshot().lastSpeaker).toBe('p-0a1b2c3d');
    devices.watching.get(voice)?.(false);
    expect(connection.getSnapshot().speaking.size).toBe(0);

    socket.receive({ type: 'renegotiated' });
    expect(lastSent(devices)).toEqual({ type: 'pull', participantId: 'p-0a1b2c3d', kind: 'camera', layer: 'l' });
    socket.receive({ type: 'pulled', participantId: 'p-0a1b2c3d', kind: 'camera', mid: '4', sdp: null });
    await settle();
    const camera = peer.track('4');

    expect(connection.getSnapshot().videos.get(videoKey('p-0a1b2c3d', 'camera'))).toBe(camera);
    expect(lastSent(devices)).toEqual({ type: 'pull', participantId: 'p-0a1b2c3d', kind: 'screen', layer: null });
    socket.receive({ type: 'pulled', participantId: 'p-0a1b2c3d', kind: 'screen', mid: '5', sdp: null });
    await settle();
    peer.track('5');
    // A track of no pull is ignored.
    peer.track('9');
    peer.track(null);
    expect([...connection.getSnapshot().videos.keys()]).toEqual([videoKey('p-0a1b2c3d', 'camera'), videoKey('p-0a1b2c3d', 'screen')]);
  });

  it('asks the stage camera at its layer, changes it later and drops what is no longer forwarded', async () => {
    const { connection, devices } = await enter({ forwarded: { camera: ['p-0a1b2c3d'], mic: ['p-0a1b2c3d'] } });
    const socket = devices.lastSocket();
    const peer = devices.lastPeer();

    connection.setLayers(new Map([['p-0a1b2c3d', 'h']]));
    socket.receive({ type: 'pulled', participantId: 'p-0a1b2c3d', kind: 'mic', mid: '3', sdp: null });
    await settle();
    const voice = peer.track('3');

    expect(lastSent(devices)).toEqual({ type: 'pull', participantId: 'p-0a1b2c3d', kind: 'camera', layer: 'h' });
    socket.receive({ type: 'pulled', participantId: 'p-0a1b2c3d', kind: 'camera', mid: '4', sdp: 'sfu-offer' });
    await settle();
    peer.track('4');
    socket.receive({ type: 'renegotiated' });

    // The same layers ask nothing.
    const before = sent(devices).length;

    connection.setLayers(new Map([['p-0a1b2c3d', 'h']]));
    expect(sent(devices)).toHaveLength(before);
    connection.setLayers(new Map());
    expect(lastSent(devices)).toEqual({ type: 'layer', mid: '4', layer: 'l' });
    // Asked again while the change runs: lined up once.
    connection.setLayers(new Map([['p-0a1b2c3d', 'm']]));
    socket.receive({ type: 'refused', request: 'layer', reason: 'sfu' });
    expect(lastSent(devices)).toEqual({ type: 'layer', mid: '4', layer: 'm' });
    socket.receive({ type: 'renegotiated' });

    // The camera turns off and the voice leaves `forwarded`: both are dropped.
    socket.receive(state({ mic: [], camera: ['p-0a1b2c3d'] }, people((person) => (person.participantId === 'p-0a1b2c3d' ? { cameraOn: false } : {}))));
    expect(devices.playing.has(voice)).toBe(false);
    expect(lastSent(devices)).toEqual({ type: 'drop', mids: ['3'] });
    socket.receive({ type: 'dropped', mids: ['3'] });
    expect(lastSent(devices)).toEqual({ type: 'drop', mids: ['4'] });
    expect(connection.getSnapshot().videos.size).toBe(0);
    socket.receive({ type: 'dropped', mids: ['4'] });
  });

  it('skips a step that no longer applies when its turn comes', async () => {
    const { devices } = await enter({ forwarded: { mic: ['p-0a1b2c3d', 'p-4e5f6a7b'] } });
    const socket = devices.lastSocket();

    // joao's voice is no longer forwarded before its pull goes; the host's is dropped and comes back.
    socket.receive(state({ mic: ['p-0a1b2c3d'] }));
    socket.receive({ type: 'refused', request: 'pull', reason: 'limit' });
    expect(sent(devices).filter((message) => JSON.stringify(message).includes('p-4e5f6a7b'))).toEqual([]);
    socket.receive({ type: 'pulled', participantId: 'p-0a1b2c3d', kind: 'mic', mid: '3', sdp: null });
    await settle();
    socket.receive(state({ mic: [] }));
    expect(lastSent(devices)).toEqual({ type: 'drop', mids: ['3'] });
    socket.receive(state({ mic: ['p-0a1b2c3d'] }));
    socket.receive({ type: 'dropped', mids: ['3'] });
    expect(lastSent(devices)).toEqual({ type: 'pull', participantId: 'p-0a1b2c3d', kind: 'mic', layer: null });
  });

  it('skips a queued drop or layer change of a track that came back or left', async () => {
    const { connection, devices } = await enter({ forwarded: { mic: ['p-0a1b2c3d'], camera: ['p-0a1b2c3d'] } });
    const socket = devices.lastSocket();

    socket.receive({ type: 'pulled', participantId: 'p-0a1b2c3d', kind: 'mic', mid: '3', sdp: null });
    await settle();
    socket.receive({ type: 'pulled', participantId: 'p-0a1b2c3d', kind: 'camera', mid: '4', sdp: 'offer' });
    await settle();
    // While the answer runs: the camera's layer changes, then the camera stops, then the voice goes and comes back.
    connection.setLayers(new Map([['p-0a1b2c3d', 'h']]));
    socket.receive(state({ mic: [], camera: [] }));
    socket.receive(state({ mic: ['p-0a1b2c3d'], camera: [] }));
    const before = sent(devices).length;

    socket.receive({ type: 'renegotiated' });
    // The layer change finds the camera still pulled; it is dropped after.
    expect(sent(devices).slice(before)).toEqual([{ type: 'layer', mid: '4', layer: 'h' }]);
    socket.receive({ type: 'renegotiated' });
    expect(lastSent(devices)).toEqual({ type: 'drop', mids: ['4'] });
    socket.receive({ type: 'dropped', mids: ['4'] });
    expect(lastSent(devices)).toEqual({ type: 'drop', mids: ['4'] });
  });

  it('asks for the microphone only when turned on, publishes it once and turns it on and off', async () => {
    const { connection, devices } = await enter();
    const peer = devices.lastPeer();

    await connection.setMic(false);
    expect(devices.held).toHaveLength(0);
    await connection.setMic(true);
    await settle();
    const mic = devices.lastHeld('mic');

    expect(mic.track.enabled).toBe(true);
    expect(connection.getSnapshot().local.mic).toBe(true);
    expect(peer.senders[0]?.init).toEqual({ direction: 'sendonly' });
    expect(lastSent(devices)).toEqual({ type: 'publish', kind: 'mic', sdp: 'local-offer', mid: '0' });

    devices.lastSocket().receive({ type: 'published', kind: 'mic', sdp: 'sfu-answer' });
    await settle();
    expect(peer.remote).toEqual([{ type: 'answer', sdp: 'sfu-answer' }]);
    expect(lastSent(devices)).toEqual({ type: 'media', kind: 'mic', on: true });

    // Speaking, as heard here, goes to the room.
    devices.watching.get(mic.track)?.(true);
    expect(lastSent(devices)).toEqual({ type: 'speaking', on: true });
    expect(connection.getSnapshot().speaking.has(me)).toBe(true);

    await connection.setMic(false);
    expect(mic.track.enabled).toBe(false);
    expect(mic.stopped).toBe(false);
    expect(lastSent(devices)).toEqual({ type: 'media', kind: 'mic', on: false });
    expect(connection.getSnapshot().speaking.size).toBe(0);
    await connection.setMic(true);
    expect(lastSent(devices)).toEqual({ type: 'media', kind: 'mic', on: true });
    expect(devices.held).toHaveLength(1);
    expect(peer.senders).toHaveLength(1);
  });

  it('says so when the browser refuses the microphone or the camera, and does nothing before the room opens', async () => {
    const early = setup();

    await early.connection.setMic(true);
    await early.connection.setCamera(true);
    await early.connection.setScreen(true);
    expect(early.devices.held).toHaveLength(0);

    const { connection, devices } = await enter();

    devices.refuse.add('mic');
    devices.refuse.add('camera');
    devices.refuse.add('screen');
    await connection.setMic(true);
    await connection.setCamera(true);
    await connection.setScreen(true);
    expect(connection.getSnapshot()).toMatchObject({ denied: { mic: true, camera: true }, local: { mic: false, camera: false, screen: false } });

    devices.refuse.clear();
    await connection.setCamera(true);
    expect(connection.getSnapshot().denied.camera).toBe(false);
  });

  it('publishes the camera in three layers, and releases it when turned off', async () => {
    const { connection, devices } = await enter();
    const peer = devices.lastPeer();
    const socket = devices.lastSocket();

    await connection.setCamera(true);
    await settle();
    const first = devices.lastHeld('camera');

    expect(peer.senders[0]?.init).toEqual({ direction: 'sendonly', sendEncodings: [...cameraEncodings] });
    expect(cameraEncodings.map((encoding) => encoding.rid)).toEqual(['h', 'm', 'l']);
    expect(connection.getSnapshot().videos.get(videoKey(me, 'camera'))).toBe(first.track);
    expect(lastSent(devices)).toEqual({ type: 'publish', kind: 'camera', sdp: 'local-offer', mid: '0' });
    socket.receive({ type: 'published', kind: 'camera', sdp: 'sfu-answer' });
    await settle();
    expect(lastSent(devices)).toEqual({ type: 'media', kind: 'camera', on: true });

    await connection.setCamera(false);
    expect(first.stopped).toBe(true);
    expect(peer.senders[0]?.replaced).toEqual([null]);
    expect(connection.getSnapshot().videos.has(videoKey(me, 'camera'))).toBe(false);
    expect(lastSent(devices)).toEqual({ type: 'media', kind: 'camera', on: false });

    await connection.setCamera(true);
    const second = devices.lastHeld('camera');

    expect(peer.senders).toHaveLength(1);
    expect(peer.senders[0]?.replaced).toEqual([null, second.track]);
    expect(lastSent(devices)).toEqual({ type: 'media', kind: 'camera', on: true });
  });

  it('asks for a device once even when turned on twice at once', async () => {
    const { connection, devices } = await enter();

    await Promise.all([connection.setCamera(true), connection.setCamera(true)]);
    expect(devices.held).toHaveLength(1);
  });

  it('turns a camera off before its publication is answered, with no media message', async () => {
    const { connection, devices } = await enter();
    const socket = devices.lastSocket();

    await connection.setCamera(true);
    await connection.setCamera(false);
    expect(sent(devices).filter((message) => JSON.stringify(message).includes('"media"'))).toEqual([]);
    socket.receive({ type: 'published', kind: 'camera', sdp: 'sfu-answer' });
    await settle();
    expect(sent(devices).filter((message) => JSON.stringify(message).includes('"media"'))).toEqual([]);
  });

  it('shares a screen, publishing it anew each time, and stops on the browser’s own button', async () => {
    const { connection, devices } = await enter();
    const peer = devices.lastPeer();
    const socket = devices.lastSocket();

    await connection.setScreen(true);
    await settle();
    const first = devices.lastHeld('screen');

    expect(connection.getSnapshot().local.screen).toBe(true);
    expect(connection.getSnapshot().videos.get(videoKey(me, 'screen'))).toBe(first.track);
    socket.receive({ type: 'published', kind: 'screen', sdp: 'sfu-answer' });
    await settle();
    expect(lastSent(devices)).toEqual({ type: 'media', kind: 'screen', on: true });

    await connection.setScreen(false);
    expect(first.stopped).toBe(true);
    expect(peer.senders[0]?.stopped).toBe(true);
    expect(lastSent(devices)).toEqual({ type: 'media', kind: 'screen', on: false });

    await connection.setScreen(true);
    await settle();
    const second = devices.lastHeld('screen');

    expect(peer.senders).toHaveLength(2);
    expect(lastSent(devices)).toEqual({ type: 'publish', kind: 'screen', sdp: 'local-offer', mid: '1' });
    socket.receive({ type: 'published', kind: 'screen', sdp: 'sfu-answer' });
    await settle();
    // An old share's end changes nothing; the browser ending this one stops it.
    first.track.dispatchEvent(new Event('ended'));
    expect(connection.getSnapshot().local.screen).toBe(true);
    second.track.dispatchEvent(new Event('ended'));
    expect(connection.getSnapshot().local.screen).toBe(false);
    expect(lastSent(devices)).toEqual({ type: 'media', kind: 'screen', on: false });
  });

  it('turns off what the room stopped, without telling it back, until acknowledged', async () => {
    const { connection, devices } = await enter();
    const socket = devices.lastSocket();

    await connection.setMic(true);
    socket.receive({ type: 'published', kind: 'mic', sdp: 'a' });
    await settle();
    await connection.setScreen(true);
    socket.receive({ type: 'published', kind: 'screen', sdp: 'a' });
    await settle();
    const before = sent(devices).length;

    socket.receive({ type: 'stopped', kind: 'screen' });
    expect(connection.getSnapshot()).toMatchObject({ stopped: 'screen', local: { mic: true, screen: false } });
    socket.receive({ type: 'stopped', kind: 'mic' });
    expect(connection.getSnapshot()).toMatchObject({ stopped: 'mic', local: { mic: false } });
    expect(sent(devices)).toHaveLength(before);
    connection.acknowledge();
    expect(connection.getSnapshot().stopped).toBeNull();
  });

  it('turns a track off again when the room refuses its publication', async () => {
    const { connection, devices } = await enter({ forwarded: { mic: ['p-0a1b2c3d'] } });
    const socket = devices.lastSocket();
    const peer = devices.lastPeer();

    // The pull runs first; the publish waits its turn.
    await connection.setCamera(true);
    socket.receive({ type: 'pulled', participantId: 'p-0a1b2c3d', kind: 'mic', mid: '3', sdp: null });
    await settle();
    expect(lastSent(devices)).toMatchObject({ type: 'publish', kind: 'camera' });
    socket.receive({ type: 'refused', request: 'publish', reason: 'sfu' });
    expect(connection.getSnapshot().local.camera).toBe(false);
    expect(peer.senders[0]?.stopped).toBe(true);

    // A refusal of anything else moves nothing.
    socket.receive({ type: 'refused', request: 'hand', reason: 'invalid' });
    socket.receive({ type: 'refused', request: 'publish', reason: 'sfu' });
    expect(connection.getSnapshot().status).toBe('open');
  });

  it('sends the hand and a moderator’s and host’s messages', async () => {
    const { connection, devices } = await enter({ role: 'host' });

    connection.raiseHand(true);
    connection.stop('p-4e5f6a7b', 'camera');
    connection.lower('p-4e5f6a7b');
    connection.remove('p-4e5f6a7b');
    connection.end();
    expect(sent(devices)).toEqual([
      { type: 'hand', up: true },
      { type: 'stop', participantId: 'p-4e5f6a7b', kind: 'camera' },
      { type: 'lower', participantId: 'p-4e5f6a7b' },
      { type: 'remove', participantId: 'p-4e5f6a7b' },
      { type: 'end' },
    ]);
  });

  it.each([
    [4000, 'elsewhere'],
    [4001, 'removed'],
    [4002, 'closed'],
    [4003, 'failed'],
    [4005, 'ended'],
  ])('closes for good on %i', async (code, reason) => {
    const { connection, devices } = await enter();

    await connection.setCamera(true);
    const camera = devices.lastHeld('camera');

    devices.lastSocket().drop(code);
    expect(connection.getSnapshot()).toMatchObject({ status: 'closed', closeReason: reason, local: { camera: false } });
    expect(camera.stopped).toBe(true);
    expect(devices.lastPeer().closed).toBe(true);
    expect(devices.intervals[0]?.stopped).toBe(true);
    expect(devices.sockets).toHaveLength(1);
  });

  it('enters again with a new ticket after 1011 or a lost connection, three times at most', async () => {
    const { connection, devices, tickets } = await enter({ forwarded: { mic: ['p-0a1b2c3d'] } });

    devices.lastSocket().receive({ type: 'pulled', participantId: 'p-0a1b2c3d', kind: 'mic', mid: '3', sdp: null });
    await settle();
    const voice = devices.lastPeer().track('3');

    devices.lastSocket().drop(1011);
    expect(connection.getSnapshot()).toMatchObject({ status: 'reconnecting', people: [] });
    expect(devices.playing.has(voice)).toBe(false);
    await settle();
    expect(tickets).toHaveLength(2);
    expect(devices.sockets).toHaveLength(2);

    for (let attempt = 1; attempt < maxReconnects; attempt += 1) {
      devices.lastSocket().drop(1006);
      await settle();
    }
    expect(devices.sockets).toHaveLength(maxReconnects + 1);
    devices.lastSocket().drop(1006);
    expect(connection.getSnapshot()).toMatchObject({ status: 'closed', closeReason: 'failed' });
  });

  it('counts the attempts again once a reconnection is welcomed', async () => {
    const { connection, devices } = await enter();

    for (let attempt = 0; attempt < maxReconnects; attempt += 1) {
      devices.lastSocket().drop(1011);
      await settle();
    }
    devices.lastSocket().receive({ ...socketWelcome.message });
    devices.lastSocket().drop(1011);
    await settle();
    expect(connection.getSnapshot().status).toBe('reconnecting');
  });

  it('leaves: the socket closes with 1000 and a late close, answer or device changes nothing', async () => {
    const { connection, devices } = await enter();
    const socket = devices.lastSocket();

    connection.leave();
    expect(socket.closedWith).toBe(1000);
    expect(connection.getSnapshot()).toMatchObject({ status: 'closed', closeReason: 'left' });
    socket.drop(4001);
    connection.leave();
    expect(connection.getSnapshot().closeReason).toBe('left');
  });

  it('stops a device the browser hands over after the room closed', async () => {
    const { connection, devices } = await enter();
    let hand: (() => void) | undefined;
    const pending = new Promise<void>((resolve) => {
      hand = resolve;
    });
    const camera = devices.camera;

    Object.assign(devices, {
      camera: async () => {
        await pending;
        return camera();
      },
    });

    const turning = connection.setCamera(true);

    connection.leave();
    hand?.();
    await turning;
    expect(devices.lastHeld('camera').stopped).toBe(true);
  });

  it('enters anew after leaving, and ignores the ticket of the entry it left', async () => {
    let answer: ((ticket: LiveTicket) => void) | undefined;
    const { connection, devices, tickets } = setup(
      (id) =>
        new Promise((resolve) => {
          answer = resolve;
        }).then(() => ticketOf(id.slice(3))),
    );

    const first = connection.open();
    const firstAnswer = answer;

    connection.leave();
    const second = connection.open();

    expect(connection.getSnapshot().status).toBe('connecting');
    firstAnswer?.(ticketOf('x'));
    await first;
    expect(devices.sockets).toHaveLength(0);
    answer?.(ticketOf('x'));
    await second;
    expect(devices.sockets).toHaveLength(1);
    expect(tickets).toHaveLength(2);
  });

  it('ignores a refused ticket of an entry it left', async () => {
    let refuse: ((error: Error) => void) | undefined;
    const { connection } = setup(
      () =>
        new Promise((_resolve, reject) => {
          refuse = reject;
        }),
    );
    const opening = connection.open();

    connection.leave();
    refuse?.(new HttpError(503, 'down'));
    await opening;
    expect(connection.getSnapshot()).toMatchObject({ closeReason: 'left', ticketFailure: null });
  });

  it('ignores a pull answered before the peer exists', async () => {
    const { connection, devices } = setup();

    await connection.open();
    devices.lastSocket().receive({ type: 'pulled', participantId: 'p-0a1b2c3d', kind: 'mic', mid: '3', sdp: 'x' });
    devices.lastSocket().receive({ type: 'published', kind: 'mic', sdp: 'x' });
    devices.lastSocket().receive(state({ mic: ['p-0a1b2c3d'] }));
    await settle();
    expect(devices.lastSocket().messages()).toEqual([]);
  });
});
