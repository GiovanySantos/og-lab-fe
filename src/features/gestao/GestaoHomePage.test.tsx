import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import unavailable from '../../../contracts/admin/v1/unavailable.json';
import forbidden from '../../../contracts/diaries/v1/forbidden.json';
import { academiaReleased } from '../../app/academiaRelease';
import { buttonClasses } from '../../components/buttonClasses';
import { type ReportsScenario, diariesHandlers, mockMessageExists, resetMockDiaries } from '../../mocks/diariesHandlers';
import { mockAccounts, mockLiveClasses, mockRoles } from '../../mocks/mockDirectory';
import { fixtureResponse } from '../../mocks/sessionHandlers';
import { gate, recordRequests } from '../../test/authMocks';
import { renderRoute } from '../../test/renderRoute';
import { server } from '../../test/server';
import { adminPaths } from './api/adminApi';
// Loaded up front, so the route's lazy import resolves at once.
import './GestaoHomePage';

vi.mock('../../app/academiaRelease', async (original) => ({
  ...(await original<typeof import('../../app/academiaRelease')>()),
  academiaReleased: vi.fn(() => true),
}));

afterEach(() => {
  vi.mocked(academiaReleased).mockReturnValue(true);
});

const turmaId = '5c8e2f47-1a3b-4d6e-9f80-7b1c2d3e4f50';
const mentoriaId = 'a7d3e9b1-4c2f-4a8e-b5d6-0e1f2a3b4c5d';
/** @stoned's message in «Zion: solo vivo», the newest reported. */
const stonedMessage = '00000000-0000-4000-8000-0000000000e6';

const tile = (name: string) => screen.getByRole('region', { name });
const peopleList = () => screen.getByRole('list', { name: 'Contas' });

async function openPanel(path = '/gestao') {
  const user = userEvent.setup();
  const rendered = renderRoute(path, { session: 'admin' });
  await within(await screen.findByRole('list', { name: 'Contas' })).findByRole('button', { name: /^Ana Souza/ });
  await within(tile('Aulas ao vivo')).findByRole('button', { name: 'Acesso às aulas ao vivo' });
  await within(tile('Denúncias')).findByRole('list', { name: 'Mensagens denunciadas' });
  return { ...rendered, user };
}

function useReports(reports: ReportsScenario) {
  server.use(...diariesHandlers({ diaries: 'default', reports }));
}

function addAccounts(count: number) {
  for (let index = 0; index < count; index += 1) {
    const number = String(index).padStart(2, '0');
    mockAccounts().push({
      id: `00000000-0000-4000-8000-0000000000${number}`,
      email: `pessoa${number}@example.com`,
      displayName: `Zeca ${number}`,
      status: 'active',
      mustChangePassword: false,
      passwordSet: true,
      roleIds: [],
      createdAt: '2026-11-20T12:00:00.000Z',
    });
  }
}

describe('/gestao: the way to the agenda', () => {
  it('is in «Aulas ao vivo», only where the Academia OG is released', async () => {
    await openPanel();
    expect(within(tile('Aulas ao vivo')).getByRole('link', { name: 'Agenda' })).toHaveAttribute(
      'href',
      '/academia/agenda',
    );
    cleanup();

    vi.mocked(academiaReleased).mockReturnValue(false);
    await openPanel();
    expect(within(tile('Aulas ao vivo')).queryByRole('link', { name: 'Agenda' })).not.toBeInTheDocument();
  });
});

describe('/gestao: the panel', () => {
  it('has the h1 «Gestão» for screen readers only, and the five tiles', async () => {
    await openPanel();

    const title = screen.getByRole('heading', { level: 1, name: 'Gestão' });
    expect(title).toHaveClass('sr-only');
    await waitFor(() => {
      expect(title).toHaveFocus();
    });
    expect(document.title).toBe('Gestão · OGLAB');
    expect(screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)).toEqual([
      'Pessoas',
      'Denúncias',
      'Cargos',
      'Cursos',
      'Aulas ao vivo',
    ]);
    expect(screen.queryByRole('navigation', { name: 'Gestão' })).not.toBeInTheDocument();
  });

  it('renders the not-found page for a non-admin', async () => {
    renderRoute('/gestao');

    expect(await screen.findByRole('heading', { level: 1, name: 'Página não encontrada' })).toBeInTheDocument();
  });

  it('leads the old «Cargos» and «Acesso às aulas ao vivo» addresses to the panel', async () => {
    const { router } = renderRoute('/gestao/cargos', { session: 'admin' });

    await screen.findByRole('heading', { level: 1, name: 'Gestão' });
    expect(router.state.location.pathname).toBe('/gestao');

    await router.navigate('/gestao/aulas-ao-vivo');
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/gestao');
    });
  });

  it('reads the five lists, and nothing else of /admin', async () => {
    const seen: string[] = [];
    server.use(
      http.all('/admin/*', ({ request }) => {
        seen.push(`${request.method} ${new URL(request.url).pathname}`);
      }),
    );
    await openPanel();

    expect([...new Set(seen)].sort()).toEqual([
      'GET /admin/accounts',
      'GET /admin/courses',
      'GET /admin/live-classes',
      'GET /admin/reports',
      'GET /admin/roles',
    ]);
  });
});

describe('/gestao: «Pessoas»', () => {
  it('lists the accounts with their count, and «Ver todas» leads to «Pessoas» with the search', async () => {
    const { user, router } = await openPanel();
    const people = tile('Pessoas');

    expect(within(people).getByText('4 contas.')).toHaveAttribute('role', 'status');
    expect(within(peopleList()).getAllByRole('button')).toHaveLength(4);
    expect(within(people).queryByRole('navigation', { name: 'Páginas de contas' })).not.toBeInTheDocument();

    const search = within(people).getByRole('searchbox', { name: 'Buscar pessoas' });
    expect(search).toHaveAttribute('placeholder', 'Nome ou e-mail');
    await user.type(search, 'ana{Enter}');

    expect(await within(people).findByText('1 conta para «ana».')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/gestao');
    expect(router.state.location.search).toBe('?busca=ana');
    expect(within(people).getByRole('link', { name: 'Ver todas' })).toHaveAttribute('href', '/gestao/pessoas?busca=ana');

    await user.click(within(people).getByRole('link', { name: 'Limpar busca' }));
    expect(await within(people).findByText('4 contas.')).toBeInTheDocument();
  });

  it('pages in the panel\'s address, with focus on the tile\'s heading after a page change', async () => {
    addAccounts(30);
    const { user, router } = await openPanel();
    const people = tile('Pessoas');

    expect(within(people).getByText('Página 1 de 2')).toBeInTheDocument();
    await user.click(within(people).getByRole('link', { name: 'Próxima' }));

    expect(await within(people).findByText('Página 2 de 2')).toBeInTheDocument();
    expect(router.state.location.search).toBe('?pagina=2');
    await waitFor(() => {
      expect(within(people).getByRole('heading', { level: 2, name: 'Pessoas' })).toHaveFocus();
    });
  });

  it('creates a person from the tile, with a toast and focus back on «Nova pessoa»', async () => {
    const { user } = await openPanel();

    await user.click(within(tile('Pessoas')).getByRole('button', { name: 'Nova pessoa' }));
    const form = screen.getByRole('dialog', { name: 'Nova pessoa' });
    await user.type(within(form).getByRole('textbox', { name: 'Nome' }), 'Elisa Prado');
    await user.type(within(form).getByRole('textbox', { name: 'E-mail' }), 'elisa.prado@example.com');
    await user.click(within(form).getByRole('button', { name: 'Enviar convite' }));

    expect(await screen.findByText('Conta de Elisa Prado criada. Convite enviado para elisa.prado@example.com.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(within(tile('Pessoas')).getByRole('button', { name: 'Nova pessoa' })).toHaveFocus();
    expect(await within(peopleList()).findByRole('button', { name: /^Elisa Prado/ })).toBeInTheDocument();
  });

  it('opens a person\'s record, 720 px wide, and saves the name and the roles in one go', async () => {
    const { user } = await openPanel();
    const writes = recordRequests(`${adminPaths.accounts}/*`);

    await user.click(within(peopleList()).getByRole('button', { name: /^Ana Souza/ }));
    const record = screen.getByRole('dialog', { name: 'Ana Souza' });
    expect(record).toHaveClass('max-w-[45rem]');
    const name = within(record).getByRole('textbox', { name: 'Nome' });
    await user.clear(name);
    await user.type(name, 'Ana Lima');
    await user.click(within(record).getByRole('checkbox', { name: 'Mentoria' }));
    await user.click(within(record).getByRole('button', { name: 'Salvar alterações' }));

    expect(await screen.findByText('Alterações de Ana Lima salvas.')).toBeInTheDocument();
    expect(writes.map((request) => request.method)).toEqual(['PATCH', 'PUT']);
    const ana = mockAccounts().find((account) => account.email === 'ana.souza@example.com');
    expect(ana?.displayName).toBe('Ana Lima');
    expect(ana?.roleIds).toEqual([mentoriaId, turmaId].sort());
  });

  it('closes the record with no request when nothing changed', async () => {
    const { user } = await openPanel();
    const writes = recordRequests(`${adminPaths.accounts}/:id/*`);

    await user.click(within(peopleList()).getByRole('button', { name: /^Ana Souza/ }));
    await user.click(within(screen.getByRole('dialog', { name: 'Ana Souza' })).getByRole('button', { name: 'Salvar alterações' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(writes).toEqual([]);
  });

  it('keeps the record open with the server\'s refusal of a rename', async () => {
    const { user } = await openPanel();
    server.use(http.patch(`${adminPaths.accounts}/:id`, () => fixtureResponse(unavailable)));

    await user.click(within(peopleList()).getByRole('button', { name: /^Ana Souza/ }));
    const record = screen.getByRole('dialog', { name: 'Ana Souza' });
    const name = within(record).getByRole('textbox', { name: 'Nome' });
    await user.clear(name);
    await user.type(name, 'Ana Lima');
    await user.click(within(record).getByRole('button', { name: 'Salvar alterações' }));

    expect(await within(record).findByText('Não foi possível concluir agora. Tente de novo em instantes.')).toBeInTheDocument();
  });

  it('says when the class list is not there yet in a person\'s record', async () => {
    const user = userEvent.setup();
    server.use(http.get(adminPaths.liveClasses, () => fixtureResponse(unavailable)));
    renderRoute('/gestao', { session: 'admin' });

    await user.click(await within(await screen.findByRole('list', { name: 'Contas' })).findByRole('button', { name: /^Ana Souza/ }));

    expect(within(screen.getByRole('dialog', { name: 'Ana Souza' })).getByText('As aulas ao vivo não foram carregadas.')).toBeInTheDocument();
  });

  it('says when a person sees no class', async () => {
    mockLiveClasses().splice(0, mockLiveClasses().length);
    const { user } = await openPanelWithoutClasses();

    await user.click(within(peopleList()).getByRole('button', { name: /^Ana Souza/ }));

    expect(
      within(screen.getByRole('dialog', { name: 'Ana Souza' })).getByText('Nenhuma aula ao vivo agendada para esta pessoa.'),
    ).toBeInTheDocument();
  });

  it('shows a failed read with «Tentar novamente», focus on the tile\'s heading meanwhile', async () => {
    const user = userEvent.setup();
    const held = gate();
    let reads = 0;
    server.use(
      http.get(adminPaths.accounts, async () => {
        reads += 1;
        if (reads === 1) {
          return fixtureResponse(unavailable);
        }
        await held.opened;
        return undefined;
      }),
    );
    renderRoute('/gestao', { session: 'admin' });

    await user.click(await within(await screen.findByRole('region', { name: 'Pessoas' })).findByRole('button', { name: 'Tentar novamente' }));

    expect(within(tile('Pessoas')).getByRole('heading', { level: 2, name: 'Pessoas' })).toHaveFocus();
    held.open();
    expect(await within(tile('Pessoas')).findByRole('button', { name: /^Ana Souza/ })).toBeInTheDocument();
  });

  it('reads the roles again from the people tile when they failed', async () => {
    const user = userEvent.setup();
    let reads = 0;
    server.use(
      http.get(adminPaths.roles, () => {
        reads += 1;
        return reads === 1 ? fixtureResponse(unavailable) : undefined;
      }),
    );
    renderRoute('/gestao', { session: 'admin' });

    const people = await screen.findByRole('region', { name: 'Pessoas' });
    expect(await within(people).findByText('Não foi possível carregar os cargos.')).toBeInTheDocument();
    await user.click(within(people).getByRole('button', { name: 'Tentar novamente' }));

    expect(await within(tile('Pessoas')).findByRole('button', { name: /^Ana Souza/ })).toBeInTheDocument();
  });
});

async function openPanelWithoutClasses() {
  const user = userEvent.setup();
  const rendered = renderRoute('/gestao', { session: 'admin' });
  await within(await screen.findByRole('list', { name: 'Contas' })).findByRole('button', { name: /^Ana Souza/ });
  await within(tile('Aulas ao vivo')).findByText('Nenhuma aula ao vivo agendada.');
  return { ...rendered, user };
}

describe('/gestao: «Cargos»', () => {
  it('shows a chip per role with its number of people', async () => {
    await openPanel();

    const chips = within(within(tile('Cargos')).getByRole('list', { name: 'Cargos' })).getAllByRole('button');
    expect(chips.map((chip) => chip.textContent)).toEqual(['admin1 pessoa', 'Mentoria0 pessoas', 'Turma 20261 pessoa']);
  });

  it('shows the system role\'s numbers with no action', async () => {
    const { user } = await openPanel();

    await user.click(within(tile('Cargos')).getByRole('button', { name: /^admin/ }));
    const dialog = screen.getByRole('dialog', { name: 'Cargo admin' });
    expect(dialog).toHaveAccessibleDescription(/Cargo do sistema/);
    expect(within(dialog).getByRole('button', { name: 'Fechar' })).toHaveFocus();
    expect(within(dialog).queryByRole('textbox')).not.toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Fechar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('opens a role with its people and classes, and renames it', async () => {
    const { user } = await openPanel();

    await user.click(within(tile('Cargos')).getByRole('button', { name: /^Turma 2026/ }));
    const dialog = screen.getByRole('dialog', { name: 'Cargo Turma 2026' });
    expect(dialog).toHaveAccessibleDescription(
      '1 pessoa tem este cargo. 2 aulas ao vivo usam este cargo: História e cultura, Genética e pesquisa.',
    );
    const field = within(dialog).getByRole('textbox', { name: 'Nome do cargo' });
    expect(field).toHaveFocus();
    await user.clear(field);
    await user.type(field, 'Turma 2027');
    await user.click(within(dialog).getByRole('button', { name: 'Salvar nome' }));

    expect(await screen.findByText('Cargo renomeado: Turma 2027.')).toBeInTheDocument();
    expect(await within(tile('Cargos')).findByRole('button', { name: /^Turma 2027/ })).toBeInTheDocument();
  });

  it('closes a role with no request when the name did not change, and checks the name first', async () => {
    const { user } = await openPanel();
    const writes = recordRequests(`${adminPaths.roles}/:id`);

    await user.click(within(tile('Cargos')).getByRole('button', { name: /^Mentoria/ }));
    let dialog = screen.getByRole('dialog', { name: 'Cargo Mentoria' });
    expect(dialog).toHaveAccessibleDescription('Nenhuma pessoa tem este cargo. 1 aula ao vivo usa este cargo: Genética e pesquisa.');
    const field = within(dialog).getByRole('textbox', { name: 'Nome do cargo' });
    await user.clear(field);
    await user.click(within(dialog).getByRole('button', { name: 'Salvar nome' }));
    expect(field).toHaveAccessibleDescription(/Informe o nome do cargo\./);

    await user.type(field, 'Mentoria');
    await user.click(within(dialog).getByRole('button', { name: 'Salvar nome' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(writes).toEqual([]);

    await user.click(within(tile('Cargos')).getByRole('button', { name: /^Mentoria/ }));
    dialog = screen.getByRole('dialog', { name: 'Cargo Mentoria' });
    expect(within(dialog).getByRole('button', { name: 'Excluir cargo' }).className).toContain(buttonClasses('danger'));
  });

  it('creates a role with «Novo cargo», refusing a name already taken', async () => {
    const { user } = await openPanel();

    await user.click(within(tile('Cargos')).getByRole('button', { name: 'Novo cargo' }));
    const dialog = screen.getByRole('dialog', { name: 'Novo cargo' });
    expect(within(dialog).queryByRole('button', { name: 'Excluir cargo' })).not.toBeInTheDocument();
    const field = within(dialog).getByRole('textbox', { name: 'Nome do cargo' });
    await user.type(field, 'mentoria');
    await user.click(within(dialog).getByRole('button', { name: 'Criar cargo' }));
    expect(await within(dialog).findByText('Já existe um cargo com este nome.')).toBeInTheDocument();

    await user.clear(field);
    await user.type(field, 'Convidados');
    await user.click(within(dialog).getByRole('button', { name: 'Criar cargo' }));

    expect(await screen.findByText('Cargo Convidados criado.')).toBeInTheDocument();
    expect(await within(tile('Cargos')).findByRole('button', { name: /^Convidados/ })).toBeInTheDocument();
  });

  it('deletes a role after a confirmation over the role, with focus on «Novo cargo»', async () => {
    const { user } = await openPanel();

    await user.click(within(tile('Cargos')).getByRole('button', { name: /^Mentoria/ }));
    await user.click(within(screen.getByRole('dialog', { name: 'Cargo Mentoria' })).getByRole('button', { name: 'Excluir cargo' }));
    const confirm = screen.getByRole('dialog', { name: 'Excluir o cargo Mentoria?' });
    expect(confirm).toHaveAccessibleDescription('Nenhuma pessoa perde este cargo e 1 aula ao vivo deixa de exigi-lo.');

    await user.click(within(confirm).getByRole('button', { name: 'Cancelar' }));
    expect(screen.getByRole('dialog', { name: 'Cargo Mentoria' })).toBeInTheDocument();
    await user.click(within(screen.getByRole('dialog', { name: 'Cargo Mentoria' })).getByRole('button', { name: 'Excluir cargo' }));
    await user.click(within(screen.getByRole('dialog', { name: 'Excluir o cargo Mentoria?' })).getByRole('button', { name: 'Excluir' }));

    expect(await screen.findByText('Cargo Mentoria excluído.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() => {
      expect(within(tile('Cargos')).getByRole('button', { name: 'Novo cargo' })).toHaveFocus();
    });
    expect(mockRoles().some((role) => role.id === mentoriaId)).toBe(false);
  });

  it('refuses a deletion that would open a class (M6) and leads to «Acesso às aulas ao vivo»', async () => {
    const { user } = await openPanel();
    const deletes = recordRequests(`${adminPaths.roles}/:id`);

    await user.click(within(tile('Cargos')).getByRole('button', { name: /^Turma 2026/ }));
    await user.click(within(screen.getByRole('dialog', { name: 'Cargo Turma 2026' })).getByRole('button', { name: 'Excluir cargo' }));
    const refusal = screen.getByRole('dialog', { name: 'Não dá para excluir «Turma 2026» agora' });
    expect(within(refusal).getByText('História e cultura')).toBeInTheDocument();
    expect(within(refusal).getByRole('button', { name: 'Fechar' })).toHaveFocus();
    expect(deletes).toEqual([]);

    await user.click(within(refusal).getByRole('button', { name: 'Editar acesso das aulas' }));

    expect(screen.getByRole('dialog', { name: 'Acesso às aulas ao vivo' })).toBeInTheDocument();
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
  });
});

describe('/gestao: what the server refuses', () => {
  /** Another admin leaves «Genética e pesquisa» with «Mentoria» alone, after the panel read the classes. */
  function guardGeneticsWithMentoria() {
    const genetics = mockLiveClasses().find((liveClass) => liveClass.title === 'Genética e pesquisa');
    if (genetics !== undefined) {
      genetics.roleIds = [mentoriaId];
    }
  }

  it('shows the server\'s refusal of a deletion, naming the class once the list is read again', async () => {
    const { user } = await openPanel();
    guardGeneticsWithMentoria();

    await user.click(within(tile('Cargos')).getByRole('button', { name: /^Mentoria/ }));
    await user.click(within(screen.getByRole('dialog', { name: 'Cargo Mentoria' })).getByRole('button', { name: 'Excluir cargo' }));
    await user.click(within(screen.getByRole('dialog', { name: 'Excluir o cargo Mentoria?' })).getByRole('button', { name: 'Excluir' }));

    const refusal = await screen.findByRole('dialog', { name: 'Não dá para excluir «Mentoria» agora' });
    expect(await within(refusal).findByText('Genética e pesquisa')).toBeInTheDocument();
    await user.click(within(refusal).getByRole('button', { name: 'Fechar' }));
    expect(screen.getByRole('dialog', { name: 'Cargo Mentoria' })).toBeInTheDocument();
  });

  it('words that refusal neutrally while the classes are not there', async () => {
    const user = userEvent.setup();
    const held = gate();
    server.use(
      http.get(adminPaths.liveClasses, async () => {
        await held.opened;
      }),
    );
    renderRoute('/gestao', { session: 'admin' });
    await user.click(await within(await screen.findByRole('list', { name: 'Cargos' })).findByRole('button', { name: /^Mentoria/ }));
    const role = screen.getByRole('dialog', { name: 'Cargo Mentoria' });
    expect(role).toHaveAccessibleDescription('Nenhuma pessoa tem este cargo. 1 aula ao vivo usa este cargo.');
    guardGeneticsWithMentoria();

    await user.click(within(role).getByRole('button', { name: 'Excluir cargo' }));
    await user.click(within(screen.getByRole('dialog', { name: 'Excluir o cargo Mentoria?' })).getByRole('button', { name: 'Excluir' }));

    const refusal = await screen.findByRole('dialog', { name: 'Não dá para excluir «Mentoria» agora' });
    expect(refusal).toHaveAccessibleDescription(/^Este cargo é o único de uma aula ao vivo/);
    held.open();
  });

  it('reactivates an inactive account from its record', async () => {
    const { user } = await openPanel();

    await user.click(within(peopleList()).getByRole('button', { name: /^Carla Mendes/ }));
    await user.click(within(screen.getByRole('dialog', { name: 'Carla Mendes' })).getByRole('button', { name: 'Reativar' }));
    await user.click(within(screen.getByRole('dialog', { name: 'Reativar a conta de Carla Mendes?' })).getByRole('button', { name: 'Reativar' }));

    expect(await screen.findByText('Conta de Carla Mendes reativada.')).toBeInTheDocument();
    expect(await within(peopleList()).findByRole('button', { name: /^Carla Mendes.*Ativa$/ })).toBeInTheDocument();
  });

  it('shows a failed reactivation in its dialog', async () => {
    const { user } = await openPanel();
    server.use(http.post(`${adminPaths.accounts}/:id/reactivate`, () => fixtureResponse(unavailable)));

    await user.click(within(peopleList()).getByRole('button', { name: /^Carla Mendes/ }));
    await user.click(within(screen.getByRole('dialog', { name: 'Carla Mendes' })).getByRole('button', { name: 'Reativar' }));
    const confirm = screen.getByRole('dialog', { name: 'Reativar a conta de Carla Mendes?' });
    await user.click(within(confirm).getByRole('button', { name: 'Reativar' }));

    expect(await within(confirm).findByText('Não foi possível concluir agora. Tente de novo em instantes.')).toBeInTheDocument();
  });

  it('reads the roles again from their tile when they failed', async () => {
    const user = userEvent.setup();
    let reads = 0;
    server.use(
      http.get(adminPaths.roles, () => {
        reads += 1;
        return reads === 1 ? fixtureResponse(unavailable) : undefined;
      }),
    );
    renderRoute('/gestao', { session: 'admin' });

    const roles = await screen.findByRole('region', { name: 'Cargos' });
    await user.click(await within(roles).findByRole('button', { name: 'Tentar novamente' }));

    expect(await within(tile('Cargos')).findByRole('button', { name: /^Turma 2026/ })).toBeInTheDocument();
  });
});

describe('/gestao: «Aulas ao vivo»', () => {
  const group = (dialog: HTMLElement, title: string) => within(dialog).getByRole('group', { name: new RegExp(`^${title} ·`) });

  it('lists the classes in the order they start, with their date and rule', async () => {
    await openPanel();
    const classes = within(within(tile('Aulas ao vivo')).getByRole('list', { name: 'Aulas ao vivo' })).getAllByRole('listitem');

    expect(classes.map((item) => item.textContent)).toEqual([
      'Conversa com especialistas · 12/11/2026 19:00Aberta a todas as contas ativas.',
      'História e cultura · 16/11/2026 18:00Só para: Turma 2026.',
      'Genética e pesquisa · 20/11/2026 20:00Só para: Mentoria, Turma 2026.',
    ]);
    expect(within(tile('Aulas ao vivo')).getByText('3')).toBeInTheDocument();
  });

  it('saves every changed class with one «Salvar», each with its own expected set', async () => {
    const { user } = await openPanel();
    const writes = recordRequests(`${adminPaths.liveClasses}/:id/roles`);

    await user.click(within(tile('Aulas ao vivo')).getByRole('button', { name: 'Acesso às aulas ao vivo' }));
    const dialog = screen.getByRole('dialog', { name: 'Acesso às aulas ao vivo' });
    expect(dialog).toHaveClass('max-w-[40rem]');
    expect(group(dialog, 'História e cultura')).toHaveAccessibleDescription('Só para: Turma 2026.');
    await user.click(within(group(dialog, 'História e cultura')).getByRole('checkbox', { name: 'Mentoria' }));
    expect(group(dialog, 'História e cultura')).toHaveAccessibleDescription('Só para: Mentoria, Turma 2026.');
    await user.click(within(group(dialog, 'Conversa com especialistas')).getByRole('checkbox', { name: 'Turma 2026' }));
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));

    expect(await screen.findByText('Acesso das aulas salvo.')).toBeInTheDocument();
    expect(writes).toHaveLength(2);
    const bodies = await Promise.all(writes.map((request) => request.json()));
    expect(bodies).toEqual(
      expect.arrayContaining([
        { roleIds: [turmaId], expectedRoleIds: [] },
        { roleIds: [mentoriaId, turmaId].sort(), expectedRoleIds: [turmaId] },
      ]),
    );
  });

  it('says «Acesso da aula salvo.» for one class, and closes with no request when nothing changed', async () => {
    const { user } = await openPanel();
    const writes = recordRequests(`${adminPaths.liveClasses}/:id/roles`);

    await user.click(within(tile('Aulas ao vivo')).getByRole('button', { name: 'Acesso às aulas ao vivo' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Salvar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(writes).toEqual([]);

    await user.click(within(tile('Aulas ao vivo')).getByRole('button', { name: 'Acesso às aulas ao vivo' }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(group(dialog, 'História e cultura')).getByRole('checkbox', { name: 'Mentoria' }));
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText('Acesso da aula salvo.')).toBeInTheDocument();
  });

  it('asks before opening a class to every active account', async () => {
    const { user } = await openPanel();

    await user.click(within(tile('Aulas ao vivo')).getByRole('button', { name: 'Acesso às aulas ao vivo' }));
    const dialog = screen.getByRole('dialog', { name: 'Acesso às aulas ao vivo' });
    await user.click(within(group(dialog, 'História e cultura')).getByRole('checkbox', { name: 'Turma 2026' }));
    expect(group(dialog, 'História e cultura')).toHaveAccessibleDescription('Aberta a todas as contas ativas.');
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));

    let confirm = screen.getByRole('dialog', { name: 'Abrir a aula a todas as contas ativas?' });
    expect(confirm).toHaveAccessibleDescription('Sem cargos marcados, esta aula fica aberta a todas as contas ativas: História e cultura.');
    await user.click(within(confirm).getByRole('button', { name: 'Cancelar' }));
    expect(screen.getAllByRole('dialog')).toHaveLength(1);

    await user.click(within(group(dialog, 'Genética e pesquisa')).getByRole('checkbox', { name: 'Turma 2026' }));
    await user.click(within(group(dialog, 'Genética e pesquisa')).getByRole('checkbox', { name: 'Mentoria' }));
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    confirm = screen.getByRole('dialog', { name: 'Abrir as aulas a todas as contas ativas?' });
    await user.click(within(confirm).getByRole('button', { name: 'Salvar assim' }));

    expect(await screen.findByText('Acesso das aulas salvo.')).toBeInTheDocument();
    expect(mockLiveClasses().find((liveClass) => liveClass.title === 'História e cultura')?.roleIds).toEqual([]);
  });

  it('keeps the dialog open naming a class that failed, the others saved, and shows a stale class\'s current set', async () => {
    const { user } = await openPanel();

    await user.click(within(tile('Aulas ao vivo')).getByRole('button', { name: 'Acesso às aulas ao vivo' }));
    const dialog = screen.getByRole('dialog', { name: 'Acesso às aulas ao vivo' });
    // Another admin opens «Genética e pesquisa» to «Turma 2026» alone meanwhile.
    const genetics = mockLiveClasses().find((liveClass) => liveClass.title === 'Genética e pesquisa');
    if (genetics !== undefined) {
      genetics.roleIds = [turmaId];
    }
    await user.click(within(group(dialog, 'Genética e pesquisa')).getByRole('checkbox', { name: 'admin' }));
    await user.click(within(group(dialog, 'Conversa com especialistas')).getByRole('checkbox', { name: 'Mentoria' }));
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));

    expect(
      await within(dialog).findByText(
        'Não foi possível salvar «Genética e pesquisa». As outras aulas foram salvas. Os cargos mudaram enquanto você editava. Confira e salve de novo.',
      ),
    ).toBeInTheDocument();
    expect(group(dialog, 'Genética e pesquisa')).toHaveAccessibleDescription('Só para: Turma 2026.');
    expect(within(group(dialog, 'Genética e pesquisa')).getByRole('checkbox', { name: 'admin' })).not.toBeChecked();
    expect(mockLiveClasses().find((liveClass) => liveClass.title === 'Conversa com especialistas')?.roleIds).toEqual([mentoriaId]);
  });

  it('keeps the boxes of a class whose save failed for another reason', async () => {
    const { user } = await openPanel();
    server.use(http.put(`${adminPaths.liveClasses}/:id/roles`, () => fixtureResponse(unavailable)));

    await user.click(within(tile('Aulas ao vivo')).getByRole('button', { name: 'Acesso às aulas ao vivo' }));
    const dialog = screen.getByRole('dialog', { name: 'Acesso às aulas ao vivo' });
    await user.click(within(group(dialog, 'História e cultura')).getByRole('checkbox', { name: 'Mentoria' }));
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));

    expect(
      await within(dialog).findByText(
        'Não foi possível salvar «História e cultura». Não foi possível concluir agora. Tente de novo em instantes.',
      ),
    ).toBeInTheDocument();
    expect(within(group(dialog, 'História e cultura')).getByRole('checkbox', { name: 'Mentoria' })).toBeChecked();
  });

  it('says when there is no class, with no «Acesso ›» until the lists arrive', async () => {
    mockLiveClasses().splice(0, mockLiveClasses().length);
    await openPanelWithoutClasses();

    expect(within(tile('Aulas ao vivo')).getByText('Nenhuma aula ao vivo agendada.')).toBeInTheDocument();
  });

  it('shows a failed read of the classes and reads them again', async () => {
    const user = userEvent.setup();
    let reads = 0;
    server.use(
      http.get(adminPaths.liveClasses, () => {
        reads += 1;
        return reads === 1 ? fixtureResponse(unavailable) : undefined;
      }),
    );
    renderRoute('/gestao', { session: 'admin' });

    const classes = await screen.findByRole('region', { name: 'Aulas ao vivo' });
    expect(await within(classes).findByText('Não foi possível carregar as aulas ao vivo.')).toBeInTheDocument();
    await user.click(within(classes).getByRole('button', { name: 'Tentar novamente' }));

    expect(await within(tile('Aulas ao vivo')).findByRole('button', { name: 'Acesso às aulas ao vivo' })).toBeInTheDocument();
  });
});

describe('/gestao: «Denúncias»', () => {
  it('is gold with the open count, the two newest reports and «Revisar»', async () => {
    await openPanel();
    const reports = tile('Denúncias');

    expect(reports).toHaveClass('bg-tile-gold');
    expect(within(reports).getByText('4 abertas')).toBeInTheDocument();
    expect(within(within(reports).getByRole('list', { name: 'Mensagens denunciadas' })).getAllByRole('button')).toHaveLength(2);
    expect(within(reports).getByRole('link', { name: 'Revisar' })).toHaveAttribute('href', '/gestao/denuncias');
  });

  it('opens a report over the panel and ignores it, with a toast', async () => {
    const { user } = await openPanel();

    await user.click(within(tile('Denúncias')).getByRole('button', { name: /^Vendo sementes/ }));
    const dialog = screen.getByRole('dialog', { name: 'Mensagem denunciada' });
    expect(within(dialog).getByText('Zion: solo vivo')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Ignorar' }));

    expect(await screen.findByText('Denúncias ignoradas. A mensagem continua no diário.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(await within(tile('Denúncias')).findByText('3 abertas')).toBeInTheDocument();
  });

  it('suspends the author from the report, the suspension over the report', async () => {
    const { user } = await openPanel();

    await user.click(within(tile('Denúncias')).getByRole('button', { name: /^Vendo sementes/ }));
    await user.click(within(screen.getByRole('dialog', { name: 'Mensagem denunciada' })).getByRole('button', { name: 'Suspender @stoned' }));
    const suspend = screen.getByRole('dialog', { name: 'Suspender @stoned' });
    await user.type(within(suspend).getByRole('textbox', { name: 'Motivo' }), 'Venda de sementes.');
    await user.click(within(suspend).getByRole('checkbox', { name: 'Excluir a mensagem também' }));
    await user.click(within(suspend).getByRole('button', { name: 'Suspender' }));

    expect(await screen.findByText('Conta de @stoned suspensa por 7 dias. Mensagem excluída.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(mockMessageExists(stonedMessage)).toBe(false);
  });

  it('closes a report with «Fechar», and a deletion\'s «Cancelar» goes back to it', async () => {
    const { user } = await openPanel();

    await user.click(within(tile('Denúncias')).getByRole('button', { name: /^Vendo sementes/ }));
    const dialog = screen.getByRole('dialog', { name: 'Mensagem denunciada' });
    await user.click(within(dialog).getByRole('button', { name: 'Excluir mensagem' }));
    await user.click(within(screen.getByRole('dialog', { name: 'Excluir mensagem?' })).getByRole('button', { name: 'Cancelar' }));
    expect(screen.getAllByRole('dialog')).toEqual([dialog]);

    await user.click(within(dialog).getByRole('button', { name: 'Fechar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('reads the queue again when a report was resolved elsewhere', async () => {
    const { user } = await openPanel();
    const reads = recordRequests('/admin/reports');
    server.use(http.post('/admin/reports/:id/ignore', () => HttpResponse.json({ error: 'Not found.' }, { status: 404 })));

    await user.click(within(tile('Denúncias')).getByRole('button', { name: /^Vendo sementes/ }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Ignorar' }));

    await waitFor(() => {
      expect(reads.some((request) => request.method === 'GET')).toBe(true);
    });
  });

  it('is the dark tile with «Nenhuma denúncia aberta.» when the queue is empty', async () => {
    resetMockDiaries('default', 'default', 'default', 'empty');
    renderRoute('/gestao', { session: 'admin' });

    const reports = await screen.findByRole('region', { name: 'Denúncias' });
    expect(await within(reports).findByText('Nenhuma denúncia aberta.')).toBeInTheDocument();
    expect(reports).toHaveClass('bg-forest-green');
  });

  it('shows a failed queue and reads it again', async () => {
    const user = userEvent.setup();
    useReports('error');
    renderRoute('/gestao', { session: 'admin' });

    const reports = await screen.findByRole('region', { name: 'Denúncias' });
    expect(await within(reports).findByText('Não foi possível carregar as denúncias.')).toBeInTheDocument();
    useReports('default');
    await user.click(within(reports).getByRole('button', { name: 'Tentar novamente' }));

    expect(await within(tile('Denúncias')).findByText('4 abertas')).toBeInTheDocument();
  });

  it('says «Sua conta não tem acesso à gestão.» on a 403', async () => {
    server.use(http.get('/admin/reports', () => fixtureResponse(forbidden)));
    renderRoute('/gestao', { session: 'admin' });

    const reports = await screen.findByRole('region', { name: 'Denúncias' });
    expect(await within(reports).findByText('Sua conta não tem acesso à gestão.')).toBeInTheDocument();
  });
});
