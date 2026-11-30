import { act, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { joinLiveClass, roomHeading, roomPanel, roomStatus } from '../../test/liveHelpers';

/** The band above Client View: its status and «Sair da sala». */
function band() {
  const exit = screen.getByRole('button', { name: 'Sair da sala' });
  const container = exit.parentElement;

  if (container === null) {
    throw new Error('The band has no container');
  }
  return { container, exit, status: within(container).getByRole('status') };
}

function inertElements(): Element[] {
  return Array.from(document.querySelectorAll('[inert]'));
}

describe('LiveClassPage, Client View band (owner, 2026-11-28; A11Y-H1)', () => {
  beforeEach(() => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(hover: none) and (pointer: coarse)' }));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('puts a band with its own status and «Sair da sala» above the room, the rest of the page inert', async () => {
    await joinLiveClass();
    const { container, status } = band();
    const stand = document.querySelector('[data-fake-room]');

    expect(status).toHaveTextContent('Conectando…');
    expect(container.closest('[inert]')).toBeNull();
    expect(stand?.closest('[inert]')).toBeNull();
    expect(stand).toHaveFocus();
    expect(roomPanel().closest('[inert]')).not.toBeNull();
    expect(screen.getByRole('heading', { level: 1, hidden: true }).closest('[inert]')).not.toBeNull();
    expect(screen.getByRole('banner', { hidden: true }).closest('[inert]')).not.toBeNull();
  });

  it('wraps «Sair da sala» under the status before it leaves the screen, and keeps an edge in forced colours (M1, L1)', async () => {
    await joinLiveClass();
    const { container, exit, status } = band();

    // jsdom has no layout: T9 measures the band at 175% text in 320 px (criterion 19.7).
    expect(container).toHaveClass('flex-wrap', 'border-b', 'border-transparent');
    expect(status).toHaveClass('min-w-0', 'grow', 'basis-32');
    expect(exit).toHaveClass('ml-auto', 'max-w-full');
    expect(exit).not.toHaveClass('shrink-0');
  });

  it('follows the room in the band: waiting, in class, reconnecting', async () => {
    const { meeting } = await joinLiveClass();
    const seen: string[] = [];

    for (const next of ['waiting', 'connected', 'reconnecting'] as const) {
      act(() => {
        meeting.current().emit(next);
      });
      seen.push(band().status.textContent);
    }

    expect(seen).toEqual(['Você está na sala de espera.', 'Você está na aula.', 'Reconectando…']);
  });

  it('leaves once on «Sair da sala», gives the page back and moves focus to the h2', async () => {
    const { meeting, user } = await joinLiveClass();

    await user.click(band().exit);

    expect(meeting.current().leaveCount()).toBe(1);
    expect(document.querySelector('[data-fake-room]')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Sair da sala' })).not.toBeInTheDocument();
    expect(inertElements()).toEqual([]);
    expect(roomStatus()).toHaveTextContent('Você saiu da sala da aula.');
    expect(roomHeading()).toHaveFocus();
  });

  it('gives the page back before the h2 takes focus when the room ends on its own', async () => {
    const { meeting } = await joinLiveClass();
    const heading = roomHeading();
    const inertAtFocus: number[] = [];
    const focus = heading.focus.bind(heading);

    vi.spyOn(heading, 'focus').mockImplementation((options) => {
      inertAtFocus.push(inertElements().length);
      focus(options);
    });
    act(() => {
      meeting.current().emit('expired');
    });

    expect(inertAtFocus).toEqual([0]);
    expect(heading).toHaveFocus();
    expect(within(roomPanel()).getByRole('alert')).toHaveTextContent('O acesso à sala expirou. Entre de novo.');
  });
});

describe('LiveClassPage, Component View', () => {
  it('has no band and leaves the page usable', async () => {
    await joinLiveClass();

    expect(screen.queryByRole('button', { name: 'Sair da sala' })).not.toBeInTheDocument();
    expect(inertElements()).toEqual([]);
  });
});
