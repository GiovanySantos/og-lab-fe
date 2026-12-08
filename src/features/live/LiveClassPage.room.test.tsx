import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import joinDefault from '../../../contracts/live/v1/join.default.json';
import { liveClassPage } from '../../test/liveHelpers';
import { renderAcademiaRoute } from '../../test/renderRoute';
import { roomMeetingClientFactory } from './roomMeetingClient';
import { expectFocusedPageTitle } from '../../test/pageTitle';

const roomOrigin = 'http://127.0.0.1:5174';
const joinText = 'Entrar na aula';
const { signature, passcode, registrantToken, userEmail } = joinDefault.body.join;
const secrets = [signature, passcode, registrantToken, userEmail];

function roomPanel() {
  return screen.getByRole('region', { name: 'Sala da aula' });
}

function frame(): HTMLIFrameElement {
  const element = screen.getByTitle('Sala da aula ao vivo');
  if (!(element instanceof HTMLIFrameElement)) {
    throw new Error('The room is not a frame');
  }
  return element;
}

function roomWindow(): Window {
  const win = frame().contentWindow;
  if (win === null) {
    throw new Error('The frame has no window');
  }
  return win;
}

function storageText(storage: Storage): string {
  return Array.from({ length: storage.length }, (_, index) => {
    const key = storage.key(index) ?? '';
    return `${key}=${storage.getItem(key) ?? ''}`;
  }).join('\n');
}

/**
 * What a console call would print. JSON.stringify turns an Error into `{}`, hiding its message,
 * stack and cause, so an Error, at any depth, is read through String() and those fields (CR-L7).
 */
function printed(value: unknown): string {
  if (value instanceof Error) {
    return [String(value), value.stack ?? '', printed(value.cause)].join('\n');
  }
  if (typeof value === 'string') {
    return value;
  }
  // JSON.stringify gives no text for these.
  if (value === undefined || typeof value === 'function' || typeof value === 'symbol') {
    return String(value);
  }

  const seen = new WeakSet<object>();

  return JSON.stringify(value, (_key, item: unknown) => {
    if (item instanceof Error) {
      return printed(item);
    }
    if (typeof item === 'bigint') {
      return item.toString();
    }
    if (typeof item === 'object' && item !== null) {
      if (seen.has(item)) {
        return '[circular]';
      }
      seen.add(item);
    }
    return item;
  });
}

function fromRoom(data: unknown, source: Window = roomWindow()): void {
  act(() => {
    window.dispatchEvent(new MessageEvent('message', { data, origin: roomOrigin, source }));
  });
}

async function joinThroughTheRoom(user = userEvent.setup()) {
  const rendered = renderAcademiaRoute(liveClassPage, { meetingClient: roomMeetingClientFactory(roomOrigin) });

  await user.click(await screen.findByRole('button', { name: joinText }));
  await within(roomPanel()).findByText('Conectando à sala da aula…');

  const posts = vi.fn();
  vi.spyOn(roomWindow(), 'postMessage').mockImplementation(posts);
  return { ...rendered, posts };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('LiveClassPage with the room', () => {
  it('frames the room with focus and hands it the join on ready (criterion 13)', async () => {
    const { posts } = await joinThroughTheRoom();

    expect(frame()).toHaveFocus();
    expect(frame().src).toBe(`${roomOrigin}/`);

    fromRoom({ type: 'ready' });
    fromRoom({ type: 'status', value: 'waiting' });

    expect(posts).toHaveBeenCalledExactlyOnceWith({ type: 'join', view: 'component', join: joinDefault.body.join }, roomOrigin);
    expect(within(roomPanel()).getByRole('status')).toHaveTextContent(
      'Você está na sala de espera. O instrutor vai liberar sua entrada.',
    );
  });

  it("rings the frame's host after a join by keyboard, and not after one by click (H2, UX-R N2)", async () => {
    const user = userEvent.setup();

    renderAcademiaRoute(liveClassPage, { meetingClient: roomMeetingClientFactory(roomOrigin) });
    (await screen.findByRole('button', { name: joinText })).focus();
    await user.keyboard('{Enter}');
    await within(roomPanel()).findByText('Conectando à sala da aula…');

    const host = frame().parentElement;

    expect(frame()).toHaveFocus();
    expect(host).toHaveAttribute('data-frame-focus-visible');
    expect(host).toHaveClass('data-frame-focus-visible:outline-2', 'data-frame-focus-visible:outline-og-gold');

    await user.click(screen.getByRole('link', { name: 'Voltar à Academia OG' }));
    expect(host).not.toHaveAttribute('data-frame-focus-visible');
  });

  it("leaves the frame's host without a ring after a join by click", async () => {
    await joinThroughTheRoom();

    expect(frame()).toHaveFocus();
    expect(frame().parentElement).not.toHaveAttribute('data-frame-focus-visible');
  });

  it('keeps the join data out of the caches, the address, the frame, storage, cookies and the console (criterion 14)', async () => {
    const consoleCalls = (['log', 'info', 'warn', 'error', 'debug'] as const).map((method) =>
      vi.spyOn(console, method),
    );
    const { posts, queryClient, router } = await joinThroughTheRoom();

    fromRoom({ type: 'ready' });
    fromRoom({ type: 'status', value: 'connected' });
    expect(posts).toHaveBeenCalledOnce();

    const queries = JSON.stringify(queryClient.getQueryCache().getAll().map((query) => query.state));
    const mutations = JSON.stringify(queryClient.getMutationCache().getAll().map((mutation) => mutation.state));
    const { location } = router.state;
    const places = [
      queries,
      mutations,
      location.pathname + location.search + location.hash,
      JSON.stringify(location.state),
      frame().src,
      frame().outerHTML,
      storageText(localStorage),
      storageText(sessionStorage),
      document.cookie,
      consoleCalls.flatMap((spy) => spy.mock.calls.flat().map(printed)).join('\n'),
    ];

    for (const place of places) {
      for (const secret of secrets) {
        expect(place).not.toContain(secret);
      }
    }
  });

  it('shows state 9 when the room sends no ready within 15 s, and never sends the join', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { posts } = await joinThroughTheRoom(userEvent.setup({ advanceTimers: vi.advanceTimersByTime }));
    const win = roomWindow();

    act(() => {
      vi.advanceTimersByTime(15_000);
    });
    fromRoom({ type: 'ready' }, win);

    expect(within(roomPanel()).getByRole('alert')).toHaveTextContent(
      'Não foi possível abrir a sala da aula neste navegador.',
    );
    expect(posts).not.toHaveBeenCalled();
    expect(screen.queryByTitle('Sala da aula ao vivo')).toBeNull();
  });

  it('shows state 9 with no waiting or connected within 60 s of the join (M4)', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await joinThroughTheRoom(userEvent.setup({ advanceTimers: vi.advanceTimersByTime }));

    fromRoom({ type: 'ready' });
    fromRoom({ type: 'status', value: 'connecting' });
    act(() => {
      vi.advanceTimersByTime(59_000);
    });
    expect(within(roomPanel()).getByRole('status')).toHaveTextContent('Conectando à sala da aula…');

    act(() => {
      vi.advanceTimersByTime(1_000);
    });

    expect(within(roomPanel()).getByRole('alert')).toHaveTextContent(
      'Não foi possível abrir a sala da aula neste navegador.',
    );
    expect(screen.queryByTitle('Sala da aula ao vivo')).toBeNull();
  });

  it('ignores the room from another origin or window, and counts a second ready as closed', async () => {
    const { posts } = await joinThroughTheRoom();
    const win = roomWindow();

    act(() => {
      window.dispatchEvent(new MessageEvent('message', { data: { type: 'ready' }, origin: 'https://evil.example', source: win }));
      window.dispatchEvent(new MessageEvent('message', { data: { type: 'ready' }, origin: roomOrigin, source: window }));
    });
    expect(posts).not.toHaveBeenCalled();

    fromRoom({ type: 'ready' });
    fromRoom({ type: 'ready' }, win);

    expect(posts).toHaveBeenCalledOnce();
    expect(within(roomPanel()).getByRole('status')).toHaveTextContent('Você saiu da sala da aula.');
    expect(screen.queryByTitle('Sala da aula ao vivo')).toBeNull();
  });

  it('sends leave to the room once when the person leaves the page', async () => {
    const user = userEvent.setup();
    const { posts } = await joinThroughTheRoom(user);

    fromRoom({ type: 'ready' });
    await user.click(screen.getByRole('link', { name: 'Voltar à Academia OG' }));

    await expectFocusedPageTitle('Academia OG');
    expect(posts.mock.calls).toEqual([
      [{ type: 'join', view: 'component', join: joinDefault.body.join }, roomOrigin],
      [{ type: 'leave' }, roomOrigin],
    ]);
    expect(screen.queryByTitle('Sala da aula ao vivo')).toBeNull();
  });
});
