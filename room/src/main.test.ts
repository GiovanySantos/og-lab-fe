import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { HandshakeOptions, RoomHandshake } from './handshake';
import { startRoom } from './main';
import { noteRoomEnded, takeRoomEnded } from './roomEnd';
import { testJoin } from './test/testJoin';
import type { ZoomRoom, ZoomRoomOptions } from './zoomRoom';

const mocks = vi.hoisted(() => {
  const room: ZoomRoom = { join: vi.fn(() => Promise.resolve()), leave: vi.fn(() => Promise.resolve()) };
  const handshake: RoomHandshake = { postStatus: vi.fn(), dispose: vi.fn() };

  return {
    room,
    handshake,
    createZoomRoom: vi.fn<(options: ZoomRoomOptions) => ZoomRoom>(() => room),
    startHandshake: vi.fn<(options: HandshakeOptions) => RoomHandshake>(() => handshake),
  };
});

vi.mock('./zoomRoom', () => ({ createZoomRoom: mocks.createZoomRoom }));
vi.mock('./handshake', () => ({ startHandshake: mocks.startHandshake }));

const appOrigin = 'https://app.oglab.example';
const parentDescriptor = Object.getOwnPropertyDescriptor(window, 'parent');

function frameIn(parent: unknown): void {
  Object.defineProperty(window, 'parent', { value: parent, configurable: true, writable: true });
}

function lastCall<T>(calls: readonly (readonly [T])[]): T {
  const call = calls.at(-1);

  if (call === undefined) {
    throw new Error('not called');
  }
  return call[0];
}

beforeEach(() => {
  vi.clearAllMocks();
  document.body.innerHTML = '<div id="zoom-root"></div><div id="zoom-chat"></div>';
});

afterEach(() => {
  if (parentDescriptor !== undefined) {
    Object.defineProperty(window, 'parent', parentDescriptor);
  }
  sessionStorage.clear();
});

describe('startRoom', () => {
  it('does nothing outside a frame, as when the module loads here', () => {
    expect(startRoom(window, appOrigin)).toBeNull();
    expect(mocks.startHandshake).not.toHaveBeenCalled();
  });

  it('does nothing without a checked app origin', () => {
    frameIn({ postMessage: vi.fn() });

    expect(startRoom(window, null)).toBeNull();
    expect(mocks.startHandshake).not.toHaveBeenCalled();
  });

  it('does nothing without its containers', () => {
    frameIn({ postMessage: vi.fn() });
    document.body.innerHTML = '';

    expect(startRoom(window, appOrigin)).toBeNull();
    expect(mocks.createZoomRoom).not.toHaveBeenCalled();
  });

  it('wires the handshake to the parent window and the room, with left.html as leaveUrl', () => {
    const parent = { postMessage: vi.fn() };

    frameIn(parent);

    expect(startRoom(window, appOrigin)).toBe(mocks.handshake);

    const roomOptions = lastCall(mocks.createZoomRoom.mock.calls);
    const handshakeOptions = lastCall(mocks.startHandshake.mock.calls);

    expect(roomOptions.root).toBe(document.getElementById('zoom-root'));
    expect(roomOptions.chatAnchor).toBe(document.getElementById('zoom-chat'));
    expect(roomOptions.leaveUrl).toBe(`${window.location.origin}/left.html`);
    expect(handshakeOptions.appOrigin).toBe(appOrigin);
    expect(handshakeOptions.parent).toBe(parent);
    expect(handshakeOptions.self).toBe(window);

    handshakeOptions.onJoin({ view: 'client', join: testJoin });
    expect(mocks.room.join).toHaveBeenCalledExactlyOnceWith({ view: 'client', join: testJoin });

    roomOptions.report('waiting');
    expect(mocks.handshake.postStatus).toHaveBeenCalledExactlyOnceWith('waiting');

    handshakeOptions.onLeave();
    expect(mocks.room.leave).toHaveBeenCalledOnce();
  });

  it('notes a final status for left.html, and a new room document forgets an old note (H1)', () => {
    noteRoomEnded(window);
    frameIn({ postMessage: vi.fn() });
    startRoom(window, appOrigin);

    expect(takeRoomEnded(window)).toBe(false);

    const { report } = lastCall(mocks.createZoomRoom.mock.calls);

    report('connected');
    expect(takeRoomEnded(window)).toBe(false);

    report('expired');
    expect(mocks.handshake.postStatus).toHaveBeenLastCalledWith('expired');
    expect(takeRoomEnded(window)).toBe(true);
  });

  it('clears the SDK keys when the document goes away', () => {
    frameIn({ postMessage: vi.fn() });
    startRoom(window, appOrigin);
    sessionStorage.setItem('WEB_CLIENT_TK', 'x');

    window.dispatchEvent(new Event('pagehide'));

    expect(sessionStorage.getItem('WEB_CLIENT_TK')).toBeNull();
  });
});
