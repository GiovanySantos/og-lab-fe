import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import imageUnusable from '../../../contracts/community/v1/image-unusable.json';
import messagesDefault from '../../../contracts/community/v1/messages.default.json';
import nicknameRequired from '../../../contracts/community/v1/nickname-required.json';
import notFound from '../../../contracts/community/v1/not-found.json';
import pinsFull from '../../../contracts/community/v1/pins-full.json';
import { addOverride } from '../../mocks/accessStore';
import {
  type CommunityWriteScenario,
  communityHandlers,
  mockCommunityRemovals,
  mockCommunityReported,
  mockPostAs,
  resetMockCommunity,
} from '../../mocks/communityHandlers';
import { anaId, brunoId } from '../../mocks/mockDirectory';
import { fixtureResponse } from '../../mocks/sessionHandlers';
import { recordRequests } from '../../test/authMocks';
import { errorToastText } from '../../test/errorToast';
import { renderRoute } from '../../test/renderRoute';
import { server } from '../../test/server';
import { reduceImage } from '../media/reduceImage';
import { communityPaths } from './api/communityPaths';
import { comunidadePath, tabPath } from './comunidadePaths';

vi.mock('../media/reduceImage', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../media/reduceImage')>();
  return { ...actual, reduceImage: vi.fn() };
});

const [zionMessage, cobaloCaptioned, , anaMessage] = messagesDefault.body.messages;

function useWrites(writes: CommunityWriteScenario) {
  server.use(...communityHandlers({ community: 'default', writes }));
}

/** Below `md`: the tabs and a tab are separate screens. */
function usePhone() {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.mocked(reduceImage).mockReset();
});

function listTile() {
  return screen.getByRole('region', { name: 'Comunidade' });
}

function card(name: RegExp) {
  return within(listTile()).getByRole('link', { name });
}

/** The row of a message, where its actions are. */
function rowOf(inside: HTMLElement): HTMLElement {
  const row = inside.closest('[tabindex="-1"]');
  if (!(row instanceof HTMLElement)) {
    throw new Error('No message row');
  }
  return row;
}

async function openEncontros(session?: 'admin') {
  const view = renderRoute(tabPath('encontros'), session === undefined ? {} : { session });
  const tile = await screen.findByRole('region', { name: 'Encontros e eventos' });
  const feed = within(tile).getByRole('region', { name: 'Mensagens' });
  await within(feed).findByText(/Bora fazer um em BH/);
  return { ...view, tile, feed };
}

describe('Comunidade, side by side', () => {
  it('opens the first tab beside the tabs, in their groups, as small cards', async () => {
    const { router } = renderRoute(comunidadePath);
    const tile = await screen.findByRole('region', { name: 'Apresente-se' });

    expect(router.state.location.pathname).toBe('/comunidade/apresente-se');
    expect(document.title).toBe('Apresente-se · Comunidade · OGLAB');
    expect(within(tile).getByText('Chegou agora? Conte quem é, de onde fala e o que cultiva.')).toBeInTheDocument();
    expect(within(tile).getByRole('heading', { level: 2 })).toHaveTextContent(/^Apresente-se$/);
    expect(within(tile).queryByRole('link', { name: /Comunidade/ })).not.toBeInTheDocument();

    const groups = within(listTile()).getAllByRole('heading', { level: 3 });
    expect(groups.map((heading) => heading.textContent)).toEqual(['Comunidade OG', 'Boteco do OG', 'Grupo da T.I.']);
    expect(groups[0]).toHaveClass('uppercase');
    const cards = within(within(listTile()).getByRole('list', { name: 'Comunidade OG' })).getAllByRole('link');
    expect(cards.map((link) => link.getAttribute('href'))).toEqual([
      '/comunidade/apresente-se',
      '/comunidade/mural',
      '/comunidade/ideias',
      '/comunidade/pra-live',
      '/comunidade/encontros',
      '/comunidade/profissionais',
    ]);
    expect(within(listTile()).getByRole('list', { name: 'Comunidade OG' })).toHaveClass('grid-cols-2');
    // The open tab has the lighter fill and no dot; the name never breaks at its hyphen.
    expect(cards[0]).toHaveAttribute('aria-current', 'page');
    expect(cards[0]).toHaveClass('bg-off-white/14');
    expect(cards[0]).toHaveTextContent('Apresente\u2011se');
    expect(cards[0]).not.toHaveTextContent('tem novidade');
    expect(cards[1]).toHaveTextContent('Mensagem removida pela moderação');
    expect(cards[2]).toHaveTextContent('Ainda sem mensagens');
    expect(cards[4]).toHaveTextContent('@cobalo: 📷 Foto');
    expect(card(/^Boteco/)).toHaveTextContent('Boteco, fixada no início');
  });

  it('shows the feed as Discussões do: days, times, the removed message, «(editada)» and the actions', async () => {
    const user = userEvent.setup();
    mockPostAs('encontros', 'zion', 'Topo também.');
    const { feed } = await openEncontros();

    expect(within(feed).getByText('11/12/2026')).toBeInTheDocument();
    expect(within(feed).getByText('12/12/2026')).toBeInTheDocument();
    expect(within(feed).getByText('13/12/2026')).toBeInTheDocument();
    expect(within(feed).getByText('11:46')).toBeInTheDocument();
    expect(within(feed).getByText('Mensagem removida pela moderação.')).toBeInTheDocument();

    const mine = rowOf(within(feed).getByText(anaMessage?.text ?? ''));
    expect(within(mine).getAllByRole('button').map((button) => button.getAttribute('aria-label'))).toEqual(['Editar', 'Apagar']);
    const zion = rowOf(within(feed).getByText(zionMessage?.text ?? ''));
    expect(within(zion).getAllByRole('button').map((button) => button.getAttribute('aria-label'))).toEqual(['Denunciar']);

    await user.click(within(mine).getByRole('button', { name: 'Editar' }));
    const dialog = screen.getByRole('dialog', { name: 'Editar mensagem' });
    const field = within(dialog).getByRole('textbox', { name: 'Mensagem' });
    await user.clear(field);
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    expect(await within(dialog).findByText('Escreva a mensagem.')).toBeInTheDocument();
    await user.type(field, 'Bora em março, em BH!');
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));

    expect(await within(feed).findByText('Bora em março, em BH!')).toBeInTheDocument();
    expect(within(feed).getByText('(editada)', { exact: false })).toBeInTheDocument();
  });

  it('shows a photo frameless, with the time over it and its caption as a bubble, and opens it whole', async () => {
    const user = userEvent.setup();
    const { feed } = await openEncontros();
    // Both photos have arrived.
    await waitFor(() => {
      expect(within(feed).getAllByRole('button', { name: 'Foto de @cobalo, ampliar' })).toHaveLength(2);
    });
    const [captioned, alone] = within(feed).getAllByRole('button', { name: 'Foto de @cobalo, ampliar' });
    const box = captioned?.closest('[data-message-photo]');

    expect(box).toHaveClass('rounded-[1.375rem]', 'overflow-hidden');
    expect(box?.getAttribute('style')).toContain('2048 / 1365');
    const row = rowOf(captioned ?? feed);
    expect(within(row).getByText(cobaloCaptioned?.text ?? '')).toHaveAttribute('data-photo-caption');
    expect(within(row).getByText('@cobalo')).toHaveClass('sr-only');
    const aloneRow = rowOf(alone ?? feed);
    expect(aloneRow).not.toBe(row);
    expect(aloneRow.querySelector('[data-photo-caption]')).toBeNull();

    await user.click(alone ?? feed);
    const viewer = screen.getByRole('dialog', { name: 'Foto de @cobalo' });
    expect(within(viewer).getAllByRole('button').map((button) => button.getAttribute('aria-label') ?? button.textContent)).toEqual(['Fechar']);
    fireEvent(viewer, new Event('cancel', { cancelable: true }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('reads a tab on opening it', async () => {
    const reads = recordRequests(communityPaths.read('encontros'));
    await openEncontros();

    await waitFor(() => {
      expect(reads.filter((request) => request.method === 'POST')).toHaveLength(1);
    });
  });

  it('sends a message, which joins the feed and the card', async () => {
    const user = userEvent.setup();
    const { tile, feed } = await openEncontros();
    const box = within(tile).getByRole('textbox', { name: 'Mensagem' });

    expect(box).toHaveAttribute('placeholder', 'Escreva em Encontros e eventos');
    expect(within(tile).getByRole('button', { name: 'Anexar foto' })).toBeInTheDocument();
    await user.type(box, 'Chego às 15h.{Enter}');

    expect(await within(feed).findByText('Chego às 15h.')).toBeInTheDocument();
    expect(box).toHaveValue('');
    await waitFor(() => {
      expect(card(/^Encontros e eventos/)).toHaveTextContent('@aninha: Chego às 15h.');
    });
  });

  it('sends a photo alone, the photo the message itself', async () => {
    const user = userEvent.setup();
    vi.mocked(reduceImage).mockResolvedValue(new Blob([new Uint8Array(4096)], { type: 'image/webp' }));
    const { tile, feed } = await openEncontros();
    const form = within(tile).getByRole('textbox', { name: 'Mensagem' }).closest('form');
    const input = form?.querySelector('input[type="file"]');
    if (!(form instanceof HTMLFormElement) || !(input instanceof HTMLInputElement)) {
      throw new Error('No composer');
    }

    await user.upload(input, new File(['bytes'], 'encontro.jpg', { type: 'image/jpeg' }));
    expect(await within(form).findByText('Foto anexada')).toBeInTheDocument();
    await user.click(within(form).getByRole('button', { name: 'Enviar' }));

    expect(await within(feed).findByRole('button', { name: 'Foto de @aninha, ampliar' })).toBeInTheDocument();
    expect(within(form).queryByText('Foto anexada')).not.toBeInTheDocument();
  });

  it('says a refused photo must be chosen again, and that a nickname comes first', async () => {
    const user = userEvent.setup();
    const { tile } = await openEncontros();
    const box = within(tile).getByRole('textbox', { name: 'Mensagem' });

    server.use(http.post(communityPaths.messages('encontros'), () => fixtureResponse(nicknameRequired)));
    await user.type(box, 'Oi{Enter}');
    expect(await within(tile).findByText('Escolha seu @apelido no Início antes de escrever na Comunidade.')).toBeInTheDocument();
    expect(box).toHaveValue('Oi');

    server.use(http.post(communityPaths.messages('encontros'), () => fixtureResponse(imageUnusable)));
    await user.type(box, '{Enter}');
    expect(await within(tile).findByText('Não foi possível anexar esta foto. Escolha de novo.')).toBeInTheDocument();
  });

  it('tells a rate-limited send apart', async () => {
    const user = userEvent.setup();
    useWrites('rate-limited');
    const { tile } = await openEncontros();

    await user.type(within(tile).getByRole('textbox', { name: 'Mensagem' }), 'Oi{Enter}');
    expect(await within(tile).findByText('Muitas ações seguidas. Aguarde um minuto e tente de novo.')).toBeInTheDocument();
  });

  it('deletes the author’s own message for good', async () => {
    const user = userEvent.setup();
    const { feed } = await openEncontros();

    await user.click(within(rowOf(within(feed).getByText(anaMessage?.text ?? ''))).getByRole('button', { name: 'Apagar' }));
    const dialog = screen.getByRole('dialog', { name: 'Apagar esta mensagem?' });
    expect(dialog).toHaveTextContent('A mensagem some de vez da aba. Não dá para desfazer.');
    await user.click(within(dialog).getByRole('button', { name: 'Apagar' }));

    expect(await screen.findByText('Mensagem apagada.')).toBeInTheDocument();
    expect(within(feed).queryByText(anaMessage?.text ?? '')).not.toBeInTheDocument();
  });

  it('drops a message that was already gone when deleting it', async () => {
    const user = userEvent.setup();
    const { feed } = await openEncontros();
    server.use(http.delete(communityPaths.message('encontros', anaMessage?.id ?? ''), () => fixtureResponse(notFound)));

    await user.click(within(rowOf(within(feed).getByText(anaMessage?.text ?? ''))).getByRole('button', { name: 'Apagar' }));
    const dialog = screen.getByRole('dialog', { name: 'Apagar esta mensagem?' });
    await user.click(within(dialog).getByRole('button', { name: 'Apagar' }));

    expect(await within(dialog).findByText('Esta aba ou mensagem não existe mais ou você não tem acesso a ela.')).toBeInTheDocument();
    expect(within(feed).queryByText(anaMessage?.text ?? '')).not.toBeInTheDocument();
  });

  it('reports another member’s message', async () => {
    const user = userEvent.setup();
    const { feed } = await openEncontros();

    await user.click(within(rowOf(within(feed).getByText(zionMessage?.text ?? ''))).getByRole('button', { name: 'Denunciar' }));
    const dialog = screen.getByRole('dialog', { name: 'Denunciar esta mensagem?' });
    expect(dialog).toHaveTextContent('A mensagem de @zion vai para a análise da moderação.');
    await user.click(within(dialog).getByRole('button', { name: 'Denunciar' }));

    expect(await screen.findByText('Denúncia enviada')).toBeInTheDocument();
    expect(mockCommunityReported(anaId, zionMessage?.id ?? '')).toBe(true);
  });

  it('lets a moderator remove a message with a reason, which keeps its place', async () => {
    const user = userEvent.setup();
    const { feed } = await openEncontros('admin');
    const row = rowOf(within(feed).getByText(zionMessage?.text ?? ''));

    await user.click(within(row).getByRole('button', { name: 'Remover com motivo' }));
    const dialog = screen.getByRole('dialog', { name: 'Remover mensagem?' });
    await user.click(within(dialog).getByRole('button', { name: 'Remover mensagem' }));
    expect(await within(dialog).findByText('Escreva o motivo.')).toBeInTheDocument();
    await user.type(within(dialog).getByRole('textbox', { name: 'Motivo' }), 'Fora do tema.');
    await user.click(within(dialog).getByRole('button', { name: 'Remover mensagem' }));

    expect(await screen.findByText('Mensagem removida.')).toBeInTheDocument();
    expect(within(feed).queryByText(zionMessage?.text ?? '')).not.toBeInTheDocument();
    expect(within(feed).getAllByText('Mensagem removida pela moderação.')).toHaveLength(2);
    expect(mockCommunityRemovals()).toEqual([{ messageId: zionMessage?.id, by: 'bruno', reason: 'Fora do tema.' }]);
  });

  it('reads the feed again when a removal finds the message gone', async () => {
    const user = userEvent.setup();
    const { feed } = await openEncontros('admin');
    server.use(http.post(`${communityPaths.message('encontros', zionMessage?.id ?? '')}/removal`, () => fixtureResponse(notFound)));

    await user.click(within(rowOf(within(feed).getByText(zionMessage?.text ?? ''))).getByRole('button', { name: 'Remover com motivo' }));
    const dialog = screen.getByRole('dialog', { name: 'Remover mensagem?' });
    await user.type(within(dialog).getByRole('textbox', { name: 'Motivo' }), 'Spam.');
    await user.click(within(dialog).getByRole('button', { name: 'Remover mensagem' }));

    expect(await within(dialog).findByText('Esta aba ou mensagem não existe mais ou você não tem acesso a ela.')).toBeInTheDocument();
  });

  it('pins a tab to Início and unpins it, and says when the pins are full', async () => {
    const user = userEvent.setup();
    const { tile } = await openEncontros();
    const pin = within(tile).getByRole('button', { name: 'Fixar no início' });

    expect(pin).toHaveAttribute('aria-pressed', 'false');
    await user.click(pin);
    expect(await screen.findByText('Aba fixada no seu início.')).toBeInTheDocument();
    expect(pin).toHaveAttribute('aria-pressed', 'true');
    expect(card(/^Encontros e eventos/)).toHaveTextContent('fixada no início');
    await user.click(pin);
    expect(await screen.findByText('Aba desafixada do seu início.')).toBeInTheDocument();

    server.use(http.put(communityPaths.pin('encontros'), () => fixtureResponse(pinsFull)));
    await user.click(pin);
    await waitFor(() => {
      expect(errorToastText()).toBe('Não foi possível concluir. Você já tem 10 feeds fixados no Início. Desafixe um antes.');
    });
  });

  it('searches the tabs by name, and clears a search that finds none', async () => {
    const user = userEvent.setup();
    renderRoute(tabPath('boteco'));
    await screen.findByRole('region', { name: 'Boteco' });
    const search = within(listTile()).getByRole('searchbox', { name: 'Buscar abas' });

    await user.type(search, 'series');
    expect(within(listTile()).getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual(['/comunidade/filmes-e-series']);
    expect(within(listTile()).getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)).toEqual(['Boteco do OG']);

    await user.clear(search);
    await user.type(search, 'xyz');
    expect(within(listTile()).getByText('Nenhuma aba com esse nome.')).toBeInTheDocument();
    await user.click(within(listTile()).getByRole('button', { name: 'Limpar busca' }));
    expect(search).toHaveValue('');
    expect(within(listTile()).getAllByRole('link')).toHaveLength(12);
  });

  it('opens another tab from its card', async () => {
    const user = userEvent.setup();
    const { router } = await openEncontros();

    await user.click(card(/^Memes/));
    const tile = await screen.findByRole('region', { name: 'Memes' });
    expect(router.state.location.pathname).toBe('/comunidade/memes');
    expect(await within(tile).findByText('Ainda não há mensagens nesta aba.')).toBeInTheDocument();
    expect(within(tile).getByText('Puxe o assunto: a primeira mensagem é sua.')).toBeInTheDocument();
  });

  it('shows a tab the reader may read but not write in', async () => {
    addOverride(brunoId, anaId, { targetId: 'comunidade.memes', action: 'participate', effect: 'deny', reason: 'Teste.', expiresAt: null });
    renderRoute(tabPath('memes'));
    const tile = await screen.findByRole('region', { name: 'Memes' });

    expect(await within(tile).findByText('Sua conta pode ler esta aba, mas ainda não escrever nela.')).toBeInTheDocument();
    expect(within(tile).queryByRole('textbox')).not.toBeInTheDocument();
    expect(await within(tile).findByText('Ainda não há mensagens nesta aba.')).toBeInTheDocument();
    expect(within(tile).queryByText('Puxe o assunto: a primeira mensagem é sua.')).not.toBeInTheDocument();
  });

  it('says a tab is gone or closed to the reader', async () => {
    renderRoute(tabPath('nada'));
    const tile = await screen.findByRole('region', { name: 'Aba' });

    expect(await within(tile).findByText('Esta aba não existe ou não está aberta para a sua conta.')).toBeInTheDocument();
    expect(document.title).toBe('Comunidade · OGLAB');
  });

  it('retries a tab, the tabs and a feed that failed', async () => {
    const user = userEvent.setup();
    server.use(
      http.get(communityPaths.tab('boteco'), () => HttpResponse.json({ error: 'Down.' }, { status: 503 }), { once: true }),
      http.get(communityPaths.tabs, () => HttpResponse.json({ error: 'Down.' }, { status: 503 }), { once: true }),
    );
    renderRoute(tabPath('boteco'));
    const tile = await screen.findByRole('region', { name: 'Aba' });

    expect(await within(tile).findByText('Não foi possível carregar a aba.')).toBeInTheDocument();
    expect(await within(listTile()).findByText('Não foi possível carregar as abas.')).toBeInTheDocument();
    await user.click(within(listTile()).getByRole('button', { name: 'Tentar novamente' }));
    expect(await within(listTile()).findAllByRole('link')).toHaveLength(12);

    server.use(http.get(communityPaths.messages('boteco'), () => HttpResponse.json({ error: 'Down.' }, { status: 503 }), { once: true }));
    await user.click(within(tile).getByRole('button', { name: 'Tentar novamente' }));
    const boteco = await screen.findByRole('region', { name: 'Boteco' });
    expect(await within(boteco).findByText('Não foi possível carregar as mensagens.')).toBeInTheDocument();
    await user.click(within(boteco).getByRole('button', { name: 'Tentar novamente' }));
    expect(await within(boteco).findByText('Vendo clone, chama no privado.')).toBeInTheDocument();
  });

  it('says when no tab is open to the reader', async () => {
    resetMockCommunity('empty');
    renderRoute(comunidadePath);

    expect(await within(await screen.findByRole('region', { name: 'Comunidade' })).findByText('Nenhuma aba aberta para a sua conta.')).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Aba' })).getByText('Nenhuma aba aberta.')).toBeInTheDocument();
    expect(screen.getByText('Escolha uma aba na lista.')).toBeInTheDocument();
  });
});

describe('Comunidade on a phone', () => {
  it('shows the tabs alone, then a tab alone with «Comunidade» to go back', async () => {
    usePhone();
    const user = userEvent.setup();
    const { router } = renderRoute(comunidadePath);

    expect(await within(await screen.findByRole('region', { name: 'Comunidade' })).findAllByRole('link')).toHaveLength(12);
    expect(router.state.location.pathname).toBe(comunidadePath);
    expect(within(listTile()).getByRole('list', { name: 'Comunidade OG' })).toHaveClass('grid-cols-2');
    expect(within(listTile()).queryByRole('link', { current: 'page' })).not.toBeInTheDocument();

    await user.click(card(/^Encontros e eventos/));
    const tile = await screen.findByRole('region', { name: 'Encontros e eventos' });
    expect(screen.queryByRole('region', { name: 'Comunidade' })).not.toBeInTheDocument();
    expect(within(tile).getByRole('textbox', { name: 'Mensagem' })).toHaveAttribute('placeholder', 'Escreva');

    await user.click(within(tile).getByRole('link', { name: 'Comunidade' }));
    expect(await within(listTile()).findAllByRole('link')).toHaveLength(12);
    expect(router.state.location.pathname).toBe(comunidadePath);
  });

  it('keeps the way back while a tab loads or is gone', async () => {
    usePhone();
    renderRoute(tabPath('nada'));
    const loading = await screen.findByRole('region', { name: 'Carregando aba…' });

    expect(within(loading).getByRole('link', { name: 'Comunidade' })).toHaveAttribute('href', comunidadePath);
    const gone = await screen.findByRole('region', { name: 'Aba' });
    expect(within(gone).getByRole('link', { name: 'Comunidade' })).toHaveAttribute('href', comunidadePath);
    expect(within(gone).getByText('Escolha outra aba na lista.')).toBeInTheDocument();
  });
});

/** Records the observers, so a test can bring their targets into view. */
class FakeIntersectionObserver {
  static instances: FakeIntersectionObserver[] = [];
  disconnected = false;

  constructor(private readonly callback: (entries: { readonly isIntersecting: boolean }[]) => void) {
    FakeIntersectionObserver.instances.push(this);
  }

  observe() {
    return undefined;
  }

  disconnect() {
    this.disconnected = true;
  }

  static reach() {
    for (const observer of FakeIntersectionObserver.instances.filter((item) => !item.disconnected)) {
      observer.callback([{ isIntersecting: true }]);
    }
  }
}

describe('a community feed over time', () => {
  afterEach(() => {
    FakeIntersectionObserver.instances = [];
  });

  it('takes in a message another member sends, and stops once the tab closes to the reader', async () => {
    const { tile, feed } = await openEncontros();

    mockPostAs('encontros', 'zion', 'Chegou agora.');
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(await within(feed).findByText('Chegou agora.')).toBeInTheDocument();

    resetMockCommunity('empty');
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(await screen.findByText('Esta aba não existe ou não está aberta para a sua conta.')).toBeInTheDocument();
    expect(within(tile).queryByRole('region', { name: 'Mensagens' })).not.toBeInTheDocument();
  });

  it('loads older messages as the feed scrolls up', async () => {
    vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver);
    for (let index = 1; index <= 60; index += 1) {
      mockPostAs('memes', 'zion', `Meme ${String(index)}.`);
    }
    renderRoute(tabPath('memes'));
    const tile = await screen.findByRole('region', { name: 'Memes' });
    const feed = within(tile).getByRole('region', { name: 'Mensagens' });

    expect(await within(feed).findByText('Meme 60.')).toBeInTheDocument();
    expect(within(feed).queryByText('Meme 1.')).not.toBeInTheDocument();
    act(() => {
      FakeIntersectionObserver.reach();
    });
    expect(await within(feed).findByText('Meme 1.')).toBeInTheDocument();
  });

  it('lets the author empty the caption of a photo, the photo still the message', async () => {
    const user = userEvent.setup();
    mockPostAs('encontros', 'aninha', 'Legenda minha.', cobaloCaptioned?.image ?? null);
    const { feed } = await openEncontros();
    const row = rowOf(within(feed).getByText('Legenda minha.'));

    await user.click(within(row).getByRole('button', { name: 'Editar' }));
    const dialog = screen.getByRole('dialog', { name: 'Editar mensagem' });
    await user.clear(within(dialog).getByRole('textbox', { name: 'Mensagem' }));
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));

    await waitFor(() => {
      expect(within(feed).queryByText('Legenda minha.')).not.toBeInTheDocument();
    });
    expect(within(feed).getAllByRole('button', { name: 'Foto de @aninha, ampliar' })).toHaveLength(1);

    await user.click(within(rowOf(within(feed).getByRole('button', { name: 'Foto de @aninha, ampliar' }))).getByRole('button', { name: 'Editar' }));
    expect(within(screen.getByRole('dialog', { name: 'Editar mensagem' })).getByRole('textbox', { name: 'Mensagem' })).toHaveValue('');
  });

  it('keeps a dialog open with the failure when a write fails', async () => {
    const user = userEvent.setup();
    useWrites('error');
    const { feed } = await openEncontros('admin');
    const unavailable = 'Não foi possível concluir agora. Tente de novo em instantes.';

    await user.click(within(rowOf(within(feed).getByText(zionMessage?.text ?? ''))).getByRole('button', { name: 'Denunciar' }));
    const report = screen.getByRole('dialog', { name: 'Denunciar esta mensagem?' });
    await user.click(within(report).getByRole('button', { name: 'Denunciar' }));
    expect(await within(report).findByText(unavailable)).toBeInTheDocument();
    await user.click(within(report).getByRole('button', { name: 'Cancelar' }));

    await user.click(within(rowOf(within(feed).getByText(zionMessage?.text ?? ''))).getByRole('button', { name: 'Remover com motivo' }));
    const remove = screen.getByRole('dialog', { name: 'Remover mensagem?' });
    await user.type(within(remove).getByRole('textbox', { name: 'Motivo' }), 'Fora do tema.');
    await user.click(within(remove).getByRole('button', { name: 'Remover mensagem' }));
    expect(await within(remove).findByText(unavailable)).toBeInTheDocument();
    expect(within(feed).getByText(zionMessage?.text ?? '')).toBeInTheDocument();
  });
});
