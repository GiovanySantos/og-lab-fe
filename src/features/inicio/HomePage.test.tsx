import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import rateLimited from '../../../contracts/home/v1/rate-limited.json';
import rulesPending from '../../../contracts/home/v1/rules.pending.json';
import unavailable from '../../../contracts/home/v1/unavailable.json';
import profileInvalid from '../../../contracts/profile/v1/invalid-input.json';
import discussionsForbidden from '../../../contracts/discussions/v1/forbidden.json';
import communityTab from '../../../contracts/community/v1/tab.default.json';
import { discussionPaths } from '../discussoes/api/discussionPaths';
import { communityPaths } from '../comunidade/api/communityPaths';
import { mockNotices, publishMockRules, removeMockNotice, resetMockHome } from '../../mocks/homeHandlers';
import { resetMockProfiles } from '../../mocks/profileHandlers';
import { fixtureResponse } from '../../mocks/sessionHandlers';
import { recordRequests } from '../../test/authMocks';
import { expectStableLayout, layoutShape } from '../../test/layoutStability';
import { renderRoute } from '../../test/renderRoute';
import { server } from '../../test/server';
import { homePaths } from './api/homeApi';

afterEach(() => {
  // Since 31.1, jsdom schedules animation frames with the global setTimeout. A frame asked for
  // under fake timers must run before they are dropped, or no frame ever runs again in this file.
  if (vi.isFakeTimers()) {
    vi.advanceTimersByTime(100);
  }
  vi.useRealTimers();
});

function tile(name: string): HTMLElement {
  return screen.getByRole('region', { name });
}

async function openNoticeDialog(user: ReturnType<typeof userEvent.setup>, title: string) {
  await user.click(await screen.findByRole('button', { name: title }));
  return screen.findByRole('dialog', { name: title });
}

describe('Início in mosaic', () => {
  it('greets by pronoun and shows the four tiles', async () => {
    renderRoute('/');

    expect(await screen.findByText('Seja bem-vinda, Ana!')).toBeInTheDocument();
    expect(screen.getByText('Bom te ver de novo por aqui.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Início' })).toHaveFocus();
    // Ana has «Folhas amarelando na 3ª semana de flora» pinned in the mock.
    expect(await within(tile('Feeds fixados')).findByRole('link', { name: /Folhas amarelando/ })).toBeInTheDocument();

    // And «Northern Lights no armário».
    expect(await screen.findByRole('link', { name: 'Diário fixado Northern Lights no armário' })).toBeInTheDocument();
    expect(document.title).toBe('Início · OGLAB');
  });

  it('greets with «bem-vinde» when no pronoun is chosen, waiting for the profile first', async () => {
    resetMockProfiles('new');
    renderRoute('/');

    expect(screen.getByText('Carregando a saudação…')).toBeInTheDocument();
    expect(await screen.findByText('Seja bem-vinde, Ana!')).toBeInTheDocument();
  });

  it('shows the 3 newest notices, each opening whole with its links in a new tab', async () => {
    const user = userEvent.setup();
    renderRoute('/');

    const board = tile('Mural de avisos');
    const items = await within(board).findAllByRole('listitem');
    expect(items).toHaveLength(3);
    expect(within(items[0] ?? board).getByRole('button')).toHaveAccessibleName('Aula ao vivo hoje às 20h');
    expect(within(board).queryByRole('button', { name: 'Enquete do próximo tema' })).not.toBeInTheDocument();
    // In the summary the link is plain text.
    expect(within(board).queryByRole('link')).not.toBeInTheDocument();

    const dialog = await openNoticeDialog(user, 'Aula ao vivo hoje às 20h');
    const link = within(dialog).getByRole('link', { name: /https:\/\/oglab\.app\.br\/academia/ });
    expect(link).toHaveAttribute('href', 'https://oglab.app.br/academia');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer nofollow ugc');
    expect(within(dialog).queryByRole('button', { name: 'Editar' })).not.toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Excluir' })).not.toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Fechar' }));
    expect(screen.getByRole('button', { name: 'Aula ao vivo hoje às 20h' })).toHaveFocus();
  });

  it('lists every valid notice in «Ver todos»', async () => {
    const user = userEvent.setup();
    renderRoute('/');

    await user.click(await screen.findByRole('button', { name: 'Ver todos' }));
    const list = screen.getByRole('dialog', { name: 'Mural de avisos' });

    expect(list).toHaveAccessibleDescription('4 avisos.');
    expect(within(list).getAllByRole('listitem')).toHaveLength(4);
    await user.click(within(list).getByRole('button', { name: 'Enquete do próximo tema' }));
    expect(screen.getByRole('dialog', { name: 'Enquete do próximo tema' })).toBeInTheDocument();
  });

  it('says so when there is no notice, with no «Ver todos»', async () => {
    resetMockHome('empty');
    renderRoute('/');

    expect(await screen.findByText('Nenhum aviso por enquanto.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ver todos' })).not.toBeInTheDocument();
  });

  it('shows a failed board with «Tentar novamente» while the other tiles render', async () => {
    const user = userEvent.setup();
    server.use(http.get(homePaths.notices, () => fixtureResponse(unavailable), { once: true }));
    renderRoute('/');

    expect(await screen.findByText('Não foi possível carregar os avisos.')).toBeInTheDocument();
    expect(screen.getByText('Seja bem-vinda, Ana!')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByRole('button', { name: 'Ver todos' })).toBeInTheDocument();
  });

  it('hides a notice whose 24 hours end while the page is open, without a new reading', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    const requests = recordRequests(homePaths.notices);
    renderRoute('/');

    await screen.findByRole('button', { name: 'Ver todos' });
    const oldest = mockNotices().find((notice) => notice.title === 'Enquete do próximo tema');
    expect(oldest).toBeDefined();

    const reads = requests.length;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(Date.parse(oldest?.expiresAt ?? '') - Date.now() + 1000);
    });
    fireEvent.click(screen.getByRole('button', { name: 'Ver todos' }));

    expect(screen.getByRole('dialog', { name: 'Mural de avisos' })).toHaveAccessibleDescription('3 avisos.');
    expect(requests.length).toBe(reads);
  });
});

describe('the notice board for admins', () => {
  it('publishes, edits and deletes a notice', async () => {
    const user = userEvent.setup();
    renderRoute('/', { session: 'admin' });

    await user.click(await screen.findByRole('button', { name: 'Novo aviso' }));
    let form = screen.getByRole('dialog', { name: 'Novo aviso' });
    expect(within(form).getByLabelText('Título')).toHaveFocus();

    // Checked before any request: both fields are required.
    await user.click(within(form).getByRole('button', { name: 'Publicar' }));
    expect(within(form).getByLabelText('Título')).toHaveAccessibleDescription(/Escreva um título\./);

    await user.type(within(form).getByLabelText('Título'), 'Encontro presencial');
    expect(within(form).getByLabelText('Título')).toHaveAccessibleDescription(/^19 de 80 caracteres/);
    await user.type(within(form).getByLabelText('Texto'), 'Detalhes em https://oglab.app.br/canais.');
    await user.click(within(form).getByRole('button', { name: 'Publicar' }));

    expect(await screen.findByText('Aviso publicado.')).toBeInTheDocument();
    const dialog = await openNoticeDialog(user, 'Encontro presencial');
    expect(within(dialog).getByRole('link')).toHaveAttribute('href', 'https://oglab.app.br/canais');

    await user.click(within(dialog).getByRole('button', { name: 'Editar' }));
    form = screen.getByRole('dialog', { name: 'Editar aviso' });
    await user.clear(within(form).getByLabelText('Título'));
    await user.type(within(form).getByLabelText('Título'), 'Encontro adiado');
    await user.click(within(form).getByRole('button', { name: 'Salvar' }));

    expect(await screen.findByRole('dialog', { name: 'Encontro adiado' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Excluir' }));
    const confirm = screen.getByRole('dialog', { name: 'Excluir este aviso?' });
    expect(within(confirm).getByRole('button', { name: 'Cancelar' })).toHaveFocus();
    await user.click(within(confirm).getByRole('button', { name: 'Excluir' }));

    expect(await screen.findByText('Aviso excluído.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Mural de avisos' })).toHaveFocus();
    expect(mockNotices().some((notice) => notice.title === 'Encontro adiado')).toBe(false);
  });

  it('says a notice expired or was deleted meanwhile, and reads the board again', async () => {
    const user = userEvent.setup();
    renderRoute('/', { session: 'admin' });

    const dialog = await openNoticeDialog(user, 'Aula ao vivo hoje às 20h');
    await user.click(within(dialog).getByRole('button', { name: 'Editar' }));
    const id = mockNotices().find((notice) => notice.title === 'Aula ao vivo hoje às 20h')?.id ?? '';
    removeMockNotice(id);
    await user.click(screen.getByRole('button', { name: 'Salvar' }));

    expect(await screen.findAllByText('Este aviso já expirou ou foi excluído.')).not.toHaveLength(0);
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Editar aviso' })).not.toBeInTheDocument();
    });
    expect(screen.getByRole('dialog', { name: 'Aviso' })).toHaveAccessibleDescription(
      'Este aviso já expirou ou foi excluído.',
    );
  });

  it('refuses a title over 80 characters before any request', async () => {
    const user = userEvent.setup();
    const requests = recordRequests(homePaths.notices);
    renderRoute('/', { session: 'admin' });

    await user.click(await screen.findByRole('button', { name: 'Novo aviso' }));
    const before = requests.length;
    await user.type(screen.getByLabelText('Título'), 'a'.repeat(81));
    await user.type(screen.getByLabelText('Texto'), 'Texto.');
    await user.click(screen.getByRole('button', { name: 'Publicar' }));

    expect(screen.getByLabelText('Título')).toHaveAccessibleDescription(
      '81 de 80 caracteres, acima do limite O título pode ter até 80 caracteres.',
    );
    expect(screen.getByLabelText('Título')).toHaveFocus();
    expect(requests.length).toBe(before);
  });
});

describe('the community rules', () => {
  it('shows the alert until the current version is accepted, then lets the member reread', async () => {
    const user = userEvent.setup();
    resetMockHome('default', 'pending');
    renderRoute('/');

    const button = await screen.findByRole('button', { name: 'Regras da comunidade' });
    await waitFor(() => {
      expect(button).toHaveAccessibleDescription(', aceite pendente');
    });

    await user.click(button);
    const dialog = screen.getByRole('dialog', { name: 'Regras da comunidade' });
    expect(within(dialog).getByRole('button', { name: 'Fechar' })).toHaveFocus();
    expect(within(dialog).getByText('Atualizadas em 10/12/2026')).toBeInTheDocument();
    expect(within(dialog).getByRole('link')).toHaveAttribute('href', 'https://oglab.app.br/canais');
    expect(within(dialog).queryByRole('button', { name: 'Editar regras' })).not.toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Li e aceito' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(await screen.findByText('Regras aceitas.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(button).toHaveFocus();
    expect(button).not.toHaveAccessibleDescription();

    await user.click(button);
    expect(screen.getByText('Você aceitou esta versão.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Li e aceito' })).not.toBeInTheDocument();
  });

  it('shows the new text when the rules changed while the member read them', async () => {
    const user = userEvent.setup();
    resetMockHome('default', 'pending');
    renderRoute('/');

    await user.click(await screen.findByRole('button', { name: 'Regras da comunidade' }));
    publishMockRules('Regra nova: seja gentil.');
    await user.click(screen.getByRole('button', { name: 'Li e aceito' }));

    expect(
      await screen.findByText('As regras mudaram enquanto você lia. Leia de novo antes de aceitar.'),
    ).toBeInTheDocument();
    expect(await screen.findByText('Regra nova: seja gentil.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Li e aceito' }));
    expect(await screen.findByText('Regras aceitas.')).toBeInTheDocument();
  });

  it('never blocks the app: a member who has not accepted keeps using it', async () => {
    resetMockHome('default', 'pending');
    renderRoute('/');

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Regras da comunidade' })).toHaveAccessibleDescription(', aceite pendente');
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ver todos' })).toBeEnabled();
  });

  it('shows the button with no alert while no version exists, and says the rules are not published', async () => {
    const user = userEvent.setup();
    resetMockHome('default', 'none');
    renderRoute('/');

    const button = await screen.findByRole('button', { name: 'Regras da comunidade' });
    expect(button).not.toHaveAccessibleDescription();
    await user.click(button);

    const dialog = screen.getByRole('dialog', { name: 'Regras da comunidade' });
    expect(dialog).toHaveAccessibleDescription('As regras ainda não foram publicadas.');
    expect(within(dialog).queryByRole('button', { name: 'Escrever regras' })).not.toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Li e aceito' })).not.toBeInTheDocument();
  });

  it('lets an admin publish a new version, which counts as the admin’s acceptance', async () => {
    const user = userEvent.setup();
    resetMockHome('default', 'none');
    renderRoute('/', { session: 'admin' });

    const button = await screen.findByRole('button', { name: 'Regras da comunidade' });
    expect(button).not.toHaveAccessibleDescription();
    await user.click(button);
    expect(screen.getByText('As regras ainda não foram publicadas.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Escrever regras' }));

    const form = screen.getByRole('dialog', { name: 'Escrever regras' });
    expect(form).toHaveAccessibleDescription('Salvar publica uma nova versão, e todos precisam aceitar de novo.');
    await user.type(within(form).getByLabelText('Texto'), 'Respeito acima de tudo.');
    await user.click(within(form).getByRole('button', { name: 'Salvar' }));

    expect(await screen.findByText('Respeito acima de tudo.')).toBeInTheDocument();
    expect(screen.getByText('Você aceitou esta versão.')).toBeInTheDocument();
    expect(screen.queryByText(/As regras mudaram/)).not.toBeInTheDocument();
  });

  it('tells an admin whose save met a newer version to check and save again', async () => {
    const user = userEvent.setup();
    renderRoute('/', { session: 'admin' });

    await user.click(await screen.findByRole('button', { name: 'Regras da comunidade' }));
    await user.click(screen.getByRole('button', { name: 'Editar regras' }));
    publishMockRules('Outra versão.');
    await user.type(screen.getByLabelText('Texto'), ' Mais uma.');
    await user.click(screen.getByRole('button', { name: 'Salvar' }));

    expect(
      await screen.findByText('As regras mudaram enquanto você editava. Confira o texto atual e salve de novo.'),
    ).toBeInTheDocument();
    expect(rulesPending.body.rules.version).toBe(2);
  });
});

describe('the nickname dialog of the first sign-in', () => {
  it('cannot be skipped, refuses a taken nickname and closes once one is saved', async () => {
    const user = userEvent.setup();
    resetMockProfiles('new');
    renderRoute('/');

    const dialog = await screen.findByRole('dialog', { name: 'Escolha seu @apelido' });
    const field = within(dialog).getByLabelText('Apelido');
    expect(field).toHaveFocus();
    expect(field).toHaveAccessibleDescription(
      'Seu @apelido é público. Ele aparece para todos os membros, nos seus diários, nas discussões e nas aulas ao vivo. Não use seu nome real nem dados que identifiquem você.',
    );
    expect(within(dialog).getAllByRole('button').map((button) => button.textContent)).toEqual(['Salvar']);

    // Escape does nothing, and a browser's own close opens it again.
    fireEvent.keyDown(dialog, { key: 'Escape' });
    fireEvent(dialog, new Event('cancel', { cancelable: true }));
    expect(dialog).toHaveAttribute('open');
    act(() => {
      if (dialog instanceof HTMLDialogElement) {
        dialog.close();
      }
    });
    expect(dialog).toHaveAttribute('open');

    await user.type(field, 'admin.ana');
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    expect(await within(dialog).findByText('Esse @apelido já está em uso.')).toBeInTheDocument();
    expect(field).toHaveFocus();

    await user.clear(field);
    await user.type(field, '@Ana.Grow');
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  it('checks the nickname rule before any request', async () => {
    const user = userEvent.setup();
    resetMockProfiles('new');
    const requests = recordRequests('/profile/identity');
    renderRoute('/');

    const dialog = await screen.findByRole('dialog', { name: 'Escolha seu @apelido' });
    await user.type(within(dialog).getByLabelText('Apelido'), 'ab');
    await user.keyboard('{Enter}');

    expect(within(dialog).getByLabelText('Apelido')).toHaveAccessibleDescription(
      /Use de 3 a 20 letras sem acento, números, _ ou ponto, começando por letra ou número\./,
    );
    expect(requests).toHaveLength(0);
  });

  it('asks an account without a name for its name too, and only for what is missing', async () => {
    const user = userEvent.setup();
    resetMockProfiles('unnamed');
    const requests = recordRequests('/profile/identity');
    renderRoute('/');

    const dialog = await screen.findByRole('dialog', { name: 'Seu nome e seu @apelido' });
    const name = within(dialog).getByLabelText('Nome · só membros veem');
    expect(name).toHaveFocus();
    // Nothing typed: the name is required, 1 to 64 characters.
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    expect(name).toHaveAccessibleDescription('Escreva seu nome.');

    await user.type(name, 'a'.repeat(65));
    await user.type(within(dialog).getByLabelText('Apelido'), 'ana.grow');
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    expect(name).toHaveAccessibleDescription('O nome pode ter até 64 caracteres.');
    expect(requests).toHaveLength(0);

    await user.clear(name);
    await user.type(name, 'Ana Souza');
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    await expect(requests[0]?.json()).resolves.toEqual({ displayName: 'Ana Souza', nickname: 'ana.grow' });
    expect(screen.getByText('Seja bem-vinde, Ana!')).toBeInTheDocument();
  });

  it('shows one general message when the server refuses the input', async () => {
    const user = userEvent.setup();
    resetMockProfiles('new');
    server.use(http.put('/profile/identity', () => fixtureResponse(profileInvalid)));
    renderRoute('/');

    const dialog = await screen.findByRole('dialog', { name: 'Escolha seu @apelido' });
    await user.type(within(dialog).getByLabelText('Apelido'), 'ana.grow');
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));

    expect(await within(dialog).findByText('Não foi possível salvar. Confira os campos.')).toBeInTheDocument();
  });

  it('stands over every signed-in page, not only Início', async () => {
    resetMockProfiles('new');
    renderRoute('/gestao', { session: 'admin' });

    expect(await screen.findByRole('dialog', { name: 'Escolha seu @apelido' })).toBeInTheDocument();
  });
});

// design-system.md, «Layout stability»: a status, an error, or a reading that arrives, is empty
// or fails never changes a tile's or a dialog's height.
describe('Início keeps every tile and dialog the same size', () => {
  it('when the board loads, is empty or fails: its body keeps the room of three notices on a phone and fills the board from md', async () => {
    resetMockHome('empty');
    renderRoute('/');
    const board = tile('Mural de avisos');
    const loading = board.querySelector('[data-reserved]')?.nextElementSibling;

    expect(within(board).getByText('Carregando avisos…')).toBeInTheDocument();
    expect(loading?.className).toMatch(/max-md:min-h-\[var\(--notices-body\)\]/);
    expect(loading).toHaveClass('md:flex-1');
    expect(await within(board).findByText('Nenhum aviso por enquanto.')).toBeInTheDocument();
    expect(board.querySelector('[data-reserved]')?.nextElementSibling).toBe(loading);
  });

  it('when a notice is published or deleted, and when «Regras aceitas.» shows', async () => {
    const user = userEvent.setup();
    resetMockHome('default', 'pending');
    renderRoute('/', { session: 'admin' });
    const board = tile('Mural de avisos');
    await within(board).findAllByRole('listitem');
    const boardShape = layoutShape(board);
    const greeting = tile('Saudação');
    await within(greeting).findByText(/Seja bem-vindo/);
    const greetingShape = layoutShape(greeting);

    await user.click(within(board).getByRole('button', { name: 'Novo aviso' }));
    const form = screen.getByRole('dialog', { name: 'Novo aviso' });
    await user.type(within(form).getByLabelText('Título'), 'Encontro');
    await user.type(within(form).getByLabelText('Texto'), 'Detalhes.');
    await user.click(within(form).getByRole('button', { name: 'Publicar' }));
    await within(board).findByText('Aviso publicado.');
    expectStableLayout(board, boardShape);

    await user.click(screen.getByRole('button', { name: 'Regras da comunidade' }));
    await user.click(screen.getByRole('button', { name: 'Li e aceito' }));
    await within(greeting).findByText('Regras aceitas.');
    expectStableLayout(greeting, greetingShape);
  });

  it('when the notice form shows its fields’ errors and the request’s', async () => {
    const user = userEvent.setup();
    server.use(http.post(homePaths.notices, () => fixtureResponse(unavailable)));
    renderRoute('/', { session: 'admin' });

    await user.click(await screen.findByRole('button', { name: 'Novo aviso' }));
    const form = screen.getByRole('dialog', { name: 'Novo aviso' });
    const shape = layoutShape(form);

    await user.click(within(form).getByRole('button', { name: 'Publicar' }));
    expect(within(form).getByLabelText('Texto')).toHaveAccessibleDescription(/Escreva o texto\.$/);
    expectStableLayout(form, shape);

    await user.type(within(form).getByLabelText('Título'), 'Encontro');
    await user.type(within(form).getByLabelText('Texto'), 'Detalhes.');
    await user.click(within(form).getByRole('button', { name: 'Publicar' }));
    await within(form).findByText('Não foi possível concluir agora. Tente de novo em instantes.', {}, { timeout: 5000 });
    expectStableLayout(form, shape);
  });

  it('when a deletion fails', async () => {
    const user = userEvent.setup();
    server.use(http.delete(`${homePaths.notices}/:id`, () => fixtureResponse(rateLimited)));
    renderRoute('/', { session: 'admin' });

    const dialog = await openNoticeDialog(user, 'Aula ao vivo hoje às 20h');
    await user.click(within(dialog).getByRole('button', { name: 'Excluir' }));
    const confirm = screen.getByRole('dialog', { name: 'Excluir este aviso?' });
    const shape = layoutShape(confirm);
    await user.click(within(confirm).getByRole('button', { name: 'Excluir' }));

    await within(confirm).findByText('Muitas ações seguidas. Aguarde um minuto e tente de novo.');
    expectStableLayout(confirm, shape);
  });

  it('when the rules’ acceptance fails', async () => {
    const user = userEvent.setup();
    resetMockHome('default', 'pending');
    server.use(http.post(homePaths.acceptRules, () => fixtureResponse(unavailable)));
    renderRoute('/');

    await user.click(await screen.findByRole('button', { name: 'Regras da comunidade' }));
    const dialog = screen.getByRole('dialog', { name: 'Regras da comunidade' });
    await within(dialog).findByRole('button', { name: 'Li e aceito' });
    const shape = layoutShape(dialog);
    await user.click(within(dialog).getByRole('button', { name: 'Li e aceito' }));

    await within(dialog).findByText(/Não foi possível registrar o aceite agora/, {}, { timeout: 5000 });
    expectStableLayout(dialog, shape);
  });

  it('when the nickname dialog shows its errors', async () => {
    const user = userEvent.setup();
    resetMockProfiles('unnamed');
    server.use(http.put('/profile/identity', () => fixtureResponse(profileInvalid)));
    renderRoute('/');

    const dialog = await screen.findByRole('dialog', { name: /apelido/ });
    const shape = layoutShape(dialog);
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    expect(within(dialog).getByLabelText('Nome · só membros veem')).toHaveAccessibleDescription('Escreva seu nome.');
    expectStableLayout(dialog, shape);

    await user.type(within(dialog).getByLabelText('Nome · só membros veem'), 'Ana');
    await user.type(within(dialog).getByLabelText('Apelido'), 'ana.grow');
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    await within(dialog).findByText('Não foi possível salvar. Confira os campos.');
    expectStableLayout(dialog, shape);
  });
});

describe('Início, «Feeds fixados»', () => {
  it('links each pinned discussion, then each pinned tab, with its area, title and place, and the dot when it has news', async () => {
    // Ana has «Folhas amarelando na 3ª semana de flora» and «Boteco» pinned in the mocks.
    renderRoute('/');
    const feeds = await within(tile('Feeds fixados')).findByRole('list', { name: 'Feeds fixados' });
    const links = await within(feeds).findAllByRole('link');

    expect(links).toHaveLength(2);
    expect(links[0]).toHaveTextContent('Discussões · Folhas amarelando na 3ª semana de flora · Dúvidas');
    expect(links[0]).toHaveAttribute('href', '/discussoes/d/5d1a7c3e-2b4f-4a6d-8e9f-0a1b2c3d4e51');
    expect(links[1]).toHaveTextContent(/^Comunidade · Boteco · Boteco do OG$/);
    expect(links[1]).toHaveAttribute('href', '/comunidade/boteco');
  });

  it('shows the gold dot of a pinned tab with news', async () => {
    server.use(
      http.get(discussionPaths.pinned, () => Response.json({ discussions: [] })),
      http.get(communityPaths.pinned, () => Response.json({ tabs: [{ ...communityTab.body.tab, pinned: true }] })),
    );
    renderRoute('/');
    const link = await within(tile('Feeds fixados')).findByRole('link', { name: /Encontros e eventos/ });

    expect(link).toHaveTextContent('Comunidade · Encontros e eventos · Comunidade OG, tem novidade');
  });

  it('reads «Nenhum feed fixado.» with nothing pinned', async () => {
    server.use(
      http.get(discussionPaths.pinned, () => Response.json({ discussions: [] })),
      http.get(communityPaths.pinned, () => Response.json({ tabs: [] })),
    );
    renderRoute('/');
    expect(await within(tile('Feeds fixados')).findByText('Nenhum feed fixado.')).toBeInTheDocument();
  });

  it('reads «Nenhum feed fixado.» for an account Discussões is closed to and with no tab pinned', async () => {
    server.use(
      http.get(discussionPaths.pinned, () => fixtureResponse(discussionsForbidden)),
      http.get(communityPaths.pinned, () => Response.json({ tabs: [] })),
    );
    renderRoute('/');
    expect(await within(tile('Feeds fixados')).findByText('Nenhum feed fixado.')).toBeInTheDocument();
  });

  it('says when the pinned feeds failed, and reads them again', async () => {
    const user = userEvent.setup();
    server.use(http.get(discussionPaths.pinned, () => Response.json({ error: 'Service unavailable.' }, { status: 503 })));
    renderRoute('/');

    const feeds = tile('Feeds fixados');
    expect(within(feeds).getByText('Carregando os feeds fixados…')).toBeInTheDocument();
    expect(await within(feeds).findByText('Não foi possível carregar os feeds fixados.')).toBeInTheDocument();
    server.resetHandlers();
    await user.click(within(feeds).getByRole('button', { name: 'Tentar novamente' }));
    expect(await within(feeds).findByRole('link', { name: /Folhas amarelando/ })).toBeInTheDocument();
  });

  it('says when the pinned tabs failed, and reads them again', async () => {
    const user = userEvent.setup();
    server.use(http.get(communityPaths.pinned, () => Response.json({ error: 'Service unavailable.' }, { status: 503 })));
    renderRoute('/');

    const feeds = tile('Feeds fixados');
    expect(await within(feeds).findByText('Não foi possível carregar os feeds fixados.')).toBeInTheDocument();
    server.resetHandlers();
    await user.click(within(feeds).getByRole('button', { name: 'Tentar novamente' }));
    expect(await within(feeds).findByRole('link', { name: /Boteco/ })).toBeInTheDocument();
  });
});
