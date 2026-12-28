import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import invalidInput from '../../../../contracts/beta/v1/triage-invalid-input.json';
import problemsDefault from '../../../../contracts/beta/v1/triage-problems.default.json';
import { type BetaTriageScenario, betaTriageHandlers } from '../../../mocks/betaTriageHandlers';
import { fixtureResponse } from '../../../mocks/sessionHandlers';
import { renderRoute } from '../../../test/renderRoute';
import { server } from '../../../test/server';
import { problemPath } from '../gestaoPaths';
import { bugPaths } from './bugsApi';
// Loaded up front, so the route's lazy import resolves at once.
import './ProblemsPage';
import './BugReportsPage';

const p07 = problemsDefault.body.problems[0]?.id ?? '';

function useScenario(scenario: BetaTriageScenario) {
  server.use(...betaTriageHandlers(scenario));
}

beforeEach(() => {
  useScenario('default');
});

afterEach(() => {
  vi.unstubAllGlobals();
});

async function openProblems(path = '/gestao/bugs/problemas') {
  const user = userEvent.setup();
  const view = renderRoute(path, { session: 'admin' });
  await screen.findByRole('list', { name: /^Problemas:/ });
  return { ...view, user };
}

const editor = () => screen.findByRole('form', { name: 'Editar P-07' });

describe('«Gestão» › «Bugs» › «Problemas»', () => {
  it('lists the open problems and opens the first with its fields and reports', async () => {
    const { router } = await openProblems();

    expect(screen.getByRole('link', { name: 'Bugs' })).toHaveAttribute('href', '/gestao/bugs');
    expect(await screen.findByRole('link', { name: 'Triar o próximo' })).toHaveAttribute('href', expect.stringContaining('/gestao/bugs/relatos/'));
    const groups = within(screen.getByRole('navigation', { name: 'Situação dos problemas' })).getAllByRole('link');
    expect(groups.map((link) => link.textContent)).toEqual(['Abertos1', 'Corrigidos0', 'Não vamos corrigir0']);
    const rows = within(screen.getByRole('list', { name: 'Problemas: Abertos' })).getAllByRole('link');
    expect(rows[0]).toHaveTextContent('P-07 · Backend · Diários');
    expect(rows[0]).toHaveTextContent('1 relato');
    expect(rows[0]).toHaveTextContent('Investigando · og-lab-be PR 97');

    await waitFor(() => {
      expect(router.state.location.pathname).toBe(problemPath(p07));
    });
    const form = await editor();
    expect(within(form).getByRole('textbox', { name: 'Título' })).toHaveValue('Envio de foto fica carregando quando o feed responde 503');
    expect(within(form).getByRole('combobox', { name: 'Camada' })).toHaveValue('backend');
    expect(within(form).getByRole('combobox', { name: 'Status' })).toHaveValue('investigating');
    expect(within(form).getByRole('textbox', { name: 'Causa de raiz' })).toHaveValue(problemsDefault.body.problems[0]?.rootCause);
    const linked = await screen.findByRole('region', { name: 'Relatos ligados' });
    expect(within(linked).getByRole('link', { name: /R-0039/ })).toBeInTheDocument();
  });

  it('saves a problem, which moves it to «Corrigidos»', async () => {
    const { user } = await openProblems();
    const form = await editor();
    await user.selectOptions(within(form).getByRole('combobox', { name: 'Status' }), 'fixed');
    await user.clear(within(form).getByRole('textbox', { name: 'PRs' }));
    await user.type(within(form).getByRole('textbox', { name: 'PRs' }), 'og-lab-be PR 97, og-lab-fe PR 120');
    await user.click(within(form).getByRole('button', { name: 'Salvar problema' }));

    expect(await screen.findByText('P-07 salvo.')).toBeInTheDocument();
    await waitFor(() => {
      expect(within(screen.getByRole('navigation', { name: 'Situação dos problemas' })).getAllByRole('link').map((link) => link.textContent)).toEqual([
        'Abertos0',
        'Corrigidos1',
        'Não vamos corrigir0',
      ]);
    });
    await user.click(screen.getByRole('link', { name: /^Corrigidos/ }));
    expect(await screen.findByRole('list', { name: 'Problemas: Corrigidos' })).toHaveTextContent('Corrigido');
  });

  it('checks the fields before saving, and says what the backend refused', async () => {
    const { user } = await openProblems();
    const form = await editor();
    const title = within(form).getByRole('textbox', { name: 'Título' });
    await user.clear(title);
    await user.click(within(form).getByRole('button', { name: 'Salvar problema' }));
    expect(title).toHaveAccessibleDescription(/Escreva o título do problema\./);
    expect(title).toHaveFocus();

    server.use(http.put(bugPaths.problem(p07), () => fixtureResponse(invalidInput)));
    await user.type(title, 'Título');
    await user.click(within(form).getByRole('button', { name: 'Salvar problema' }));
    expect(await within(form).findByText(/algum tem um caractere que não pode ser usado/)).toBeInTheDocument();
  });

  it('creates a problem with «Novo problema» and opens it', async () => {
    const { user, router } = await openProblems();
    await user.click(screen.getByRole('button', { name: 'Novo problema' }));
    const dialog = await screen.findByRole('dialog', { name: 'Novo problema' });
    await user.type(within(dialog).getByRole('textbox', { name: 'Título' }), 'Botão cortado em 320 px');
    await user.click(within(dialog).getByRole('button', { name: 'Criar problema' }));

    expect(await screen.findByText('P-08 criado.')).toBeInTheDocument();
    await waitFor(() => {
      expect(router.state.location.pathname).not.toBe(problemPath(p07));
    });
    expect(await screen.findByRole('form', { name: 'Editar P-08' })).toBeInTheDocument();
    expect(screen.getByText('Nenhum relato ligado ainda.')).toBeInTheDocument();
  });

  it('cancels «Novo problema»', async () => {
    const { user } = await openProblems();
    await user.click(screen.getByRole('button', { name: 'Novo problema' }));
    const dialog = await screen.findByRole('dialog', { name: 'Novo problema' });
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  it('shows no problems yet', async () => {
    useScenario('empty');
    renderRoute('/gestao/bugs/problemas', { session: 'admin' });
    expect(await screen.findByText('Nenhum problema em «Abertos».')).toBeInTheDocument();
    expect(screen.getByText('Nenhum problema aberto.')).toBeInTheDocument();
  });

  it('says an unknown problem does not exist', async () => {
    await openProblems(problemPath('00000000-0000-4000-8000-000000000000'));
    expect(await screen.findByText('Este problema não existe.')).toBeInTheDocument();
  });

  it('offers to try again when the problems cannot be read', async () => {
    useScenario('error');
    const user = userEvent.setup();
    renderRoute('/gestao/bugs/problemas', { session: 'admin' });
    expect(await screen.findByText('Não foi possível carregar os problemas.')).toBeInTheDocument();
    useScenario('default');
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByRole('list', { name: 'Problemas: Abertos' })).toBeInTheDocument();
  });

  it('offers to try again when a problem cannot be read', async () => {
    server.use(http.get(bugPaths.problem(p07), () => HttpResponse.json({ error: 'The bug triage is temporarily unavailable.' }, { status: 503 })));
    await openProblems(problemPath(p07));
    expect(await screen.findByText('Não foi possível abrir o problema.')).toBeInTheDocument();
  });

  it('says an account without access has none', async () => {
    useScenario('forbidden');
    renderRoute('/gestao/bugs/problemas', { session: 'admin' });
    expect(await screen.findByText('Sua conta não tem acesso à gestão.')).toBeInTheDocument();
  });

  it('shows the list and the problem as separate screens on a phone', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: false,
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
    const { user } = await openProblems();
    expect(screen.queryByRole('form')).not.toBeInTheDocument();
    await user.click(within(screen.getByRole('list', { name: 'Problemas: Abertos' })).getByRole('link', { name: /P-07/ }));
    expect(await editor()).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Problemas' })).toHaveAttribute('href', '/gestao/bugs/problemas');
  });

  it('narrows the problems by layer and area', async () => {
    const { user } = await openProblems();
    const filters = screen.getByRole('group', { name: 'Filtros dos problemas' });
    await user.selectOptions(within(filters).getByRole('combobox', { name: 'Camada' }), 'front');
    expect(await screen.findByText('Nenhum problema com esses filtros.')).toBeInTheDocument();
    await user.selectOptions(within(filters).getByRole('combobox', { name: 'Camada' }), '');
    await user.selectOptions(within(filters).getByRole('combobox', { name: 'Área' }), 'Diários');
    expect(await screen.findByRole('list', { name: 'Problemas: Abertos' })).toHaveTextContent('P-07');
  });
});
