import { onlineManager } from '@tanstack/react-query';
import { act, cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import unauthorized from '../../../contracts/auth/v1/unauthorized.json';
import joinDefault from '../../../contracts/live/v1/join.default.json';
import joinForbidden from '../../../contracts/live/v1/join.forbidden.json';
import joinNotFound from '../../../contracts/live/v1/join.not-found.json';
import joinNotLive from '../../../contracts/live/v1/join.not-live.json';
import joinRateLimited from '../../../contracts/live/v1/join.rate-limited.json';
import joinUnavailable from '../../../contracts/live/v1/join.unavailable.json';
import { academyHandlers } from '../../mocks/academyHandlers';
import {
  answerJoin,
  countJoins,
  countListReads,
  fakeMeetingFactory,
  holdJoin,
  joinLiveClass,
  joinText,
  listWith,
  listWithout,
  liveClassPage,
  openLiveClass,
  roomPanel,
  roomStatus as status,
  scheduledClassId,
} from '../../test/liveHelpers';
import { renderAcademiaRoute } from '../../test/renderRoute';
import { server } from '../../test/server';
import { liveClassPagePath, liveJoinPattern } from './livePaths';
import { expectFocusedPageTitle } from '../../test/pageTitle';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('LiveClassPage, before the click', () => {
  it('reports loading in a status region kept from the first render', async () => {
    renderAcademiaRoute(liveClassPage, { meetingClient: fakeMeetingFactory().factory });

    const region = await screen.findByRole('region', { name: 'Sala da aula' });
    const first = within(region).getByRole('status');

    expect(first).toHaveTextContent('Carregando aula…');
    await screen.findByRole('button', { name: joinText });
    expect(status()).toBe(first);
  });

  it('shows the back link, the class title in focus and its date, as in mockup 04', async () => {
    await openLiveClass();

    expect(screen.getByRole('link', { name: 'Voltar à Academia OG' })).toHaveAttribute('href', '/academia');
    await expectFocusedPageTitle('Conversa com especialistas');
    expect(screen.getByText('Aula ao vivo · 12 nov · 19h00')).toBeInTheDocument();
    expect(document.title).toBe('Conversa com especialistas · OGLAB');
  });

  it('offers «Entrar na aula» under a static «Ao vivo» badge, with the note and the chat panel', async () => {
    await openLiveClass();

    const badge = within(roomPanel()).getByText('Ao vivo');
    const button = screen.getByRole('button', { name: joinText });

    expect(badge.className).not.toMatch(/animate|transition/);
    // The badge shows it; the status region says it to screen readers only (A11Y-H4).
    expect(status()).toHaveTextContent('A aula está ao vivo.');
    expect(status()).toHaveClass('sr-only');
    expect(button).toHaveAccessibleDescription('A aula abre nesta página, com microfone e câmera desligados.');
    expect(screen.getByRole('heading', { level: 2, name: 'Chat da aula' })).toBeInTheDocument();
    expect(screen.getByText('O chat da aula abre junto com a sala.')).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('sends no join and renders no frame before the click (criterion 10)', async () => {
    const joins = countJoins();
    const meeting = fakeMeetingFactory();

    await openLiveClass(meeting);

    expect(joins()).toBe(0);
    expect(meeting.clients).toHaveLength(0);
    expect(document.querySelector('iframe, [data-fake-room]')).toBeNull();
  });

  it('shows a scheduled class with its start, and «Verificar de novo» reads the list again without joining', async () => {
    const user = userEvent.setup();
    const joins = countJoins();
    renderAcademiaRoute(liveClassPagePath(scheduledClassId), { meetingClient: fakeMeetingFactory().factory });

    const check = await screen.findByRole('button', { name: 'Verificar de novo' });
    const reads = countListReads();

    expect(within(roomPanel()).getByText('Agendada')).toBeInTheDocument();
    expect(status()).toHaveTextContent('Esta aula começa em 16 nov · 18h00.');
    expect(screen.queryByRole('button', { name: joinText })).not.toBeInTheDocument();

    await user.click(check);

    await waitFor(() => {
      expect(reads()).toBe(1);
    });
    expect(check).toHaveFocus();
    expect(joins()).toBe(0);
  });

  it('turns «Verificar de novo» into «Entrar na aula» in place once the class is live', async () => {
    const user = userEvent.setup();
    server.use(listWith(scheduledClassId, { status: 'scheduled' }));
    renderAcademiaRoute(liveClassPagePath(scheduledClassId), { meetingClient: fakeMeetingFactory().factory });

    const check = await screen.findByRole('button', { name: 'Verificar de novo' });
    server.use(listWith(scheduledClassId, { status: 'live' }));
    await user.click(check);

    expect(await screen.findByRole('button', { name: joinText })).toBe(check);
    expect(check).toHaveFocus();
  });

  it.each([
    ['an unknown id', '/academia/aula-ao-vivo/lvc_nao_existe'],
    ['an ended class, absent from the list', liveClassPage],
  ])('says the class is not available for %s, keeping the back link', async (_case, path) => {
    server.use(listWithout('lvc_4h7q1r'));
    renderAcademiaRoute(path, { meetingClient: fakeMeetingFactory().factory });

    expect(await within(await screen.findByRole('region', { name: 'Sala da aula' })).findByText(
      'Esta aula não está disponível agora.',
    )).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Voltar à Academia OG' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: joinText })).not.toBeInTheDocument();
  });

  it('shows a restricted class this account cannot access exactly as an unknown id (ACESSO-05, ACESSO-07, criterion 31)', async () => {
    const roomText = async (path: string) => {
      const rendered = renderAcademiaRoute(path, { meetingClient: fakeMeetingFactory().factory });
      const region = await screen.findByRole('region', { name: 'Sala da aula' });
      await within(region).findByText('Esta aula não está disponível agora.');
      const text = { title: document.title, h1: screen.getByRole('heading', { level: 1 }).textContent, region: region.textContent };
      rendered.router.dispose();
      cleanup();
      return text;
    };
    // The backend leaves out of the list a class this account cannot access, whatever its status.
    server.use(listWithout(scheduledClassId));
    const joins = countJoins();

    const restricted = await roomText(liveClassPagePath(scheduledClassId));
    const unknown = await roomText('/academia/aula-ao-vivo/lvc_nao_existe');

    expect(restricted).toEqual(unknown);
    expect(restricted.region).not.toContain('História e cultura');
    expect(joins()).toBe(0);
  });

  it('shows the list error with «Tentar novamente», which moves focus to the panel and reads the list again', async () => {
    const user = userEvent.setup();
    server.use(...academyHandlers({ courses: 'default', liveClasses: 'error' }));
    renderAcademiaRoute(liveClassPage, { meetingClient: fakeMeetingFactory().factory });

    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível carregar a aula.');
    const retry = screen.getByRole('button', { name: 'Tentar novamente' });
    expect(retry).toHaveAccessibleDescription('Não foi possível carregar a aula.');

    server.resetHandlers();
    await user.click(retry);

    expect(screen.getByRole('heading', { level: 2, name: 'Sala da aula' })).toHaveFocus();
    expect(await screen.findByRole('button', { name: joinText })).toBeInTheDocument();
  });

  it('sends people without a session to /entrar, keeping the class page in voltar (criterion 10)', async () => {
    const { router } = renderAcademiaRoute(liveClassPage, { session: 'signedOut' });

    expect(await screen.findByRole('heading', { level: 1, name: 'Entrar' })).toBeInTheDocument();
    expect(router.state.location.search).toBe(`?voltar=${encodeURIComponent(liveClassPage)}`);
  });
});

describe('LiveClassPage, joining', () => {
  it('reads «Entrando…» on the same focused button and sends one join for a double activation', async () => {
    const held = holdJoin(joinDefault);
    // After holdJoin: the handler added last sees the request first.
    const joins = countJoins();
    const { user } = await openLiveClass();
    const button = screen.getByRole('button', { name: joinText });

    await user.dblClick(button);
    await user.keyboard('{Enter}');

    expect(button).toHaveTextContent('Entrando…');
    expect(button).toHaveFocus();
    expect(button).toBeEnabled();
    expect(status()).toHaveTextContent('Entrando…');
    expect(joins()).toBe(1);

    held.release();
    await within(roomPanel()).findByText('Conectando à sala da aula…');
    expect(joins()).toBe(1);
  });

  it('sends the join even when the browser reports offline', async () => {
    const joins = countJoins();
    const { user } = await openLiveClass();

    onlineManager.setOnline(false);
    try {
      await user.click(screen.getByRole('button', { name: joinText }));
      await within(roomPanel()).findByText('Conectando à sala da aula…');
    } finally {
      onlineManager.setOnline(true);
    }
    expect(joins()).toBe(1);
  });

  it('joins from the keyboard too', async () => {
    const meeting = fakeMeetingFactory();
    const { user } = await openLiveClass(meeting);

    screen.getByRole('button', { name: joinText }).focus();
    await user.keyboard('{Enter}');

    await within(roomPanel()).findByText('Conectando à sala da aula…');
    expect(meeting.requests).toHaveLength(1);
  });

  it('hands the join body to the meeting client unchanged, in Component View on a computer, and focuses the room', async () => {
    const { meeting } = await joinLiveClass();

    expect(meeting.requests).toEqual([{ view: 'component', join: joinDefault.body.join }]);
    expect(document.querySelector('[data-fake-room]')).toHaveFocus();
    expect(screen.queryByRole('heading', { level: 2, name: 'Chat da aula' })).not.toBeInTheDocument();
  });

  it('picks Client View on a touch device and covers the viewport with the room (criterion 15)', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(hover: none) and (pointer: coarse)' }));

    const { meeting } = await joinLiveClass();
    const stand = document.querySelector('[data-fake-room]');

    expect(meeting.requests[0]?.view).toBe('client');
    expect(stand?.parentElement?.parentElement?.className).toContain('fixed inset-0');
  });

  it('goes from «Entrando…» to «Conectando…», then waiting, then the class only on connected (criterion 12)', async () => {
    const held = holdJoin(joinDefault);
    const meeting = fakeMeetingFactory();
    const { user } = await openLiveClass(meeting);
    const seen: string[] = [];
    const record = () => {
      seen.push(status().textContent);
    };

    await user.click(screen.getByRole('button', { name: joinText }));
    record();
    held.release();
    await within(roomPanel()).findByText('Conectando à sala da aula…');
    record();
    act(() => {
      meeting.current().emit('connecting');
      meeting.current().emit('waiting');
    });
    record();
    act(() => {
      meeting.current().emit('connected');
    });
    record();
    act(() => {
      meeting.current().emit('reconnecting');
    });
    record();

    expect(seen).toEqual([
      'Entrando…',
      'Conectando à sala da aula…',
      'Você está na sala de espera. O instrutor vai liberar sua entrada.',
      'Você está na aula.',
      'Reconectando…',
    ]);
    expect(within(roomPanel()).getByText('Ao vivo')).toBeInTheDocument();
  });

  it.each([
    ['403', joinForbidden, 'Você não tem acesso a esta aula. Fale com a equipe OGLAB.', null],
    ['429', joinRateLimited, 'Muitas tentativas de entrar na aula. Aguarde um minuto e tente de novo.', joinText],
    ['503', joinUnavailable, 'Não foi possível entrar na aula agora. Tente de novo em instantes.', 'Tentar novamente'],
  ])('shows the %s refusal in an alert, never the server text', async (_status, fixture, text, button) => {
    answerJoin(fixture);
    const meeting = fakeMeetingFactory();
    const { user } = await openLiveClass(meeting);

    await user.click(screen.getByRole('button', { name: joinText }));

    expect(await within(roomPanel()).findByRole('alert')).toHaveTextContent(text);
    expect(screen.queryByText(fixture.body.error)).not.toBeInTheDocument();
    expect(meeting.requests).toHaveLength(0);
    expect(document.querySelector('[data-fake-room]')).toBeNull();
    if (button === null) {
      expect(within(roomPanel()).queryByRole('button')).not.toBeInTheDocument();
    } else {
      expect(within(roomPanel()).getByRole('button', { name: button })).toBeInTheDocument();
    }
  });

  it.each([
    ['a network failure', () => HttpResponse.error()],
    ['an off-contract body', () => HttpResponse.json({ join: { ...joinDefault.body.join, meetingNumber: 'x' } })],
    ['an extra key', () => HttpResponse.json({ join: { ...joinDefault.body.join, joinUrl: 'https://zoom.example' } })],
    ['an HTML page', () => HttpResponse.html('<!doctype html><title>OGLAB</title>')],
  ])('shows the unavailable text for %s and never retries on its own', async (_case, resolver) => {
    server.use(http.post(liveJoinPattern, resolver));
    const joins = countJoins();
    const { user } = await openLiveClass();

    await user.click(screen.getByRole('button', { name: joinText }));

    expect(await within(roomPanel()).findByRole('alert')).toHaveTextContent(
      'Não foi possível entrar na aula agora. Tente de novo em instantes.',
    );
    expect(joins()).toBe(1);
  });

  it('retries the join from «Tentar novamente», with focus moved to the panel first', async () => {
    answerJoin(joinUnavailable);
    const meeting = fakeMeetingFactory();
    const { user } = await openLiveClass(meeting);

    await user.click(screen.getByRole('button', { name: joinText }));
    const retry = await within(roomPanel()).findByRole('button', { name: 'Tentar novamente' });
    server.resetHandlers();
    await user.click(retry);

    expect(screen.getByRole('heading', { level: 2, name: 'Sala da aula' })).toHaveFocus();
    await within(roomPanel()).findByText('Conectando à sala da aula…');
    expect(meeting.requests).toHaveLength(1);
  });

  it('shows state 3 for a 404', async () => {
    answerJoin(joinNotFound);
    const { user } = await openLiveClass();

    await user.click(screen.getByRole('button', { name: joinText }));

    expect(await within(roomPanel()).findByText('Esta aula não está disponível agora.')).toBeInTheDocument();
  });

  it('reads the list again after a 409 and says the room has not opened while it still says live', async () => {
    answerJoin(joinNotLive);
    const { user } = await openLiveClass();
    const reads = countListReads();

    await user.click(screen.getByRole('button', { name: joinText }));

    expect(await within(roomPanel()).findByRole('alert')).toHaveTextContent(
      'A sala da aula ainda não abriu. Tente de novo em instantes.',
    );
    expect(within(roomPanel()).getByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument();
    await waitFor(() => {
      expect(reads()).toBe(1);
    });
  });

  it('shows the scheduled state after a 409 once the list says scheduled', async () => {
    answerJoin(joinNotLive);
    const { user } = await openLiveClass();
    server.use(listWith('lvc_4h7q1r', { status: 'scheduled' }));

    await user.click(screen.getByRole('button', { name: joinText }));

    expect(await screen.findByRole('button', { name: 'Verificar de novo' })).toBeInTheDocument();
    expect(status()).toHaveTextContent('Esta aula começa em 12 nov · 19h00.');
  });

  it('ends the session on a 401', async () => {
    server.use(http.post(liveJoinPattern, () => HttpResponse.json(unauthorized.body, { status: 401 })));
    const { user, router } = await openLiveClass();

    await user.click(screen.getByRole('button', { name: joinText }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Entrar' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/entrar');
  });

  it('shows state 9 and sends no join without a room origin', async () => {
    const user = userEvent.setup();
    const joins = countJoins();
    renderAcademiaRoute(liveClassPage, { meetingClient: null });

    await user.click(await screen.findByRole('button', { name: joinText }));

    expect(await within(roomPanel()).findByRole('alert')).toHaveTextContent(
      'Não foi possível abrir a sala da aula neste navegador.',
    );
    expect(joins()).toBe(0);
    expect(document.querySelector('iframe')).toBeNull();
  });
});

describe('LiveClassPage, in the room', () => {
  it.each([
    ['load-failed', 'Não foi possível abrir a sala da aula neste navegador.', 'Tentar novamente', true],
    ['join-failed', 'A sala da aula recusou a entrada. Tente de novo.', 'Tentar novamente', true],
    // Like a closed room: the text alone in the alert, the panel's own primary button (UX-M3).
    ['expired', 'O acesso à sala expirou. Entre de novo.', 'Entrar de novo', false],
  ] as const)('removes the room on %s, shows its alert and joins again from its button', async (final, text, label, inAlert) => {
    const { meeting, user } = await joinLiveClass();

    act(() => {
      meeting.current().emit(final);
    });

    const alert = within(roomPanel()).getByRole('alert');
    const alertPanel = alert.parentElement ?? alert;

    expect(alert).toHaveTextContent(text);
    expect(within(alertPanel).queryByRole('button', { name: label }) !== null).toBe(inAlert);
    expect(document.querySelector('[data-fake-room]')).toBeNull();
    expect(screen.getByRole('heading', { level: 2, name: 'Sala da aula' })).toHaveFocus();

    await user.click(within(roomPanel()).getByRole('button', { name: label }));

    await within(roomPanel()).findByText('Conectando à sala da aula…');
    expect(meeting.clients).toHaveLength(2);
    expect(meeting.requests).toHaveLength(2);
  });

  it('removes the room once it closes, reads the list again and offers «Entrar de novo» while the class is live', async () => {
    const { meeting, user } = await joinLiveClass();
    const reads = countListReads();

    act(() => {
      meeting.current().emit('closed');
      meeting.current().emit('closed');
    });

    expect(status()).toHaveTextContent('Você saiu da sala da aula.');
    expect(document.querySelector('[data-fake-room]')).toBeNull();
    await waitFor(() => {
      expect(reads()).toBe(1);
    });

    const again = screen.getByRole('button', { name: 'Entrar de novo' });
    await user.click(again);

    expect(again).toHaveTextContent('Entrando…');
    await within(roomPanel()).findByText('Conectando à sala da aula…');
    expect(meeting.requests).toHaveLength(2);
  });

  it('says the class has ended once the room closes and the list no longer has it', async () => {
    const { meeting } = await joinLiveClass();
    server.use(listWithout('lvc_4h7q1r'));

    act(() => {
      meeting.current().emit('closed');
    });

    expect(await within(roomPanel()).findByText('A aula foi encerrada.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Entrar de novo' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Voltar à Academia OG' })).toBeInTheDocument();
  });

  it('keeps the room when the list is read again and no longer has the class', async () => {
    const { meeting, queryClient } = await joinLiveClass();
    server.use(listWithout('lvc_4h7q1r'));

    await act(() => queryClient.refetchQueries());
    act(() => {
      meeting.current().emit('connected');
    });

    expect(status()).toHaveTextContent('Você está na aula.');
    expect(document.querySelector('[data-fake-room]')).not.toBeNull();
  });
});

describe('LiveClassPage, leaving (criterion 16)', () => {
  async function joinFromAcademia() {
    const user = userEvent.setup();
    const meeting = fakeMeetingFactory();
    const rendered = renderAcademiaRoute('/academia', { meetingClient: meeting.factory });

    // The entrance no longer lists the Zoom classes (2026-12-31): the page is reached by its path.
    await screen.findByRole('heading', { level: 1, name: 'Academia OG' });
    await act(() => rendered.router.navigate(liveClassPagePath('lvc_4h7q1r')));
    await user.click(await screen.findByRole('button', { name: joinText }));
    await screen.findByText('Conectando à sala da aula…');
    return { ...rendered, user, meeting };
  }

  it('leaves once and removes the room on the back link, with focus on the new h1', async () => {
    const { meeting, user } = await joinFromAcademia();

    await user.click(screen.getByRole('link', { name: 'Voltar à Academia OG' }));

    await expectFocusedPageTitle('Academia OG');
    expect(meeting.current().leaveCount()).toBe(1);
    expect(document.querySelector('[data-fake-room]')).toBeNull();
  });

  it('leaves once and removes the room on Back', async () => {
    const { meeting, router } = await joinFromAcademia();

    await act(() => router.navigate(-1));

    await expectFocusedPageTitle('Academia OG');
    expect(meeting.current().leaveCount()).toBe(1);
    expect(document.querySelector('[data-fake-room]')).toBeNull();
  });

  it('leaves once and removes the room on «Sair»', async () => {
    const { meeting, user } = await joinFromAcademia();

    await user.click(screen.getByRole('button', { name: 'Sair' }));

    await expectFocusedPageTitle('Entrar');
    expect(meeting.current().leaveCount()).toBe(1);
    expect(document.querySelector('[data-fake-room]')).toBeNull();
  });
});
