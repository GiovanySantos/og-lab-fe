import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import nicknameRequired from '../../../../contracts/academy-live/v1/nickname-required.json';
import notFound from '../../../../contracts/academy-live/v1/not-found.json';
import roomClosed from '../../../../contracts/academy-live/v1/room-closed.json';
import roomFull from '../../../../contracts/academy-live/v1/room-full.json';
import roomPaused from '../../../../contracts/academy-live/v1/room-paused.json';
import socketState from '../../../../contracts/academy-live/v1/socket.state.json';
import socketWelcome from '../../../../contracts/academy-live/v1/socket.welcome.json';
import { fixtureResponse } from '../../../mocks/sessionHandlers';
import { type FakeLiveDevices, fakeLiveDevices } from '../../../test/fakeLiveDevices';
import { settle } from '../../../test/fakeVoiceDevices';
import { renderAcademiaRoute } from '../../../test/renderRoute';
import { server } from '../../../test/server';
import { liveTicketFailureTexts } from './api/liveSocketContract';
import { liveRoomPagePath } from './api/liveRoomPaths';
import { liveCloseTexts, stoppedToasts } from './liveRoomText';

const classId = 'lc-3f9a1c2b7d4e';
const me = socketWelcome.message.participantId;
const path = liveRoomPagePath(classId);

/** The fixture's people with the reader (mari) sending nothing yet. */
function statePeople(change: (person: (typeof socketState.message.people)[number]) => object = () => ({})) {
  return socketState.message.people.map((person) => ({
    ...person,
    ...(person.participantId === me ? { micOn: false, cameraOn: false, screenOn: false } : {}),
    ...change(person),
  }));
}

function state(forwarded: object = { mic: [], camera: [], screen: null }, people = statePeople()) {
  return { type: 'state', people, forwarded };
}

function emulatePhoneLayout() {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query !== '(min-width: 48rem)', addEventListener: () => undefined, removeEventListener: () => undefined }));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

async function enterRoom(options: { readonly role?: string; readonly session?: 'signedIn' | 'admin'; readonly devices?: FakeLiveDevices; readonly forwarded?: object } = {}) {
  const devices = options.devices ?? fakeLiveDevices();
  const user = userEvent.setup();
  const rendered = renderAcademiaRoute(path, { liveDevices: devices, session: options.session ?? 'signedIn' });

  await waitFor(() => {
    expect(devices.sockets).toHaveLength(1);
  });
  expect(await screen.findByText('Entrando na sala…')).toBeInTheDocument();

  const socket = devices.lastSocket();

  await act(async () => {
    socket.open();
    socket.receive({ ...socketWelcome.message, role: options.role ?? 'member', openedAt: new Date(Date.now() - (72 * 60 + 40) * 1000).toISOString() });
    socket.receive(state(options.forwarded));
    await settle();
  });
  return { ...rendered, devices, socket, user };
}

describe('/academia/ao-vivo/:classId', () => {
  it('enters at once and shows the class, the stage, the cameras and the people', async () => {
    const { socket } = await enterRoom({ forwarded: socketState.message.forwarded });
    const room = screen.getByRole('region', { name: socketWelcome.message.title });
    const people = screen.getByRole('region', { name: 'Pessoas · 4' });

    expect(socket.url).toContain(`/academy/live/socket?class=${classId}&ticket=`);
    await waitFor(() => {
      expect(document.title).toBe(`${socketWelcome.message.title} · Aula ao vivo · OGLAB`);
    });
    expect(within(room).getByText(/AO VIVO · 1:12:4\d/)).toBeInTheDocument();
    expect(within(room).getByText('4 de 30 · com @prof_ana')).toBeInTheDocument();
    expect(within(room).getByText('Nada desta aula é gravado')).toBeInTheDocument();
    // prof_ana shares the screen, which is still arriving.
    expect(within(room).getByText('Carregando a tela de @prof_ana…')).toBeInTheDocument();
    const row = within(within(room).getByRole('list', { name: 'Câmeras' })).getAllByRole('listitem');

    expect(row).toHaveLength(3);
    // The forwarded cameras first (the reader's is off here), then the others.
    expect(row[0]).toHaveTextContent('@mari (você), mudo');
    expect(row[1]).toHaveTextContent('@lu, mudo');
    expect(row[2]).toHaveTextContent('@joao, mudo');

    const hands = within(people).getByRole('list', { name: 'Mãos levantadas · 2' });

    const queue = within(hands).getAllByRole('listitem');

    expect(queue[0]).toHaveTextContent('@joao1º da fila');
    expect(queue[1]).toHaveTextContent('@lu2º da fila');

    const inRoom = within(people).getByRole('list', { name: 'Na sala' });

    expect(within(inRoom).getAllByRole('listitem')[0]).toHaveTextContent('@prof_anaProfessor, compartilhando a tela, câmera ligada, microfone ligado');
    expect(within(inRoom).getAllByRole('listitem')[3]).toHaveTextContent('@luModerador, câmera ligada, mudo');
    expect(within(people).queryByRole('button', { name: /Moderar/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Encerrar aula' })).not.toBeInTheDocument();
  });

  it('shows the shared screen, its sharer’s camera beside it, and the speaker’s camera at the high layer', async () => {
    const { devices, socket } = await enterRoom({ forwarded: socketState.message.forwarded });
    const peer = devices.lastPeer();

    // The pulls: the host's voice, the cameras of the host and lu at `l`, the screen.
    await act(async () => {
      socket.receive({ type: 'pulled', participantId: 'p-0a1b2c3d', kind: 'mic', mid: '1', sdp: null });
      await settle();
      socket.receive({ type: 'pulled', participantId: 'p-0a1b2c3d', kind: 'camera', mid: '2', sdp: null });
      await settle();
      socket.receive({ type: 'pulled', participantId: 'p-2a3b4c5d', kind: 'camera', mid: '3', sdp: null });
      await settle();
      socket.receive({ type: 'pulled', participantId: 'p-0a1b2c3d', kind: 'screen', mid: '4', sdp: null });
      await settle();
      peer.track('1');
      peer.track('2');
      peer.track('3');
      peer.track('4');
    });
    expect(screen.getByText('Tela de @prof_ana')).toBeInTheDocument();
    // The screen, the host's camera beside it and lu's in the row.
    expect(devices.shown.size).toBe(3);
    expect(socket.messages().filter((message) => JSON.stringify(message).includes('"pull"'))).toContainEqual({ type: 'pull', participantId: 'p-0a1b2c3d', kind: 'camera', layer: 'l' });

    // The share ends: the host, who spoke last, takes the stage, their camera at `h`.
    await act(async () => {
      socket.receive(state({ ...socketState.message.forwarded, screen: null }, statePeople((person) => (person.role === 'host' ? { screenOn: false } : {}))));
      await settle();
    });
    await act(async () => {
      socket.receive({ type: 'dropped', mids: ['4'] });
      await settle();
    });
    expect(socket.messages()).toContainEqual({ type: 'layer', mid: '2', layer: 'h' });
    expect(screen.queryByText('Tela de @prof_ana')).not.toBeInTheDocument();
  });

  it('turns the microphone, the camera, the screen and the hand on and off', async () => {
    const { devices, socket, user } = await enterRoom();
    const mic = screen.getByRole('button', { name: 'Você está mudo · Falar' });

    expect(mic).toHaveAttribute('aria-pressed', 'false');
    await user.click(mic);
    await act(async () => {
      socket.receive({ type: 'published', kind: 'mic', sdp: 'a' });
      await settle();
    });
    expect(screen.getByRole('button', { name: 'Microfone ligado · Silenciar' })).toHaveAttribute('aria-pressed', 'true');
    await user.keyboard('m');
    expect(screen.getByRole('button', { name: 'Você está mudo · Falar' })).toBeInTheDocument();
    await user.keyboard('{Control>}m{/Control}');
    expect(screen.getByRole('button', { name: 'Você está mudo · Falar' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Câmera' }));
    expect(screen.getByRole('button', { name: 'Câmera' })).toHaveAttribute('aria-pressed', 'true');
    // The reader's own camera shows at once, in the row.
    expect([...devices.shown.values()]).toContain(devices.lastHeld('camera').track);

    await user.click(screen.getByRole('button', { name: 'Tela' }));
    expect(screen.getByRole('button', { name: 'Tela' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Você está compartilhando a tela')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Levantar a mão' }));
    expect(socket.messages()).toContainEqual({ type: 'hand', up: true });
    await act(async () => {
      socket.receive(state(undefined, statePeople((person) => (person.participantId === me ? { handRaisedAt: '2027-01-08T22:40:00.000Z' } : {}))));
      await settle();
    });
    expect(screen.getByRole('button', { name: 'Levantar a mão' })).toHaveAttribute('aria-pressed', 'true');
    await user.click(screen.getByRole('button', { name: 'Levantar a mão' }));
    expect(socket.messages()).toContainEqual({ type: 'hand', up: false });
    expect(socket.messages().filter((message) => JSON.stringify(message).includes('"media"'))).toEqual([
      { type: 'media', kind: 'mic', on: true },
      { type: 'media', kind: 'mic', on: false },
    ]);
  });

  it('says so when the browser refuses the microphone and the camera', async () => {
    const devices = fakeLiveDevices();

    devices.refuse.add('mic');
    devices.refuse.add('camera');

    const { user } = await enterRoom({ devices });

    await user.click(screen.getByRole('button', { name: 'Você está mudo · Falar' }));
    await user.click(screen.getByRole('button', { name: 'Câmera' }));
    expect(await screen.findByText(/^O navegador não liberou o microfone nem a câmera\./)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Microfone bloqueado' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Câmera' })).toBeDisabled();
  });

  it('shows who speaks, and tells the reader what the room turned off', async () => {
    const { devices, socket } = await enterRoom({ forwarded: { mic: ['p-4e5f6a7b'], camera: [], screen: null } });

    await act(async () => {
      socket.receive({ type: 'pulled', participantId: 'p-4e5f6a7b', kind: 'mic', mid: '1', sdp: null });
      await settle();
      devices.lastPeer().track('1');
    });
    const [voice] = devices.playing;

    act(() => {
      if (voice !== undefined) {
        devices.watching.get(voice)?.(true);
      }
    });
    expect(screen.getByText('falando')).toBeInTheDocument();
    // joao spoke last: the stage is his.
    expect(screen.getByRole('region', { name: socketWelcome.message.title })).toHaveTextContent('@joao, falando agora');

    act(() => {
      socket.receive({ type: 'stopped', kind: 'camera' });
    });
    expect(await screen.findByText(stoppedToasts.camera)).toBeInTheDocument();
  });

  it('lets a moderator turn off, lower and remove someone', async () => {
    const { socket, user } = await enterRoom({ role: 'moderator' });
    const people = screen.getByRole('region', { name: 'Pessoas · 4' });
    const moderate = async (nickname: string, item: string) => {
      await user.click(within(people).getAllByRole('button', { name: `Moderar @${nickname}` })[0] ?? people);
      await user.click(screen.getByRole('menuitem', { name: item }));
    };

    expect(within(people).queryByRole('button', { name: 'Moderar @mari' })).not.toBeInTheDocument();
    await moderate('prof_ana', 'Desligar o microfone de @prof_ana');
    await moderate('prof_ana', 'Desligar a câmera de @prof_ana');
    await moderate('prof_ana', 'Parar a tela de @prof_ana');
    await moderate('joao', 'Baixar a mão de @joao');
    await moderate('joao', 'Tirar @joao da sala');
    expect(socket.messages()).toEqual([
      { type: 'stop', participantId: 'p-0a1b2c3d', kind: 'mic' },
      { type: 'stop', participantId: 'p-0a1b2c3d', kind: 'camera' },
      { type: 'stop', participantId: 'p-0a1b2c3d', kind: 'screen' },
      { type: 'lower', participantId: 'p-4e5f6a7b' },
      { type: 'remove', participantId: 'p-4e5f6a7b' },
    ]);
    expect(screen.queryByRole('button', { name: 'Encerrar aula' })).not.toBeInTheDocument();
  });

  it('lets the host end the class after a confirmation, and says it ended', async () => {
    const { socket, user } = await enterRoom({ role: 'host' });

    await user.click(screen.getByRole('button', { name: 'Encerrar aula' }));
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(socket.messages()).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'Encerrar aula' }));
    await user.click(within(screen.getByRole('dialog', { name: 'Encerrar a aula para todos?' })).getByRole('button', { name: 'Encerrar aula' }));
    expect(socket.messages()).toEqual([{ type: 'end' }]);

    act(() => {
      socket.drop(4005);
    });
    expect(await screen.findByText(liveCloseTexts.ended)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Voltar à Academia' })).toHaveAttribute('href', '/academia');
    expect(screen.queryByRole('button', { name: 'Tentar de novo' })).not.toBeInTheDocument();
  });

  it('offers «Encerrar aula» to an admin', async () => {
    await enterRoom({ role: 'moderator', session: 'admin' });
    expect(screen.getByRole('button', { name: 'Encerrar aula' })).toBeInTheDocument();
  });

  it('leaves for the Academia with «Sair da sala»', async () => {
    const { router, socket, user } = await enterRoom();

    await user.click(screen.getByRole('button', { name: 'Sair da sala' }));
    expect(socket.closedWith).toBe(1000);
    expect(router.state.location.pathname).toBe('/academia');
  });

  it('enters again after being removed or losing the connection', async () => {
    const { devices, socket, user } = await enterRoom();

    act(() => {
      socket.drop(4001);
    });
    expect(await screen.findByText(liveCloseTexts.removed)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    await waitFor(() => {
      expect(devices.sockets).toHaveLength(2);
    });
    await act(async () => {
      devices.lastSocket().drop(1006);
      await settle();
    });
    expect(devices.sockets).toHaveLength(3);
    expect(await screen.findByText('Reconectando…')).toBeInTheDocument();
  });

  it.each([
    [roomClosed, liveTicketFailureTexts.roomClosed, false],
    [roomPaused, liveTicketFailureTexts.roomPaused, false],
    [nicknameRequired, liveTicketFailureTexts.nicknameRequired, false],
    [notFound, liveTicketFailureTexts.notFound, false],
    [roomFull, liveTicketFailureTexts.roomFull, true],
  ])('tells why the ticket was refused: $body.error', async (fixture, text, retry) => {
    const devices = fakeLiveDevices();

    server.use(http.post('/academy/live/:classId/ticket', () => fixtureResponse(fixture)));
    renderAcademiaRoute(path, { liveDevices: devices });

    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Voltar à Academia' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Tentar de novo' }) !== null).toBe(retry);
    expect(devices.sockets).toHaveLength(0);
  });

  it('asks a new ticket on «Tentar de novo» once the room has room', async () => {
    const devices = fakeLiveDevices();
    const user = userEvent.setup();

    server.use(http.post('/academy/live/:classId/ticket', () => fixtureResponse(roomFull), { once: true }));
    renderAcademiaRoute(path, { liveDevices: devices });
    await user.click(await screen.findByRole('button', { name: 'Tentar de novo' }));
    await waitFor(() => {
      expect(devices.sockets).toHaveLength(1);
    });
  });

  it('refuses an address that is not a class, with no request', async () => {
    const devices = fakeLiveDevices();

    renderAcademiaRoute('/academia/ao-vivo/lc-floracao', { liveDevices: devices });
    expect(await screen.findByText(liveTicketFailureTexts.invalidInput)).toBeInTheDocument();
    expect(devices.sockets).toHaveLength(0);
  });

  it('holds the whole window on a phone: the bar, the stage, the row, the controls and «Pessoas» over the page', async () => {
    emulatePhoneLayout();

    const devices = fakeLiveDevices();

    devices.canShareScreen = false;

    const { user } = await enterRoom({ role: 'host', devices });

    expect(document.documentElement).toHaveAttribute('data-phone-full');
    expect(screen.getByRole('link', { name: 'Voltar a Academia' })).toHaveAttribute('href', '/academia');
    expect(screen.getByText(/^Ao vivo · 1:12:4\d · 4 pessoas$/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Você está mudo · Toque para falar' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tela' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Mão' })).toBeInTheDocument();
    expect(screen.getByText('Nada desta aula é gravado.')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Pessoas · 4' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Pessoas e mãos levantadas, 2 mãos levantadas' }));
    const dialog = screen.getByRole('dialog', { name: 'Pessoas · 4' });

    expect(within(dialog).getByRole('list', { name: 'Mãos levantadas · 2' })).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Fechar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Sair' }));
    expect(document.documentElement).not.toHaveAttribute('data-phone-full');
  });

  it('counts one raised hand on the phone, and none', async () => {
    emulatePhoneLayout();

    const { socket } = await enterRoom();

    await act(async () => {
      socket.receive(state(undefined, statePeople((person) => (person.nickname === 'lu' ? { handRaisedAt: null } : {}))));
      await settle();
    });
    expect(screen.getByRole('button', { name: 'Pessoas e mãos levantadas, 1 mão levantada' })).toBeInTheDocument();
    await act(async () => {
      socket.receive(state(undefined, statePeople(() => ({ handRaisedAt: null }))));
      await settle();
    });
    await userEvent.setup().click(screen.getByRole('button', { name: 'Pessoas e mãos levantadas' }));
    expect(within(screen.getByRole('dialog')).getByText('Nenhuma mão levantada.')).toBeInTheDocument();
  });

  it('shows an empty stage when nobody is listed yet, and the avatar of who is on it', async () => {
    const { socket } = await enterRoom();

    expect(screen.getByRole('region', { name: socketWelcome.message.title })).toHaveTextContent('@prof_ana, microfone ligado');
    await act(async () => {
      socket.receive(state(undefined, []));
      await settle();
    });
    expect(screen.getByText('Ninguém na sala ainda.')).toBeInTheDocument();
  });
});
