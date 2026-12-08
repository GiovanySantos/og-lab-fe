import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type Mock, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import joinDefault from '../../../contracts/live/v1/join.default.json';
import { holdJoin, joinLiveClass, joinText, liveClassPage, openLiveClass, roomPanel } from '../../test/liveHelpers';
import { renderAcademiaRoute } from '../../test/renderRoute';
import { frameFocusAttribute } from './frameFocusRing';
import { roomMeetingClientFactory } from './roomMeetingClient';

type ScrollIntoView = (options?: boolean | ScrollIntoViewOptions) => void;

// jsdom has no scrollIntoView: each test gets a recorder on every element.
let scroll: Mock<ScrollIntoView>;

beforeEach(() => {
  scroll = vi.fn<ScrollIntoView>();
  Element.prototype.scrollIntoView = scroll;
});

/** The elements scrolled into view, in order. */
function scrolled(): unknown[] {
  return scroll.mock.contexts;
}

afterEach(() => {
  Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
  vi.unstubAllGlobals();
});

function fakeRoom(): Element {
  const room = document.querySelector('[data-fake-room]');
  if (room === null) {
    throw new Error('No room on the page');
  }
  return room;
}

describe('LiveClassPage, the one scroll to the room (UX-R N1)', () => {
  it('brings the room to the top once per entry, smoothly, and leaves focus in it', async () => {
    const { meeting, user } = await joinLiveClass();
    const host = fakeRoom().parentElement;

    expect(scroll).toHaveBeenCalledExactlyOnceWith({ block: 'start', behavior: 'smooth' });
    expect(scrolled()[0]).toBe(host);
    expect(fakeRoom()).toHaveFocus();

    act(() => {
      meeting.current().emit('waiting');
      meeting.current().emit('connected');
      meeting.current().emit('reconnecting');
      meeting.current().emit('connected');
    });
    expect(within(roomPanel()).getByRole('status')).toHaveTextContent('Você está na aula.');
    expect(scroll).toHaveBeenCalledOnce();

    act(() => {
      meeting.current().emit('closed');
    });
    await user.click(await screen.findByRole('button', { name: 'Entrar de novo' }));
    await within(roomPanel()).findByText('Conectando à sala da aula…');

    expect(scroll).toHaveBeenCalledTimes(2);
  });

  it('jumps there at once under reduced motion', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(prefers-reduced-motion: reduce)' }));

    await joinLiveClass();

    expect(scroll).toHaveBeenCalledExactlyOnceWith({ block: 'start', behavior: 'instant' });
    expect(fakeRoom()).toHaveFocus();
  });

  it('never scrolls in Client View, which already covers the viewport', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(hover: none) and (pointer: coarse)' }));

    await joinLiveClass();

    expect(fakeRoom()).toHaveFocus();
    expect(scroll).not.toHaveBeenCalled();
  });

  it('keeps the view of a person who moved focus elsewhere while the join was under way', async () => {
    const held = holdJoin(joinDefault);
    const { user } = await openLiveClass();

    await user.click(screen.getByRole('button', { name: joinText }));
    const back = screen.getByRole('link', { name: 'Voltar à Academia OG' });
    back.focus();
    held.release();
    await within(roomPanel()).findByText('Conectando à sala da aula…');

    expect(back).toHaveFocus();
    expect(scroll).not.toHaveBeenCalled();
  });

  it('keeps the frame focused and its ring on after the scroll of a keyboard join (H2)', async () => {
    const user = userEvent.setup();

    renderAcademiaRoute(liveClassPage, { meetingClient: roomMeetingClientFactory('http://127.0.0.1:5174') });
    (await screen.findByRole('button', { name: joinText })).focus();
    await user.keyboard('{Enter}');
    await within(roomPanel()).findByText('Conectando à sala da aula…');

    const frame = screen.getByTitle('Sala da aula ao vivo');

    expect(scroll).toHaveBeenCalledOnce();
    expect(scrolled()[0]).toBe(frame.parentElement);
    expect(frame).toHaveFocus();
    expect(frame.parentElement).toHaveAttribute(frameFocusAttribute);
  });
});
