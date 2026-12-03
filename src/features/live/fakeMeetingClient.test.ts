import { afterEach, describe, expect, it, vi } from 'vitest';

import joinDefault from '../../../contracts/live/v1/join.default.json';
import { createFakeMeetingClient } from './fakeMeetingClient';
import type { MeetingStatus } from './meetingClient';

const request = { view: 'component', join: joinDefault.body.join } as const;

afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
});

function setUp(script?: Parameters<typeof createFakeMeetingClient>[1]) {
  const host = document.createElement('div');
  document.body.append(host);
  const client = createFakeMeetingClient(host, script);
  const statuses: MeetingStatus[] = [];
  client.onStatus((status) => statuses.push(status));
  return { host, client, statuses };
}

describe('createFakeMeetingClient', () => {
  it('mounts a focused stand-in on the first join only, and shows the request to the test', () => {
    const onJoin = vi.fn();
    const { host, client } = setUp({ onJoin });

    client.join(request, { focus: true });
    client.join(request, { focus: true });

    expect(host.querySelectorAll('[data-fake-room]')).toHaveLength(1);
    expect(host.querySelector('[data-fake-room]')).toHaveFocus();
    expect(onJoin).toHaveBeenCalledExactlyOnceWith(request);
    expect(client.joinCount()).toBe(1);
  });

  it('takes focus without scrolling, as the room client does', () => {
    const focus = vi.spyOn(HTMLElement.prototype, 'focus');
    const { host, client } = setUp();

    client.join(request, { focus: true });

    expect(focus).toHaveBeenCalledExactlyOnceWith({ preventScroll: true });
    expect(focus.mock.contexts[0]).toBe(host.querySelector('[data-fake-room]'));
    focus.mockRestore();
  });

  it('leaves focus alone when asked not to take it', () => {
    const { host, client } = setUp();

    client.join(request, { focus: false });

    expect(host.querySelector('[data-fake-room]')).not.toHaveFocus();
  });

  it('plays its script after the join, then reports nothing after the final status', () => {
    vi.useFakeTimers();
    const { host, client, statuses } = setUp({ script: 'closed' });

    client.join(request, { focus: true });
    vi.runAllTimers();
    client.emit('connected');

    expect(statuses).toEqual(['connecting', 'connected', 'closed']);
    expect(host.querySelector('[data-fake-room]')).toBeNull();
  });

  it('counts one leave, removes the stand-in and stops its script', () => {
    vi.useFakeTimers();
    const { host, client, statuses } = setUp({ script: 'waiting' });

    client.join(request, { focus: true });
    client.leave();
    client.dispose();
    vi.runAllTimers();

    expect(client.leaveCount()).toBe(1);
    expect(statuses).toEqual([]);
    expect(host.querySelector('[data-fake-room]')).toBeNull();
  });
});
