import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import startDefault from '../../../contracts/academy/v1/live-class-schedule.start.json';
import joinDefault from '../../../contracts/live/v1/join.default.json';
import { frameFocusAttribute, trackInputModality } from './frameFocusRing';
import type { MeetingClient, MeetingJoinRequest, MeetingStatus } from './meetingClient';
import { createRoomMeetingClient, roomMeetingClientFactory } from './roomMeetingClient';

const roomOrigin = 'http://127.0.0.1:5174';
const request: MeetingJoinRequest = { view: 'component', join: joinDefault.body.join };

let host: HTMLDivElement;

beforeEach(() => {
  host = document.createElement('div');
  document.body.append(host);
});

afterEach(() => {
  host.remove();
  vi.useRealTimers();
});

function frameOf(): HTMLIFrameElement {
  const frame = host.querySelector('iframe');
  if (frame === null) {
    throw new Error('No frame in the host');
  }
  return frame;
}

function roomWindow(): Window {
  const win = frameOf().contentWindow;
  if (win === null) {
    throw new Error('The frame has no window');
  }
  return win;
}

/** A message as the browser delivers it to the app's window. */
function deliver(data: unknown, origin = roomOrigin, source: Window | null = roomWindow()): void {
  window.dispatchEvent(new MessageEvent('message', { data, origin, source }));
}

function startClient(): { client: MeetingClient; statuses: MeetingStatus[]; posts: ReturnType<typeof vi.fn> } {
  const client = createRoomMeetingClient({ roomOrigin, host });
  const statuses: MeetingStatus[] = [];

  client.onStatus((status) => statuses.push(status));
  client.join(request, { focus: true });

  const posts = vi.fn();
  vi.spyOn(roomWindow(), 'postMessage').mockImplementation(posts);
  return { client, statuses, posts };
}

describe('createRoomMeetingClient', () => {
  it('mounts one frame with its title, sandbox, allow and referrer policy, and gives it focus', () => {
    startClient();
    const frame = frameOf();

    expect(host.querySelectorAll('iframe')).toHaveLength(1);
    expect(frame).toHaveAttribute('title', 'Sala da aula ao vivo');
    expect(frame.getAttribute('sandbox')).toBe('allow-scripts allow-same-origin');
    expect(frame.getAttribute('sandbox')).not.toMatch(/allow-top-navigation/);
    for (const feature of ['camera', 'microphone', 'display-capture', 'autoplay', 'fullscreen']) {
      expect(frame.getAttribute('allow')).toContain(feature);
    }
    expect(frame.referrerPolicy).toBe('no-referrer');
    expect(frame).toHaveFocus();
  });

  it('takes focus without scrolling: the page brings the room into view itself (UX-R N1)', () => {
    const focus = vi.spyOn(HTMLElement.prototype, 'focus');

    startClient();

    expect(focus).toHaveBeenCalledExactlyOnceWith({ preventScroll: true });
    expect(focus.mock.contexts[0]).toBe(frameOf());
    focus.mockRestore();
  });

  it('leaves focus where the person put it when asked not to take it (A11Y-L1)', () => {
    const elsewhere = document.createElement('button');
    document.body.append(elsewhere);
    elsewhere.focus();

    createRoomMeetingClient({ roomOrigin, host }).join(request, { focus: false });

    expect(frameOf()).not.toHaveFocus();
    expect(elsewhere).toHaveFocus();
    elsewhere.remove();
  });

  it('rings its host while focus from the keyboard is in the frame, and stops when the frame goes (H2)', () => {
    trackInputModality(document);
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    const { client } = startClient();

    expect(frameOf()).toHaveFocus();
    expect(host).toHaveAttribute(frameFocusAttribute);

    client.leave();
    expect(host).not.toHaveAttribute(frameFocusAttribute);
  });

  it("posts a teacher's start under its own type, once, and hears that another class is running", () => {
    const client = createRoomMeetingClient({ roomOrigin, host });
    const statuses: MeetingStatus[] = [];

    client.onStatus((status) => statuses.push(status));
    client.join({ view: 'client', start: startDefault.body.start }, { focus: true });

    const posts = vi.spyOn(roomWindow(), 'postMessage').mockImplementation(() => undefined);

    deliver({ type: 'ready' });

    expect(posts).toHaveBeenCalledExactlyOnceWith(
      { type: 'start', view: 'client', start: startDefault.body.start },
      roomOrigin,
    );

    deliver({ type: 'status', value: 'other-meeting-running' });

    expect(statuses).toEqual(['other-meeting-running']);
    expect(host.querySelector('iframe')).toBeNull();
  });

  it("puts nothing in the frame's address: no query, no fragment, no payload", () => {
    startClient();
    const src = frameOf().src;

    expect(src).toBe(`${roomOrigin}/`);
    for (const value of Object.values(joinDefault.body.join)) {
      expect(src).not.toContain(value);
    }
  });

  it("listens for messages before it sets the frame's src", () => {
    const listen = vi.spyOn(window, 'addEventListener');
    const setSrc = vi.spyOn(HTMLIFrameElement.prototype, 'src', 'set');

    createRoomMeetingClient({ roomOrigin, host }).join(request, { focus: true });

    const listenOrder = listen.mock.calls.findIndex(([type]) => type === 'message');
    expect(listenOrder).toBeGreaterThanOrEqual(0);
    expect(setSrc).toHaveBeenCalledOnce();
    expect(listen.mock.invocationCallOrder[listenOrder]).toBeLessThan(setSrc.mock.invocationCallOrder[0] ?? 0);
  });

  it('posts the join once, on ready, to the exact room origin', () => {
    const { posts } = startClient();

    deliver({ type: 'ready' });

    expect(posts).toHaveBeenCalledExactlyOnceWith({ type: 'join', view: 'component', join: request.join }, roomOrigin);
  });

  it('ignores a message from another origin, another window or of an unknown type', () => {
    const { posts, statuses } = startClient();

    deliver({ type: 'ready' }, 'http://127.0.0.1:5173');
    deliver({ type: 'ready' }, 'https://evil.example');
    deliver({ type: 'ready' }, roomOrigin, window);
    deliver({ type: 'ready' }, roomOrigin, null);
    deliver({ type: 'hello' });
    deliver('ready');
    deliver(null);

    expect(posts).not.toHaveBeenCalled();
    expect(statuses).toEqual([]);
  });

  it('ignores statuses until the join is posted, and malformed ones after it', () => {
    const { statuses } = startClient();

    deliver({ type: 'status', value: 'connected' });
    deliver({ type: 'ready' });
    deliver({ type: 'status', value: 'joined' });
    deliver({ type: 'status' });
    deliver({ type: 'status', value: 'waiting' }, 'https://evil.example');

    expect(statuses).toEqual([]);
  });

  it('reports the room statuses after the join, then one final status, and removes the frame', () => {
    const { statuses } = startClient();

    deliver({ type: 'ready' });
    deliver({ type: 'status', value: 'connecting' });
    deliver({ type: 'status', value: 'waiting' });
    deliver({ type: 'status', value: 'connected' });
    deliver({ type: 'status', value: 'reconnecting' });
    const win = roomWindow();
    deliver({ type: 'status', value: 'join-failed' }, roomOrigin, win);

    expect(statuses).toEqual(['connecting', 'waiting', 'connected', 'reconnecting', 'join-failed']);
    expect(host.querySelector('iframe')).toBeNull();
  });

  it('ignores every status after closed, the second closed of left.html included', () => {
    const { statuses } = startClient();
    const win = roomWindow();

    deliver({ type: 'ready' });
    deliver({ type: 'status', value: 'closed' }, roomOrigin, win);
    deliver({ type: 'status', value: 'closed' }, roomOrigin, win);
    deliver({ type: 'status', value: 'connected' }, roomOrigin, win);

    expect(statuses).toEqual(['closed']);
  });

  it('counts a ready after the join as closed and sends nothing again', () => {
    const { posts, statuses } = startClient();
    const win = roomWindow();

    deliver({ type: 'ready' });
    deliver({ type: 'ready' }, roomOrigin, win);

    expect(posts).toHaveBeenCalledOnce();
    expect(statuses).toEqual(['closed']);
    expect(host.querySelector('iframe')).toBeNull();
  });

  it('drops the payload unsent and fails as load-failed with no ready within 15 s', () => {
    vi.useFakeTimers();
    const { posts, statuses } = startClient();
    const win = roomWindow();

    vi.advanceTimersByTime(14_999);
    expect(statuses).toEqual([]);

    vi.advanceTimersByTime(1);
    deliver({ type: 'ready' }, roomOrigin, win);

    expect(statuses).toEqual(['load-failed']);
    expect(posts).not.toHaveBeenCalled();
    expect(host.querySelector('iframe')).toBeNull();
  });

  it('fails as load-failed with no waiting or connected within 60 s of the join (M4)', () => {
    vi.useFakeTimers();
    const { statuses } = startClient();

    vi.advanceTimersByTime(10_000);
    deliver({ type: 'ready' });
    deliver({ type: 'status', value: 'connecting' });
    vi.advanceTimersByTime(59_999);
    expect(statuses).toEqual(['connecting']);

    vi.advanceTimersByTime(1);
    expect(statuses).toEqual(['connecting', 'load-failed']);
  });

  it('keeps the room once it reports waiting before the 60 s deadline', () => {
    vi.useFakeTimers();
    const { statuses } = startClient();

    deliver({ type: 'ready' });
    vi.advanceTimersByTime(59_000);
    deliver({ type: 'status', value: 'waiting' });
    vi.advanceTimersByTime(600_000);

    expect(statuses).toEqual(['waiting']);
    expect(host.querySelector('iframe')).not.toBeNull();
  });

  it('sends leave once after the join and removes the frame, reporting nothing more', () => {
    const { client, posts, statuses } = startClient();
    const win = roomWindow();

    deliver({ type: 'ready' });
    client.leave();
    client.leave();
    client.dispose();
    deliver({ type: 'status', value: 'closed' }, roomOrigin, win);

    expect(posts.mock.calls).toEqual([
      [{ type: 'join', view: 'component', join: request.join }, roomOrigin],
      [{ type: 'leave' }, roomOrigin],
    ]);
    expect(statuses).toEqual([]);
    expect(host.querySelector('iframe')).toBeNull();
  });

  it('removes the frame without a leave when the room never got the join', () => {
    const { client, posts } = startClient();

    client.leave();

    expect(posts).not.toHaveBeenCalled();
    expect(host.querySelector('iframe')).toBeNull();
  });

  it('never posts to any target but the room origin', () => {
    const { client, posts } = startClient();

    deliver({ type: 'ready' });
    client.leave();

    expect(posts.mock.calls.map(([, target]: unknown[]) => target)).toEqual([roomOrigin, roomOrigin]);
  });

  it('mounts one frame however often join is called', () => {
    const client = createRoomMeetingClient({ roomOrigin, host });

    client.join(request, { focus: true });
    client.join(request, { focus: true });

    expect(host.querySelectorAll('iframe')).toHaveLength(1);
  });
});

describe('roomMeetingClientFactory', () => {
  it('builds no client without a room origin', () => {
    expect(roomMeetingClientFactory(null)).toBeNull();
    expect(roomMeetingClientFactory(roomOrigin)).toBeTypeOf('function');
  });
});
