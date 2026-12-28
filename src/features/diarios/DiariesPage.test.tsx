import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { errorToastText } from '../../test/errorToast';
import meDefault from '../../../contracts/access/v1/me.default.json';
import diariesDefault from '../../../contracts/diaries/v1/diaries.default.json';
import { myAccessPath } from '../access/accessApi';
import { type DiariesScenario, type DiaryWriteScenario, type MessagesScenario, diariesHandlers, resetMockDiaries } from '../../mocks/diariesHandlers';
import { expectMessagesReserved, layoutShape } from '../../test/layoutStability';
import { renderRoute } from '../../test/renderRoute';
import { server } from '../../test/server';
import { diaryPath } from './diaryPaths';

const northern = diariesDefault.body.diaries[0]?.id ?? '';
const cobalo = diariesDefault.body.diaries[1]?.id ?? '';

function useScenarios(scenarios: { diaries?: DiariesScenario; messages?: MessagesScenario; writes?: DiaryWriteScenario }) {
  server.use(...diariesHandlers({ diaries: 'default', ...scenarios }));
}

/** Below `md`: the list and the diary are separate screens. */
function usePhone() {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}

/** Records the observers, so a test can bring their targets into view. */
class FakeIntersectionObserver {
  static instances: FakeIntersectionObserver[] = [];
  readonly targets: Element[] = [];
  disconnected = false;

  constructor(private readonly callback: (entries: { readonly isIntersecting: boolean }[]) => void) {
    FakeIntersectionObserver.instances.push(this);
  }

  observe(target: Element) {
    this.targets.push(target);
  }

  disconnect() {
    this.disconnected = true;
  }

  static reach() {
    for (const observer of FakeIntersectionObserver.instances.filter((item) => !item.disconnected)) {
      observer.callback([{ isIntersecting: false }, { isIntersecting: true }]);
    }
  }
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  FakeIntersectionObserver.instances = [];
});

function listTile() {
  return screen.getByRole('region', { name: 'Diários' });
}

/** The tile's shape, whatever the text box holds: jsdom gives a filled `textarea` a text node. */
function composerShape(root: Element): string {
  return layoutShape(root).replace('TEXTAREA(#)', 'TEXTAREA');
}

/** The tile's shape without the line under the text box, which takes no room until it shows something. */
function composerFrame(root: Element): string {
  const copy = root.cloneNode(true);

  if (!(copy instanceof Element)) {
    return '';
  }
  copy.querySelector('[data-composer-line]')?.remove();
  return composerShape(copy);
}

/**
 * Nothing but the line under the box changes (owner, 2026-12-11): it is empty, and takes no room,
 * until it shows the count near the limit or an error; the feed gives way to it inside the tile.
 */
function expectComposerLine(root: Element, before: string, text: string) {
  expect(composerFrame(root)).toBe(before);
  expect(root.querySelector('[data-composer-line]')?.textContent).toBe(text);
  expectMessagesReserved(root);
}

async function diaryTile(title: string) {
  return screen.findByRole('region', { name: title });
}

async function openNorthern() {
  const view = renderRoute('/diarios');
  const tile = await diaryTile('Northern Lights no armário');
  await within(tile).findByText(/Semana 3 de vega/);
  // The feed's three photos have arrived, so nothing changes under a test that compares layouts.
  await waitFor(() => {
    expect(within(tile).getAllByRole('button', { name: /^Foto de @/ })).toHaveLength(3);
  });
  return { ...view, tile };
}

describe('the diaries page, side by side', () => {
  it('opens the newest diary beside the list, marked in it', async () => {
    const { router, tile } = await openNorthern();

    expect(router.state.location.pathname).toBe(diaryPath(northern));
    expect(document.title).toBe('Northern Lights no armário · Diários · OGLAB');
    const rows = within(within(listTile()).getByRole('list', { name: 'Lista de diários' })).getAllByRole('link');
    expect(rows).toHaveLength(6);
    expect(rows[0]).toHaveAttribute('aria-current', 'page');
    expect(rows[0]).toHaveTextContent('@aninha · 09/12/2026');
    expect(rows[0]).toHaveTextContent('Fixado');
    // A public diary reads «Só membros» while public diaries are closed (decisions, 2026-12-22).
    expect(rows[0]).toHaveTextContent('Só membros');
    expect(rows[0]).not.toHaveTextContent('Público por link');
    expect(within(listTile()).getByRole('link', { name: /Primeiro indoor do Cobalo/ })).toHaveTextContent(', tem novidade');
    expect(within(listTile()).getByRole('status')).toHaveTextContent('6 diários');

    expect(within(tile).getByText('por @aninha')).toBeInTheDocument();
    expect(within(tile).getByRole('button', { name: 'Fixar no início' })).toHaveAttribute('aria-pressed', 'true');
    expect(within(tile).getByRole('button', { name: 'Configurações do diário' })).toBeInTheDocument();
    // Days always as dd/mm/aaaa, in São Paulo's time: 00:40 UTC on the 9th is 21:40 on the 8th.
    const feed = within(tile).getByRole('region', { name: 'Mensagens' });
    expect(within(feed).getByText('07/12/2026')).toBeInTheDocument();
    expect(within(feed).getAllByText('08/12/2026')).toHaveLength(1);
    expect(within(feed).getByText('21:40')).toBeInTheDocument();
    expect(within(feed).queryByText(/^(hoje|ontem)$/i)).not.toBeInTheDocument();
    expect(within(feed).getByText('(editada)', { exact: false })).toBeInTheDocument();
  });

  it('shows each message’s actions to who may use them', async () => {
    const { tile } = await openNorthern();
    const feed = within(tile).getByRole('region', { name: 'Mensagens' });
    const own = within(feed).getByText(/Semana 3 de vega/).closest('li');
    const other = within(feed).getByText(/Que vigor!/).closest('li');

    expect(own).not.toBeNull();
    expect(other).not.toBeNull();
    if (own === null || other === null) {
      return;
    }
    expect(within(own).getAllByRole('button').map((button) => button.getAttribute('aria-label'))).toEqual(['Editar', 'Apagar']);
    // Cobalo's message carries a photo: the photo itself is a button that opens the viewer.
    expect(within(other).getAllByRole('button')[0]).toHaveAccessibleName('Foto de @cobalo, ampliar');
    expect(within(other).getAllByRole('button').slice(1).map((button) => button.getAttribute('aria-label'))).toEqual([
      'Apagar',
      'Denunciar',
    ]);
  });

  it('searches as the typing stops and filters to the reader’s diaries', async () => {
    const user = userEvent.setup();
    await openNorthern();
    const search = within(listTile()).getByRole('searchbox', { name: 'Buscar diários' });

    await user.type(search, 'GORILLA');
    await waitFor(() => {
      expect(within(listTile()).getAllByRole('link')).toHaveLength(1);
    });
    expect(within(listTile()).getByRole('link')).toHaveTextContent('Primeiro indoor do Cobalo');

    await user.clear(search);
    await user.type(search, 'xyz');
    expect(await within(listTile()).findByText('Nenhum diário encontrado para "xyz".')).toBeInTheDocument();
    await user.click(within(listTile()).getByRole('button', { name: 'Limpar busca' }));
    expect(search).toHaveValue('');
    await waitFor(() => {
      expect(within(listTile()).getAllByRole('link')).toHaveLength(6);
    });

    const mine = within(listTile()).getByRole('button', { name: 'Meus diários' });
    await user.click(mine);
    expect(mine).toHaveAttribute('aria-pressed', 'true');
    await waitFor(() => {
      expect(within(listTile()).getAllByRole('link')).toHaveLength(2);
    });
  });

  it('opens another diary from the list and reads it', async () => {
    const user = userEvent.setup();
    const { router } = await openNorthern();

    await user.click(within(listTile()).getByRole('link', { name: /Primeiro indoor do Cobalo/ }));
    const tile = await diaryTile('Primeiro indoor do Cobalo');
    expect(router.state.location.pathname).toBe(diaryPath(cobalo));
    expect(await within(tile).findByText(/Primeira semana de flora/)).toBeInTheDocument();
    expect(within(tile).queryByRole('button', { name: 'Configurações do diário' })).not.toBeInTheDocument();
    expect(within(tile).queryByRole('button', { name: 'Apagar diário' })).not.toBeInTheDocument();
    await waitFor(() => {
      expect(within(listTile()).getByRole('link', { name: /Primeiro indoor do Cobalo/ })).not.toHaveTextContent('tem novidade');
    });
    expect(within(listTile()).getByRole('link', { name: /Primeiro indoor do Cobalo/ })).toHaveAttribute('aria-current', 'page');
  });

  it('pins a diary, saying which one stops being pinned, and unpins it', async () => {
    const user = userEvent.setup();
    renderRoute(diaryPath(cobalo));
    const tile = await diaryTile('Primeiro indoor do Cobalo');
    const pin = within(tile).getByRole('button', { name: 'Fixar no início' });

    expect(pin).toHaveAttribute('aria-pressed', 'false');
    await user.click(pin);
    expect(await screen.findByText('Diário fixado no seu início. "Northern Lights no armário" deixou de estar fixado.')).toBeInTheDocument();
    expect(pin).toHaveAttribute('aria-pressed', 'true');
    await waitFor(() => {
      expect(within(listTile()).getByRole('link', { name: /Northern Lights no armário/ })).not.toHaveTextContent('Fixado');
    });

    await user.click(pin);
    expect(await screen.findByText('Diário desafixado do seu início.')).toBeInTheDocument();
    expect(pin).toHaveAttribute('aria-pressed', 'false');
    await user.click(pin);
    expect(await screen.findByText('Diário fixado no seu início.')).toBeInTheDocument();
  });

  it('tells a failed pin in the error toast', async () => {
    const user = userEvent.setup();
    useScenarios({ writes: 'rate-limited' });
    renderRoute(diaryPath(cobalo));
    const tile = await diaryTile('Primeiro indoor do Cobalo');

    await user.click(within(tile).getByRole('button', { name: 'Fixar no início' }));
    await waitFor(() => {
      expect(errorToastText()).toBe('Não foi possível concluir. Muitas ações seguidas. Aguarde um minuto e tente de novo.');
    });
  });

  it('lets an admin delete another member’s diary', async () => {
    const user = userEvent.setup();
    const { router } = renderRoute(diaryPath(cobalo), { session: 'admin' });
    const tile = await diaryTile('Primeiro indoor do Cobalo');

    await user.click(within(tile).getByRole('button', { name: 'Apagar diário' }));
    const dialog = screen.getByRole('dialog', { name: 'Apagar o diário "Primeiro indoor do Cobalo"?' });
    await user.click(within(dialog).getByRole('button', { name: 'Apagar diário' }));

    expect(await screen.findByText('Diário apagado.')).toBeInTheDocument();
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(diaryPath(northern));
    });
    expect(within(listTile()).queryByRole('link', { name: /Cobalo/ })).not.toBeInTheDocument();
  });

  it('loads the next page of the list as it scrolls down', async () => {
    vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver);
    resetMockDiaries('many');
    renderRoute('/diarios');
    await diaryTile('Northern Lights no armário');

    expect(within(listTile()).getAllByRole('link')).toHaveLength(20);
    expect(within(listTile()).getByRole('status')).toHaveTextContent('20 diários, role para ver mais');
    act(() => {
      FakeIntersectionObserver.reach();
    });
    await waitFor(() => {
      expect(within(listTile()).getAllByRole('link')).toHaveLength(40);
    });
    act(() => {
      FakeIntersectionObserver.reach();
    });
    await waitFor(() => {
      expect(within(listTile()).getAllByRole('link')).toHaveLength(46);
    });
    expect(within(listTile()).getByRole('status')).toHaveTextContent(/^46 diários$/);
  });

  it('loads older messages as the feed scrolls up', async () => {
    vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver);
    resetMockDiaries('default', 'many');
    renderRoute(diaryPath(northern));
    const tile = await diaryTile('Northern Lights no armário');
    const feed = within(tile).getByRole('region', { name: 'Mensagens' });

    expect(await within(feed).findByText('Mensagem 75 do diário.')).toBeInTheDocument();
    expect(within(feed).getByText('Role para cima para ver mensagens mais antigas')).toBeInTheDocument();
    expect(within(feed).queryByText('Mensagem 45 do diário.')).not.toBeInTheDocument();
    act(() => {
      FakeIntersectionObserver.reach();
    });
    expect(await within(feed).findByText('Mensagem 45 do diário.')).toBeInTheDocument();
    act(() => {
      FakeIntersectionObserver.reach();
    });
    expect(await within(feed).findByText('Mensagem 1 do diário.')).toBeInTheDocument();
    expect(within(feed).queryByText('Role para cima para ver mensagens mais antigas')).not.toBeInTheDocument();
  });
});

describe('the diaries page’s states', () => {
  it('shows an empty list, and no diary open', async () => {
    resetMockDiaries('empty');
    renderRoute('/diarios');

    expect(await screen.findByText('Nenhum diário ainda.')).toBeInTheDocument();
    const panel = screen.getByRole('region', { name: 'Diário' });
    expect(within(panel).getByText('Nenhum diário aberto.')).toBeInTheDocument();
    expect(document.title).toBe('Diários · OGLAB');
  });

  it('says the reader has no diaries yet under «Meus diários»', async () => {
    const user = userEvent.setup();
    resetMockDiaries('empty');
    renderRoute('/diarios');
    await screen.findByText('Nenhum diário ainda.');

    await user.click(within(listTile()).getByRole('button', { name: 'Meus diários' }));
    expect(await within(listTile()).findByText('Você ainda não tem diários.')).toBeInTheDocument();
  });

  it('keeps the list’s shape while it loads, fails and retries', async () => {
    const user = userEvent.setup();
    useScenarios({ diaries: 'error' });
    renderRoute('/diarios');

    expect(await screen.findByText('Carregando diários…')).toBeInTheDocument();
    // The states swap inside the body, which keeps its room; the heading and the search above it stay.
    const controls = () => {
      const copy = listTile().cloneNode(true);
      if (copy instanceof Element) {
        copy.lastElementChild?.remove();
      }
      return copy instanceof Element ? layoutShape(copy) : '';
    };
    const before = controls();
    expect(await within(listTile()).findByText('Não foi possível carregar os diários.')).toBeInTheDocument();
    expect(controls()).toBe(before);
    expect(before).toContain('INPUT');
    server.resetHandlers();
    await user.click(within(listTile()).getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByRole('region', { name: 'Northern Lights no armário' })).toBeInTheDocument();
  });

  it('says a diary is gone', async () => {
    renderRoute(diaryPath('00000000-0000-4000-8000-00000000ffff'));

    const panel = await screen.findByRole('region', { name: 'Diário' });
    expect(await within(panel).findByText('Este diário não existe mais ou você não tem acesso a ele.')).toBeInTheDocument();
  });

  it('retries a diary that failed to load', async () => {
    const user = userEvent.setup();
    useScenarios({ diaries: 'error' });
    renderRoute(diaryPath(northern));

    const panel = await screen.findByRole('region', { name: 'Diário' });
    expect(await within(panel).findByText('Não foi possível carregar o diário.')).toBeInTheDocument();
    server.resetHandlers();
    await user.click(within(panel).getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByRole('region', { name: 'Northern Lights no armário' })).toBeInTheDocument();
  });

  it('shows a diary without messages, and a feed that failed', async () => {
    const user = userEvent.setup();
    resetMockDiaries('default', 'empty');
    renderRoute(diaryPath(northern));
    const tile = await diaryTile('Northern Lights no armário');

    expect(await within(tile).findByText('Ainda não há mensagens.')).toBeInTheDocument();
    useScenarios({ messages: 'error' });
    await user.click(within(listTile()).getByRole('link', { name: /Primeiro indoor do Cobalo/ }));
    const other = await diaryTile('Primeiro indoor do Cobalo');
    expect(await within(other).findByText('Não foi possível carregar as mensagens.')).toBeInTheDocument();
    server.resetHandlers();
    await user.click(within(other).getByRole('button', { name: 'Tentar novamente' }));
    expect(await within(other).findByText('Ainda não há mensagens.')).toBeInTheDocument();
  });
});

describe('the diaries page on a phone', () => {
  it('shows the list alone, and a diary alone over the whole window with «Voltar a Diários»', async () => {
    const user = userEvent.setup();
    usePhone();
    const { router } = renderRoute('/diarios');

    expect(await screen.findByRole('link', { name: /Northern Lights no armário/ })).toBeInTheDocument();
    expect(within(listTile()).getAllByRole('link')).toHaveLength(6);
    expect(router.state.location.pathname).toBe('/diarios');
    expect(screen.queryByRole('region', { name: 'Diário' })).not.toBeInTheDocument();
    expect(within(listTile()).getAllByRole('link')[0]).not.toHaveAttribute('aria-current');

    await user.click(within(listTile()).getByRole('link', { name: /Northern Lights no armário/ }));
    const tile = await diaryTile('Northern Lights no armário');
    expect(screen.queryByRole('region', { name: 'Diários' })).not.toBeInTheDocument();
    // The diary holds the window: the shell's bars hide while it is open.
    expect(document.documentElement).toHaveAttribute('data-phone-full');
    expect(tile).toHaveClass('max-md:fixed', 'max-md:inset-0');
    // The strains sum up under the name, and a tap shows their chips.
    const summary = within(tile).getByRole('button', { name: /por @aninha/ });
    expect(summary).toHaveAttribute('aria-expanded', 'false');
    await user.click(summary);
    expect(summary).toHaveAttribute('aria-expanded', 'true');
    expect(within(tile).getByText('Só membros')).toBeVisible();
    await user.click(within(tile).getByRole('link', { name: 'Voltar a Diários' }));
    expect(router.state.location.pathname).toBe('/diarios');
    expect(document.documentElement).not.toHaveAttribute('data-phone-full');
  });

  it('keeps the back link while a diary loads or is gone', async () => {
    usePhone();
    renderRoute(diaryPath('00000000-0000-4000-8000-00000000ffff'));

    const panel = await screen.findByRole('region', { name: 'Carregando diário…' });
    expect(within(panel).getByRole('link', { name: 'Voltar a Diários' })).toBeInTheDocument();
    expect(await screen.findByText('Este diário não existe mais ou você não tem acesso a ele.')).toBeInTheDocument();
  });
});

describe('the text box', () => {
  it('sends with Enter, breaks a line with Shift+Enter, and keeps its shape', async () => {
    const user = userEvent.setup();
    const { tile } = await openNorthern();
    const box = within(tile).getByRole('textbox', { name: 'Mensagem' });
    const form = box.closest('form') ?? tile;
    const before = composerFrame(form);

    await user.type(box, 'Linha 1{Shift>}{Enter}{/Shift}Linha 2');
    expect(box).toHaveValue('Linha 1\nLinha 2');
    await user.keyboard('{Enter}');

    const feed = within(tile).getByRole('region', { name: 'Mensagens' });
    expect(await within(feed).findByText(/Linha 1\s+Linha 2/)).toBeInTheDocument();
    expect(box).toHaveValue('');
    expectComposerLine(form, before, '');
  });

  it('sizes the box with its borders and shows a scrollbar only past five lines', async () => {
    const user = userEvent.setup();
    const { tile } = await openNorthern();
    const box = within(tile).getByRole<HTMLTextAreaElement>('textbox', { name: 'Mensagem' });
    // jsdom lays nothing out: a 1 px border on each side, and a line of text per 24 px.
    vi.spyOn(box, 'offsetHeight', 'get').mockImplementation(() => box.clientHeight + 2);
    vi.spyOn(box, 'clientHeight', 'get').mockReturnValue(44);
    vi.spyOn(box, 'scrollHeight', 'get').mockImplementation(() => 20 + 24 * box.value.split('\n').length);

    await user.type(box, 'Uma linha');
    expect(box.style.height).toBe('46px');
    expect(box.style.overflowY).toBe('hidden');

    await user.type(box, '{Shift>}{Enter}{Enter}{Enter}{Enter}{Enter}{/Shift}');
    expect(box.style.height).toBe('132px');
    expect(box.style.overflowY).toBe('auto');
  });

  it('counts near the limit and refuses an empty or long message before any request', async () => {
    const user = userEvent.setup();
    const { tile } = await openNorthern();
    const box = within(tile).getByRole('textbox', { name: 'Mensagem' });
    const before = composerFrame(tile);
    expectComposerLine(tile, before, '');

    await user.click(within(tile).getByRole('button', { name: 'Enviar' }));
    expect(box).toHaveAccessibleDescription('Escreva a mensagem.');
    expect(box).toHaveAttribute('aria-invalid', 'true');
    expectComposerLine(tile, before, 'Escreva a mensagem.');

    await user.click(box);
    await user.paste('a'.repeat(3600));
    expect(box).toHaveAccessibleDescription('3.600 de 4.000 caracteres');
    expect(box).not.toHaveAttribute('aria-invalid');
    await user.paste('a'.repeat(401));
    expect(box).toHaveAccessibleDescription('4.001 de 4.000 caracteres, acima do limite');
    await user.keyboard('{Enter}');
    expect(box).toHaveAccessibleDescription('A mensagem pode ter até 4.000 caracteres.');
    expectComposerLine(tile, before, 'A mensagem pode ter até 4.000 caracteres.');
    await user.clear(box);
    expectComposerLine(tile, before, '');
  });

  it('shows a failed send under the box, keeping the text', async () => {
    const user = userEvent.setup();
    useScenarios({ writes: 'rate-limited' });
    const { tile } = await openNorthern();
    const box = within(tile).getByRole('textbox', { name: 'Mensagem' });
    const before = composerFrame(tile);

    await user.type(box, 'Oi{Enter}');
    await waitFor(() => {
      expect(box).toHaveAccessibleDescription('Muitas mensagens seguidas. Aguarde um minuto.');
    });
    expect(box).toHaveValue('Oi');
    expectComposerLine(tile, before, 'Muitas mensagens seguidas. Aguarde um minuto.');
  });
});

describe('«Novo diário» and `create-space`', () => {
  /** `GET /access/me` for a member whose Diários actions are `actions`. */
  function useMyActions(actions: readonly string[]) {
    server.use(
      http.get(myAccessPath, () =>
        HttpResponse.json({
          access: {
            ...meDefault.body.access,
            pages: meDefault.body.access.pages.map((page) => (page.id === 'diarios' ? { ...page, actions } : page)),
          },
        }),
      ),
    );
  }

  it('offers «Novo diário» to a member whose access allows `create-space`', async () => {
    renderRoute('/diarios');
    expect(await within(await screen.findByRole('region', { name: 'Diários' })).findByRole('button', { name: 'Novo diário' })).toBeVisible();
  });

  it('offers it to an admin', async () => {
    renderRoute('/diarios', { session: 'admin' });
    expect(await within(await screen.findByRole('region', { name: 'Diários' })).findByRole('button', { name: 'Novo diário' })).toBeInTheDocument();
  });

  it('shows no «Novo diário» to a member without `create-space`, nor invites to it', async () => {
    useMyActions(['view', 'participate']);
    resetMockDiaries('empty');
    renderRoute('/diarios');

    const tile = await screen.findByRole('region', { name: 'Diários' });
    expect(await within(tile).findByText('Os diários dos membros vão aparecer aqui.')).toBeInTheDocument();
    expect(within(tile).queryByText('Novo diário')).not.toBeInTheDocument();
  });

  it('keeps the button’s room, hidden, while the access is read, and shows none when it fails', async () => {
    const waiting: (() => void)[] = [];
    let held = true;
    server.use(
      http.get(myAccessPath, () =>
        held
          ? new Promise<Response>((resolve) => {
              waiting.push(() => {
                resolve(HttpResponse.json({ error: 'Service unavailable.' }, { status: 503 }));
              });
            })
          : HttpResponse.json({ error: 'Service unavailable.' }, { status: 503 }),
      ),
    );
    const answer = () => {
      held = false;
      for (const release of waiting.splice(0)) {
        release();
      }
    };
    renderRoute('/diarios');

    const tile = await screen.findByRole('region', { name: 'Diários' });
    const pending = within(tile).getByText('Novo diário').closest('button');
    expect(pending).toHaveAttribute('aria-hidden', 'true');
    expect(pending).toHaveAttribute('tabindex', '-1');
    expect(pending).toHaveClass('invisible');

    answer();
    await waitFor(() => {
      expect(within(tile).queryByText('Novo diário')).not.toBeInTheDocument();
    });
  });
});
