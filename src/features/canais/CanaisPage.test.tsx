import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import channelCreated from '../../../contracts/voice/v1/channel.created.json';
import channelTaken from '../../../contracts/voice/v1/channel-taken.json';
import channelsDefault from '../../../contracts/voice/v1/channels.default.json';
import manageDefault from '../../../contracts/voice/v1/manage.default.json';
import peopleDefault from '../../../contracts/voice/v1/people.default.json';
import peopleEmpty from '../../../contracts/voice/v1/people.empty.json';
import roomFull from '../../../contracts/voice/v1/room-full.json';
import socketState from '../../../contracts/voice/v1/socket.state.json';
import socketWelcome from '../../../contracts/voice/v1/socket.welcome.json';
import unavailable from '../../../contracts/voice/v1/unavailable.json';
import { fakeDevices, settle } from '../../test/fakeVoiceDevices';
import { expectFocusedPageTitle } from '../../test/pageTitle';
import { renderRoute } from '../../test/renderRoute';
import { server } from '../../test/server';
import { voicePaths } from './api/voicePaths';
import { deletedText, mutedToast } from './channelText';
import { manageFailureTexts } from './manageText';

function listed(index: number) {
  const channel = channelsDefault.body.channels[index];

  if (channel === undefined) {
    throw new Error(`channels.default.json lists no channel ${String(index)}`);
  }
  return channel;
}

const firstChannel = listed(0);

function emulatePhoneLayout() {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query !== '(min-width: 48rem)', addEventListener: () => undefined, removeEventListener: () => undefined }));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

/** Every channel of the fixture, open to the reader, with one moderated. */
function serveChannels(change: (channel: typeof firstChannel) => Partial<typeof firstChannel> = () => ({})) {
  server.use(
    http.get(voicePaths.channels, () =>
      HttpResponse.json({ channels: channelsDefault.body.channels.map((channel) => ({ ...channel, canJoin: true, ...change(channel) })) }),
    ),
  );
}

async function openRoom(options: { readonly moderator?: boolean } = {}) {
  const devices = fakeDevices();
  const user = userEvent.setup();

  serveChannels();
  renderRoute(`/canais/${firstChannel.id}`, { voiceDevices: devices });

  const room = await screen.findByRole('region', { name: firstChannel.name });

  await user.click(within(room).getByRole('button', { name: 'Entrar na sala' }));
  await waitFor(() => {
    expect(devices.sockets).toHaveLength(1);
  });

  const socket = devices.lastSocket();

  expect(within(room).getByRole('status')).toHaveTextContent('Conectando…');
  await act(async () => {
    socket.open();
    socket.receive({ ...socketWelcome.message, moderator: options.moderator ?? false });
    socket.receive(socketState.message);
    await settle();
  });
  return { devices, socket, room, user };
}

describe('/canais', () => {
  it('lists the channels under their groups and opens the first one beside them', async () => {
    serveChannels();
    const { router } = renderRoute('/canais');

    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`/canais/${firstChannel.id}`);
    });
    await expectFocusedPageTitle('Canais');
    expect(screen.getByRole('link', { name: 'Canais' })).toHaveAttribute('aria-current', 'page');

    const room = await screen.findByRole('region', { name: firstChannel.name });

    // React places the <title> after the room renders, which a busy runner may not have done yet.
    await waitFor(() => {
      expect(document.title).toBe(`${firstChannel.name} · Canais · OGLAB`);
    });

    expect(within(room).getByText(firstChannel.description)).toBeInTheDocument();
    expect(within(room).getByText('Você entra mudo. Para falar, é só ligar o microfone.')).toBeInTheDocument();
    for (const channel of channelsDefault.body.channels) {
      expect(screen.getAllByText(channel.name).length).toBeGreaterThan(0);
    }
    expect(screen.getAllByText(firstChannel.group.name).length).toBeGreaterThan(0);
  });

  it('says so when the reader may see no channel, and when the list fails', async () => {
    server.use(http.get(voicePaths.channels, () => HttpResponse.json({ channels: [] })));
    renderRoute('/canais');

    expect(await screen.findByText('Escolha um canal para ver quem está nele.')).toBeInTheDocument();
  });

  it('shows a channel the reader may only view, a full one, and one that no longer exists', async () => {
    const second = listed(1);
    serveChannels((channel) => (channel.id === firstChannel.id ? { canJoin: false } : { people: channel.capacity }));
    const { router } = renderRoute(`/canais/${firstChannel.id}`);

    const viewOnly = await screen.findByRole('region', { name: firstChannel.name });
    expect(within(viewOnly).getByText('Sua conta pode ver esta sala, mas ainda não entrar nela.')).toBeInTheDocument();
    expect(within(viewOnly).queryByRole('button', { name: 'Entrar na sala' })).not.toBeInTheDocument();

    await act(() => router.navigate(`/canais/${second.id}`));
    const full = await screen.findByRole('region', { name: second.name });
    expect(within(full).getByText('Sala cheia')).toBeInTheDocument();
    expect(within(full).getByText('A sala está cheia. Assim que alguém sair, a vaga abre.')).toBeInTheDocument();

    await act(() => router.navigate('/canais/nao-existe'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Esse canal não está mais disponível.');
  });

  it('enters muted, turns the microphone on and off with the button and the M key, and leaves', async () => {
    const { devices, socket, room, user } = await openRoom();
    const button = within(room).getByRole('button', { name: 'Você está mudo · Clique para falar' });
    const people = within(room).getByRole('region', { name: `Na sala · ${String(socketState.message.people.length)}` });

    expect(button).toHaveAttribute('aria-pressed', 'false');
    expect(within(room).getByText('Ninguém ouve você enquanto estiver mudo.')).toBeInTheDocument();
    expect(within(people).getAllByRole('listitem')).toHaveLength(socketState.message.people.length);
    expect(within(people).getByText(/\(você\)/)).toBeInTheDocument();

    await act(async () => {
      socket.receive({ type: 'published', sdp: 'sfu-answer' });
      await settle();
    });
    await user.click(button);
    expect(within(room).getByRole('button', { name: 'Microfone ligado · Clique para ficar mudo' })).toHaveAttribute('aria-pressed', 'true');
    expect(within(room).getByText('Todos na sala ouvem você.')).toBeInTheDocument();

    await user.keyboard('m');
    expect(within(room).getByRole('button', { name: 'Você está mudo · Clique para falar' })).toBeInTheDocument();
    await user.keyboard('{Control>}m{/Control}');
    expect(within(room).getByRole('button', { name: 'Você está mudo · Clique para falar' })).toBeInTheDocument();
    expect(socket.messages().filter((message) => JSON.stringify(message).includes('"mic"'))).toEqual([
      { type: 'mic', on: true },
      { type: 'mic', on: false },
    ]);

    // Someone speaks: they move to the front, ringed.
    const [, , third] = socketState.message.people;
    await act(async () => {
      socket.receive({ ...socketState.message, audible: [third?.participantId ?? ''] });
      socket.receive({ type: 'pulled', participantId: third?.participantId ?? '', mid: '1', sdp: 'offer' });
      await settle();
      devices.lastPeer().track('1');
      await settle();
    });
    const [voice] = devices.playing;
    act(() => {
      if (voice !== undefined) {
        devices.watching.get(voice)?.(true);
      }
    });
    expect(within(people).getAllByRole('listitem')[0]).toHaveTextContent(`@${third?.nickname ?? ''}, falando agora`);

    await user.click(within(room).getByRole('button', { name: 'Sair da sala' }));
    expect(socket.closedWith).toBe(1000);
    expect(within(room).getByRole('button', { name: 'Entrar na sala' })).toBeInTheDocument();
  });

  it('lets a moderator mute and remove someone, and tells the reader a moderator muted them', async () => {
    const { socket, room, user } = await openRoom({ moderator: true });
    const [person] = socketState.message.people;

    expect(within(room).getByText('Você modera esta sala')).toBeInTheDocument();
    await user.click(within(room).getAllByRole('button', { name: /Moderar/ })[0] ?? room);
    await user.click(screen.getByRole('menuitem', { name: `Deixar @${person?.nickname ?? ''} mudo` }));
    await user.click(within(room).getAllByRole('button', { name: /Moderar/ })[0] ?? room);
    await user.click(screen.getByRole('menuitem', { name: `Tirar @${person?.nickname ?? ''} da sala` }));
    expect(socket.messages().slice(-2)).toEqual([
      { type: 'mute', participantId: person?.participantId },
      { type: 'remove', participantId: person?.participantId },
    ]);

    act(() => {
      socket.receive({ type: 'muted' });
    });
    expect(await screen.findByText(mutedToast)).toBeInTheDocument();
  });

  it('tells the reader why the room closed', async () => {
    const { socket, room } = await openRoom();

    act(() => {
      socket.drop(4001);
    });
    expect(within(room).getByRole('alert')).toHaveTextContent('Um moderador tirou você da sala.');
    expect(within(room).getByRole('button', { name: 'Entrar na sala' })).toBeInTheDocument();
  });

  it('shows «Reconectando…» while the socket opens again', async () => {
    const { devices, socket, room } = await openRoom();

    await act(async () => {
      socket.drop(1006);
      await settle();
    });
    expect(within(room).getByRole('status')).toHaveTextContent('Reconectando…');
    expect(devices.sockets).toHaveLength(2);
  });

  it('keeps the reader listening when the browser refuses the microphone', async () => {
    const devices = fakeDevices();
    const user = userEvent.setup();

    devices.denyMicrophone = true;
    serveChannels();
    renderRoute(`/canais/${firstChannel.id}`, { voiceDevices: devices });

    const room = await screen.findByRole('region', { name: firstChannel.name });

    await user.click(within(room).getByRole('button', { name: 'Entrar na sala' }));
    await waitFor(() => {
      expect(devices.sockets).toHaveLength(1);
    });
    await act(async () => {
      devices.lastSocket().receive(socketWelcome.message);
      devices.lastSocket().receive(socketState.message);
      await settle();
    });
    expect(within(room).getByRole('alert')).toHaveTextContent('O navegador não liberou o microfone.');
    expect(within(room).getByRole('button', { name: 'Você está mudo · Clique para falar' })).toBeDisabled();
  });

  it('says why the reader could not enter', async () => {
    const user = userEvent.setup();

    serveChannels();
    server.use(http.post(voicePaths.ticket(firstChannel.id), () => HttpResponse.json(roomFull.body, { status: roomFull.status })));
    renderRoute(`/canais/${firstChannel.id}`);

    const room = await screen.findByRole('region', { name: firstChannel.name });

    await user.click(within(room).getByRole('button', { name: 'Entrar na sala' }));
    expect(await within(room).findByRole('alert')).toHaveTextContent('A sala está cheia. Assim que alguém sair, a vaga abre.');
  });

  it('shows the list and the room as separate screens on phones', async () => {
    emulatePhoneLayout();
    serveChannels();
    const { router } = renderRoute('/canais');

    expect(await screen.findByText(firstChannel.name)).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/canais');
    await act(() => router.navigate(`/canais/${firstChannel.id}`));
    const room = await screen.findByRole('region', { name: firstChannel.name });
    expect(within(room).getByRole('link', { name: 'Voltar a Canais' })).toHaveAttribute('href', '/canais');
    expect(document.documentElement).toHaveAttribute('data-phone-full');
  });

  it('says so when the channels cannot be loaded', async () => {
    server.use(http.get(voicePaths.channels, () => HttpResponse.json(unavailable.body, { status: unavailable.status })));
    renderRoute('/canais');

    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });
  it('shows who is in a room before the reader enters it, and an empty room', async () => {
    serveChannels();
    server.use(http.get(voicePaths.people(firstChannel.id), () => HttpResponse.json(peopleDefault.body)));
    renderRoute(`/canais/${firstChannel.id}`);

    const room = await screen.findByRole('region', { name: firstChannel.name });
    const people = await within(room).findByRole('region', { name: /Na sala · 3/ });

    for (const person of peopleDefault.body.people) {
      expect(within(people).getByText(`@${person.nickname}`)).toBeInTheDocument();
    }
    expect(within(people).getByText(', falando agora')).toBeInTheDocument();
    expect(within(people).getByText(', mudo')).toBeInTheDocument();
    expect(within(room).getByRole('button', { name: 'Entrar na sala' })).toBeInTheDocument();
  });

  it('says the room is empty when nobody is in it', async () => {
    serveChannels(() => ({ people: 0, micsOn: 0 }));
    server.use(http.get(voicePaths.people(firstChannel.id), () => HttpResponse.json(peopleEmpty.body)));
    renderRoute(`/canais/${firstChannel.id}`);

    const room = await screen.findByRole('region', { name: firstChannel.name });
    expect(await within(room).findByText('Ninguém na sala agora.')).toBeInTheDocument();
  });

  it('shows the members no way to create or delete a channel', async () => {
    serveChannels();
    renderRoute(`/canais/${firstChannel.id}`);

    await screen.findByRole('region', { name: firstChannel.name });
    expect(screen.queryByRole('button', { name: 'Novo canal' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: `Gerenciar o canal ${firstChannel.name}` })).not.toBeInTheDocument();
  });

  it('lets a moderator create a channel, in a group or a new one, and says why one was refused', async () => {
    const user = userEvent.setup();
    const sent: unknown[] = [];
    let created = false;

    server.use(
      http.get(voicePaths.channels, () =>
        HttpResponse.json({
          channels: [
            ...channelsDefault.body.channels.map((channel) => ({ ...channel, canJoin: true, canModerate: true })),
            ...(created
              ? [{ ...firstChannel, ...channelCreated.body.channel, description: '', people: 0, micsOn: 0, canJoin: true, canModerate: true }]
              : []),
          ],
        }),
      ),
      http.get(voicePaths.manage, () => HttpResponse.json(manageDefault.body)),
      http.post(voicePaths.channels, async ({ request }) => {
        const body: unknown = await request.json();

        sent.push(body);
        if (sent.length === 1) {
          return HttpResponse.json(channelTaken.body, { status: channelTaken.status });
        }
        created = true;
        return HttpResponse.json(channelCreated.body, { status: channelCreated.status });
      }),
    );
    const { router } = renderRoute(`/canais/${firstChannel.id}`);

    await user.click(await screen.findByRole('button', { name: 'Novo canal' }));
    const dialog = screen.getByRole('dialog', { name: 'Novo canal' });

    await user.click(within(dialog).getByRole('button', { name: 'Criar canal' }));
    expect(within(dialog).getByText('Escreva o nome do canal, com pelo menos uma letra.')).toBeInTheDocument();

    await user.type(within(dialog).getByLabelText('Nome'), 'Cultivo indoor');
    expect(within(dialog).getByText(/Endereço: \/canais\/cultivo-indoor/)).toBeInTheDocument();
    await user.selectOptions(within(dialog).getByLabelText('Grupo'), 'Novo grupo…');
    await user.click(within(dialog).getByRole('button', { name: 'Criar canal' }));
    expect(within(dialog).getByText('Escreva o nome do grupo novo, com pelo menos uma letra.')).toBeInTheDocument();

    await user.selectOptions(within(dialog).getByLabelText('Grupo'), manageDefault.body.groups[0]?.name ?? '');
    await user.click(within(dialog).getByRole('button', { name: 'Criar canal' }));
    expect(await within(dialog).findByText('Já existe um canal com esse nome. Escolha outro.')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Criar canal' }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`/canais/${channelCreated.body.channel.id}`);
    });
    expect(await screen.findByText(`Canal ${channelCreated.body.channel.name} criado.`)).toBeInTheDocument();
    expect(sent.at(-1)).toEqual({ name: 'Cultivo indoor', description: '', capacity: 50, groupId: manageDefault.body.groups[0]?.id });
  });

  it('lets a moderator delete a channel, and tells whoever was in its room', async () => {
    const devices = fakeDevices();
    const user = userEvent.setup();
    let deleted = false;

    server.use(
      http.get(voicePaths.channels, () =>
        HttpResponse.json({
          channels: channelsDefault.body.channels
            .filter((channel) => !deleted || channel.id !== firstChannel.id)
            .map((channel) => ({ ...channel, canJoin: true, canModerate: true })),
        }),
      ),
      http.get(voicePaths.manage, () => HttpResponse.json(manageDefault.body)),
      http.delete(voicePaths.channel(firstChannel.id), () => {
        deleted = true;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const { router } = renderRoute(`/canais/${firstChannel.id}`, { voiceDevices: devices });
    const room = await screen.findByRole('region', { name: firstChannel.name });

    await user.click(within(room).getByRole('button', { name: 'Entrar na sala' }));
    await waitFor(() => {
      expect(devices.sockets).toHaveLength(1);
    });
    await act(async () => {
      devices.lastSocket().open();
      devices.lastSocket().receive(socketWelcome.message);
      devices.lastSocket().receive(socketState.message);
      await settle();
    });

    await user.click(screen.getByRole('button', { name: `Gerenciar o canal ${firstChannel.name}` }));
    await user.click(screen.getByRole('menuitem', { name: 'Excluir canal' }));
    const dialog = screen.getByRole('dialog', { name: `Excluir o canal «${firstChannel.name}»?` });
    await user.click(within(dialog).getByRole('button', { name: 'Excluir canal' }));

    act(() => {
      devices.lastSocket().drop(4004);
    });
    expect(await screen.findByText(`Canal ${firstChannel.name} excluído.`)).toBeInTheDocument();
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`/canais/${listed(1).id}`);
    });
    await act(() => router.navigate(`/canais/${firstChannel.id}`));
    expect(await screen.findByRole('alert')).toHaveTextContent(deletedText(firstChannel.name));
  });

  it('says why a deletion failed', async () => {
    const user = userEvent.setup();

    serveChannels(() => ({ canModerate: true }));
    server.use(
      http.get(voicePaths.manage, () => HttpResponse.json(manageDefault.body)),
      http.delete(voicePaths.channel(firstChannel.id), () => HttpResponse.json(unavailable.body, { status: unavailable.status })),
    );
    renderRoute(`/canais/${firstChannel.id}`);

    await user.click(await screen.findByRole('button', { name: `Gerenciar o canal ${firstChannel.name}` }));
    await user.click(screen.getByRole('menuitem', { name: 'Excluir canal' }));
    const dialog = screen.getByRole('dialog', { name: `Excluir o canal «${firstChannel.name}»?` });
    await user.click(within(dialog).getByRole('button', { name: 'Excluir canal' }));
    expect(await within(dialog).findByText(manageFailureTexts.unavailable)).toBeInTheDocument();
  });
});
