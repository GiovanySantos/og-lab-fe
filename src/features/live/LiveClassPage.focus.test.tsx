import { focusManager } from '@tanstack/react-query';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { describe, expect, it } from 'vitest';

import liveClassesDefault from '../../../contracts/academy/v1/live-classes.default.json';
import liveClassesError from '../../../contracts/academy/v1/live-classes.error.json';
import joinDefault from '../../../contracts/live/v1/join.default.json';
import joinForbidden from '../../../contracts/live/v1/join.forbidden.json';
import joinNotFound from '../../../contracts/live/v1/join.not-found.json';
import joinNotLive from '../../../contracts/live/v1/join.not-live.json';
import joinRateLimited from '../../../contracts/live/v1/join.rate-limited.json';
import joinUnavailable from '../../../contracts/live/v1/join.unavailable.json';
import {
  answerJoin,
  fakeMeetingFactory,
  holdJoin,
  joinLiveClass,
  joinText,
  listWith,
  listWithout,
  liveClassId,
  liveClassPage,
  openLiveClass,
  roomHeading,
  roomPanel,
  roomStatus,
  scheduledClassId,
} from '../../test/liveHelpers';
import { renderAcademiaRoute } from '../../test/renderRoute';
import { server } from '../../test/server';
import { academyPaths } from '../academia/api/academyQueries';
import { liveClassPagePath, liveJoinPattern } from './livePaths';

/** Answers the class list only once `release` is called, with the default list or an error. */
function holdList() {
  let release: (answer: 'list' | 'error') => void = () => undefined;
  const gate = new Promise<'list' | 'error'>((resolve) => {
    release = resolve;
  });

  server.use(
    http.get(academyPaths.liveClasses, async () =>
      (await gate) === 'list'
        ? HttpResponse.json(liveClassesDefault.body)
        : HttpResponse.json(liveClassesError.body, { status: liveClassesError.status }),
    ),
  );
  return {
    release: (answer: 'list' | 'error') => {
      release(answer);
    },
  };
}

describe('LiveClassPage, focus when the panel button goes away (CR-M1, A11Y-M1)', () => {
  it.each([
    ['403', () => { answerJoin(joinForbidden); }, 'Você não tem acesso a esta aula. Fale com a equipe OGLAB.'],
    ['404', () => { answerJoin(joinNotFound); }, 'Esta aula não está disponível agora.'],
    ['409', () => { answerJoin(joinNotLive); }, 'A sala da aula ainda não abriu. Tente de novo em instantes.'],
    ['503', () => { answerJoin(joinUnavailable); }, 'Não foi possível entrar na aula agora. Tente de novo em instantes.'],
    [
      'a network failure',
      () => {
        server.use(http.post(liveJoinPattern, () => HttpResponse.error()));
      },
      'Não foi possível entrar na aula agora. Tente de novo em instantes.',
    ],
    [
      'a body outside the contract',
      () => {
        server.use(http.post(liveJoinPattern, () => HttpResponse.json({ join: { ...joinDefault.body.join, passcode: ' ' } })));
      },
      'Não foi possível entrar na aula agora. Tente de novo em instantes.',
    ],
  ])('moves focus to the h2 after %s', async (_case, answer, text) => {
    answer();
    const { user } = await openLiveClass();

    await user.click(screen.getByRole('button', { name: joinText }));

    expect(await within(roomPanel()).findByText(text)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: joinText })).not.toBeInTheDocument();
    expect(roomHeading()).toHaveFocus();
  });

  it('keeps focus on «Entrar na aula» after a 429, since the button stays', async () => {
    answerJoin(joinRateLimited);
    const { user } = await openLiveClass();
    const button = screen.getByRole('button', { name: joinText });

    await user.click(button);

    expect(await within(roomPanel()).findByRole('alert')).toBeInTheDocument();
    expect(button).toHaveFocus();
  });

  it('moves focus to the h2 when there is no room origin', async () => {
    const user = userEvent.setup();
    renderAcademiaRoute(liveClassPage, { meetingClient: null });

    await user.click(await screen.findByRole('button', { name: joinText }));

    expect(await within(roomPanel()).findByRole('alert')).toHaveTextContent(
      'Não foi possível abrir a sala da aula neste navegador.',
    );
    expect(roomHeading()).toHaveFocus();
  });

  it('shows state 3 with focus on the h2 after a 409 whose new list lacks the class (CR-L3)', async () => {
    answerJoin(joinNotLive);
    const { user } = await openLiveClass();
    server.use(listWithout(liveClassId));

    await user.click(screen.getByRole('button', { name: joinText }));

    await waitFor(() => {
      expect(roomStatus()).toHaveTextContent('Esta aula não está disponível agora.');
    });
    expect(within(roomPanel()).queryByRole('alert')).not.toBeInTheDocument();
    expect(within(roomPanel()).queryByRole('button')).not.toBeInTheDocument();
    expect(roomHeading()).toHaveFocus();
  });

  it('moves focus to the h2 when «Verificar de novo» finds the class gone', async () => {
    const user = userEvent.setup();
    renderAcademiaRoute(liveClassPagePath(scheduledClassId), { meetingClient: fakeMeetingFactory().factory });

    const check = await screen.findByRole('button', { name: 'Verificar de novo' });
    server.use(listWithout(scheduledClassId));
    await user.click(check);

    await waitFor(() => {
      expect(roomStatus()).toHaveTextContent('Esta aula não está disponível agora.');
    });
    expect(roomHeading()).toHaveFocus();
  });

  it('moves focus to the h2 when «Entrar de novo» goes because the class ended', async () => {
    const { meeting, queryClient } = await joinLiveClass();

    act(() => {
      meeting.current().emit('closed');
    });
    const again = await screen.findByRole('button', { name: 'Entrar de novo' });
    again.focus();
    server.use(listWithout(liveClassId));
    await act(() => queryClient.refetchQueries());

    await waitFor(() => {
      expect(roomStatus()).toHaveTextContent('A aula foi encerrada.');
    });
    expect(again).not.toBeInTheDocument();
    expect(roomHeading()).toHaveFocus();
  });
});

describe('LiveClassPage, focus when the room opens (A11Y-L1)', () => {
  it('gives the room focus from «Entrando…»', async () => {
    await joinLiveClass();

    expect(document.querySelector('[data-fake-room]')).toHaveFocus();
  });

  it('leaves focus where the person moved it while the join was under way', async () => {
    const held = holdJoin(joinDefault);
    const { user } = await openLiveClass();

    await user.click(screen.getByRole('button', { name: joinText }));
    const back = screen.getByRole('link', { name: 'Voltar à Academia OG' });
    back.focus();
    held.release();
    await within(roomPanel()).findByText('Conectando à sala da aula…');

    expect(back).toHaveFocus();
    expect(document.querySelector('[data-fake-room]')).not.toHaveFocus();
  });

  it.each(['expired', 'closed'] as const)(
    'keeps focus on «Entrar de novo» as it turns into «Entrando…» after %s (UX-R N4)',
    async (final) => {
      const { meeting, user } = await joinLiveClass();

      act(() => {
        meeting.current().emit(final);
      });
      const again = await within(roomPanel()).findByRole('button', { name: 'Entrar de novo' });
      const held = holdJoin(joinDefault);

      await user.click(again);

      expect(again).toHaveTextContent('Entrando…');
      expect(again).toHaveFocus();
      held.release();
      await within(roomPanel()).findByText('Conectando à sala da aula…');
    },
  );
});

describe('LiveClassPage, «Verificar de novo» (UX-M4, A11Y-L3)', () => {
  it('says «Verificando…» in the status region while it reads, then the class again', async () => {
    const user = userEvent.setup();
    renderAcademiaRoute(liveClassPagePath(scheduledClassId), { meetingClient: fakeMeetingFactory().factory });
    const check = await screen.findByRole('button', { name: 'Verificar de novo' });
    const region = roomStatus();
    const held = holdList();

    await user.click(check);

    expect(await within(roomPanel()).findByText('Verificando…')).toBe(region);
    held.release('list');
    await waitFor(() => {
      expect(region).toHaveTextContent('Esta aula começa em 16 nov · 18h00.');
    });
    expect(check).toHaveFocus();
  });

  it('says so when the read fails, and keeps «Verificar de novo»', async () => {
    const user = userEvent.setup();
    renderAcademiaRoute(liveClassPagePath(scheduledClassId), { meetingClient: fakeMeetingFactory().factory });
    const check = await screen.findByRole('button', { name: 'Verificar de novo' });
    const held = holdList();

    await user.click(check);
    held.release('error');

    await waitFor(() => {
      expect(roomStatus()).toHaveTextContent('Não foi possível verificar a aula agora. Tente de novo em instantes.');
    });
    expect(check).toHaveFocus();
    expect(check).toHaveTextContent('Verificar de novo');
  });

  it('stays silent on a background read, such as on window focus, even when it fails (A11Y-R N4)', async () => {
    const user = userEvent.setup();
    const { queryClient } = renderAcademiaRoute(liveClassPagePath(scheduledClassId), {
      meetingClient: fakeMeetingFactory().factory,
    });
    const check = await screen.findByRole('button', { name: 'Verificar de novo' });
    const classText = 'Esta aula começa em 16 nov · 18h00.';

    await user.click(check);
    await waitFor(() => {
      expect(roomStatus()).toHaveTextContent(classText);
    });

    const held = holdList();

    try {
      act(() => {
        focusManager.setFocused(true);
      });
      await waitFor(() => {
        expect(queryClient.isFetching()).toBe(1);
      });
      expect(roomStatus()).toHaveTextContent(classText);

      held.release('error');
      await waitFor(() => {
        expect(queryClient.isFetching()).toBe(0);
      });
      expect(roomStatus()).toHaveTextContent(classText);
    } finally {
      focusManager.setFocused(undefined);
    }
  });

  it('keeps «Verificando…» until the last read it started settles', async () => {
    const user = userEvent.setup();
    renderAcademiaRoute(liveClassPagePath(scheduledClassId), { meetingClient: fakeMeetingFactory().factory });
    const check = await screen.findByRole('button', { name: 'Verificar de novo' });
    const held = holdList();

    await user.click(check);
    await user.click(check);
    await act(() => Promise.resolve());

    expect(roomStatus()).toHaveTextContent('Verificando…');
    held.release('list');
    await waitFor(() => {
      expect(roomStatus()).toHaveTextContent('Esta aula começa em 16 nov · 18h00.');
    });
  });
});

describe('LiveClassPage, the class shown (UX-M1, CR-L5)', () => {
  it('titles the page «Aula ao vivo» while loading, with an empty subtitle line the date fills (UX-R N3)', async () => {
    const held = holdList();
    renderAcademiaRoute(liveClassPage, { meetingClient: fakeMeetingFactory().factory });

    const title = await screen.findByRole('heading', { level: 1, name: 'Aula ao vivo' });
    const subtitle = title.nextElementSibling;

    expect(subtitle).toBeEmptyDOMElement();
    expect(subtitle).toHaveClass('min-h-7');
    held.release('list');

    expect(await screen.findByText('Aula ao vivo · 12 nov · 19h00')).toBe(subtitle);
  });

  it('lets the back link and a long title wrap at 320 px rather than overrun the page (criterion 19.14, M2)', async () => {
    renderAcademiaRoute(liveClassPage, { meetingClient: fakeMeetingFactory().factory });

    const title = await screen.findByRole('heading', { level: 1, name: 'Conversa com especialistas' });
    const backSlot = screen.getByRole('link', { name: 'Voltar à Academia OG' }).parentElement;

    // jsdom has no layout: T9 measures both with text spacing at 320 px.
    expect(backSlot).toHaveClass('min-h-7');
    expect(backSlot).not.toHaveClass('h-7');
    expect(title).toHaveClass('wrap-break-word');
  });

  it('keeps the last class seen once a new read no longer lists it', async () => {
    const { meeting } = await joinLiveClass();
    server.use(listWithout(liveClassId));

    act(() => {
      meeting.current().emit('closed');
    });

    expect(await within(roomPanel()).findByText('A aula foi encerrada.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Conversa com especialistas' })).toBeInTheDocument();
    expect(screen.getByText('Aula ao vivo · 12 nov · 19h00')).toBeInTheDocument();
  });

  it('starts over on another class: the room of the first one is left and nothing carries over', async () => {
    server.use(listWith(scheduledClassId, { status: 'live' }));
    const { meeting, router } = await joinLiveClass();

    await act(() => router.navigate(liveClassPagePath(scheduledClassId)));

    expect(await screen.findByRole('heading', { level: 1, name: 'História e cultura' })).toBeInTheDocument();
    expect(meeting.current().leaveCount()).toBe(1);
    expect(document.querySelector('[data-fake-room]')).toBeNull();
    expect(screen.getByRole('button', { name: joinText })).toBeInTheDocument();
  });
});
