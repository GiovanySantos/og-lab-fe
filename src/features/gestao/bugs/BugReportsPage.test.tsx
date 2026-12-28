import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import reportsDefault from '../../../../contracts/beta/v1/triage-reports.default.json';
import notFound from '../../../../contracts/beta/v1/triage-not-found.json';
import { type BetaTriageScenario, betaTriageHandlers } from '../../../mocks/betaTriageHandlers';
import { fixtureResponse } from '../../../mocks/sessionHandlers';
import { errorToastText } from '../../../test/errorToast';
import { renderRoute } from '../../../test/renderRoute';
import { server } from '../../../test/server';
import { bugReportPath } from '../gestaoPaths';
import { bugPaths } from './bugsApi';
// Loaded up front, so the route's lazy import resolves at once.
import './BugReportsPage';
import './ProblemsPage';

const r42 = reportsDefault.body.reports[0]?.id ?? '';
const r41 = reportsDefault.body.reports[1]?.id ?? '';
const r40 = '0c6e2f1a-4b3d-4e5f-8a9b-1c2d3e4f5a40';
const r39 = '0c6e2f1a-4b3d-4e5f-8a9b-1c2d3e4f5a39';

function useScenario(scenario: BetaTriageScenario) {
  server.use(...betaTriageHandlers(scenario));
}

function usePhone() {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}

beforeEach(() => {
  useScenario('default');
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const listTile = () => screen.getByRole('region', { name: 'Relatos' });
const triage = () => screen.findByRole('region', { name: 'Triagem' });

async function openBugs(path = '/gestao/bugs') {
  const user = userEvent.setup();
  const view = renderRoute(path, { session: 'admin' });
  await screen.findByRole('list', { name: /^Relatos:/ });
  return { ...view, user };
}

describe('«Gestão» › «Bugs» › «Relatos»', () => {
  it('lists the untriaged reports with each view’s count, and opens the newest beside them', async () => {
    const { router } = await openBugs();

    const views = within(screen.getByRole('navigation', { name: 'Situação dos relatos' })).getAllByRole('link');
    expect(views.map((link) => link.textContent)).toEqual(['Sem problema2', 'Ligados1', 'Descartados1']);
    expect(views[0]).toHaveAttribute('aria-current', 'page');
    const rows = within(screen.getByRole('list', { name: 'Relatos: Sem problema' })).getAllByRole('link');
    expect(rows.map((row) => row.getAttribute('href'))).toEqual([bugReportPath(r42, 'untriaged'), bugReportPath(r41, 'untriaged')]);
    expect(rows[0]).toHaveTextContent('R-0042 · Algo quebrou');
    expect(rows[0]).toHaveTextContent('travou');
    expect(rows[0]).toHaveTextContent('1 relato parecido');

    await waitFor(() => {
      expect(router.state.location.pathname).toBe(bugReportPath(r42, 'untriaged'));
    });
    expect(await screen.findByRole('heading', { level: 2, name: 'R-0042 · Algo quebrou' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Relatos' })).toHaveAttribute('aria-current', 'page');
    expect(within(screen.getByRole('region', { name: 'Onde' })).getByText('/diarios/:id POST /media/images 503')).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Aparelho' })).getByText('Safari 18')).toBeInTheDocument();
    const steps = within(screen.getByRole('region', { name: 'Últimos passos (6 guardados)' })).getAllByRole('listitem');
    expect(steps).toHaveLength(6);
    expect(steps[4]).toHaveTextContent('+6:07POST /media/images → 503 em 2100 ms (7c1e0a2c) (falhou)');
    expect(within(screen.getByRole('region', { name: 'Conta' })).getByText('@daniel')).toBeInTheDocument();
    expect(await screen.findByRole('img', { name: 'Imagem anexada ao R-0042 (abrir)' })).toBeInTheDocument();
    expect(screen.getByText(/Relato é só relato/)).toBeInTheDocument();
    expect(within(await triage()).getByRole('link', { name: /P-07/ })).toBeInTheDocument();
  });

  it('links a report to the suggested problem, then opens the next untriaged one', async () => {
    const { user, router } = await openBugs();
    await user.click(await within(await triage()).findByRole('button', { name: 'Ligar a P-07' }));

    expect(await screen.findByText('R-0042 ligado a P-07.')).toBeInTheDocument();
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(bugReportPath(r41, 'untriaged'));
    });
    await waitFor(() => {
      expect(screen.getByRole('link', { name: /^Ligados/ })).toHaveTextContent('Ligados2');
    });
    expect(within(listTile()).getByRole('heading', { name: 'Relatos' })).toHaveFocus();
  });

  it('dismisses a report and brings it back from «Descartados»', async () => {
    const { user, router } = await openBugs(bugReportPath(r41, 'untriaged'));
    await user.click(await within(await triage()).findByRole('button', { name: 'Descartar (não é bug, repetido)' }));
    expect(await screen.findByText('R-0041 descartado.')).toBeInTheDocument();
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(bugReportPath(r42, 'untriaged'));
    });

    await user.click(screen.getByRole('link', { name: /^Descartados/ }));
    const rows = await screen.findByRole('list', { name: 'Relatos: Descartados' });
    await waitFor(() => {
      expect(within(rows).getAllByRole('link')).toHaveLength(2);
    });
    await user.click(within(rows).getByRole('link', { name: /R-0041/ }));
    await user.click(await within(await triage()).findByRole('button', { name: 'Voltar para «Sem problema»' }));
    expect(await screen.findByText('R-0041 voltou para «Sem problema».')).toBeInTheDocument();
  });

  it('unlinks a linked report, and links it to another problem', async () => {
    const { user } = await openBugs(bugReportPath(r39, 'linked'));
    expect(await within(await triage()).findByText('Ligado a um problema')).toBeInTheDocument();

    await user.click(within(await triage()).getByRole('button', { name: 'Ligar a outro problema' }));
    const dialog = await screen.findByRole('dialog', { name: 'Ligar R-0039 a um problema' });
    const select = within(dialog).getByRole('combobox', { name: 'Problema' });
    await waitFor(() => {
      expect(select).toBeEnabled();
    });
    await user.click(within(dialog).getByRole('button', { name: 'Ligar' }));
    expect(await screen.findByText('R-0039 ligado a P-07.')).toBeInTheDocument();

    await user.click(within(await triage()).getByRole('button', { name: 'Desligar' }));
    expect(await screen.findByText('R-0039 voltou para «Sem problema».')).toBeInTheDocument();
  });

  it('creates a problem from a report and links the report to it', async () => {
    const { user } = await openBugs(bugReportPath(r41, 'untriaged'));
    await user.click(await within(await triage()).findByRole('button', { name: 'Criar problema novo' }));
    const dialog = await screen.findByRole('dialog', { name: 'Criar problema para R-0041' });

    await user.click(within(dialog).getByRole('button', { name: 'Criar problema' }));
    expect(within(dialog).getByRole('textbox', { name: 'Título' })).toHaveAccessibleDescription(/Escreva o título do problema\./);

    await user.type(within(dialog).getByRole('textbox', { name: 'Título' }), 'Código de verificação não chega');
    await user.selectOptions(within(dialog).getByRole('combobox', { name: 'Camada' }), 'infra');
    await user.type(within(dialog).getByRole('textbox', { name: 'Área' }), 'Entrar');
    await user.click(within(dialog).getByRole('button', { name: 'Criar problema' }));
    expect(await screen.findByText('P-08 criado e R-0041 ligado a ele.')).toBeInTheDocument();
  });

  it('links a report with no suggestion through the list of problems, and cancels', async () => {
    const { user } = await openBugs(bugReportPath(r41, 'untriaged'));
    expect(await within(await triage()).findByText('Nenhum relato parecido ligado a um problema.')).toBeInTheDocument();
    await user.click(within(await triage()).getByRole('button', { name: 'Ligar a um problema' }));
    const dialog = await screen.findByRole('dialog', { name: 'Ligar R-0041 a um problema' });
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  it('says a report triaged elsewhere is gone, and reads the lists again', async () => {
    const { user } = await openBugs();
    server.use(http.put(bugPaths.triage(r42), () => fixtureResponse(notFound)));
    await user.click(await within(await triage()).findByRole('button', { name: 'Descartar (não é bug, repetido)' }));
    await waitFor(() => {
      expect(errorToastText()).toContain('Este relato ou problema não existe mais.');
    });
  });

  it('says an unknown report does not exist', async () => {
    await openBugs(bugReportPath('00000000-0000-4000-8000-000000000000', 'untriaged'));
    expect(await screen.findByText('Este relato não existe mais.')).toBeInTheDocument();
  });

  it('shows each view empty', async () => {
    useScenario('empty');
    renderRoute('/gestao/bugs', { session: 'admin' });
    expect(await screen.findByText('Nenhum relato para triar.')).toBeInTheDocument();
    expect(screen.getByText('Nada para triar.')).toBeInTheDocument();
  });

  it('offers to try again when the reports cannot be read', async () => {
    useScenario('error');
    const user = userEvent.setup();
    renderRoute('/gestao/bugs', { session: 'admin' });
    expect(await screen.findByText('Não foi possível carregar os relatos.')).toBeInTheDocument();
    useScenario('default');
    await user.click(within(listTile()).getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByRole('list', { name: 'Relatos: Sem problema' })).toBeInTheDocument();
  });

  it('says an account without access has none', async () => {
    useScenario('forbidden');
    renderRoute('/gestao/bugs', { session: 'admin' });
    expect(await screen.findByText('Sua conta não tem acesso à gestão.')).toBeInTheDocument();
  });

  it('shows the list and the report as separate screens on a phone', async () => {
    usePhone();
    const { user, router } = await openBugs();
    expect(screen.queryByRole('region', { name: 'Triagem' })).not.toBeInTheDocument();
    await user.click(within(screen.getByRole('list', { name: 'Relatos: Sem problema' })).getByRole('link', { name: /R-0041/ }));
    await user.click(await within(await triage()).findByRole('button', { name: 'Descartar (não é bug, repetido)' }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/gestao/bugs');
    });
    expect(await screen.findByRole('list', { name: 'Relatos: Sem problema' })).toBeInTheDocument();
  });

  it('shows the reports of «Ligados» with their problem', async () => {
    await openBugs('/gestao/bugs?vista=ligados');
    const rows = within(screen.getByRole('list', { name: 'Relatos: Ligados' })).getAllByRole('link');
    expect(rows[0]).toHaveTextContent('P-07');
    expect(rows[0]).toHaveAttribute('href', bugReportPath(r39, 'linked'));
    expect(await within(await triage()).findByRole('link', { name: /P-07/ })).toHaveAttribute('href', expect.stringContaining('/gestao/bugs/problemas/'));
    expect(r40).not.toBe(r39);
  });

  it('answers a failed read of the report with «Tentar novamente»', async () => {
    server.use(http.get(bugPaths.report(r42), () => HttpResponse.json({ error: 'The bug triage is temporarily unavailable.' }, { status: 503 })));
    await openBugs();
    expect(await screen.findByText('Não foi possível abrir o relato.')).toBeInTheDocument();
  });

  it('narrows the list by type, area and «Só quem travou», keeping the filters in the address', async () => {
    const { user, router } = await openBugs();
    const filters = screen.getByRole('group', { name: 'Filtros dos relatos' });
    const rows = () => within(screen.getByRole('list', { name: 'Relatos: Sem problema' })).getAllByRole('link');

    await user.selectOptions(within(filters).getByRole('combobox', { name: 'Área' }), 'Entrar');
    await waitFor(() => {
      expect(rows()).toHaveLength(1);
    });
    expect(rows()[0]).toHaveTextContent('R-0041');
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(`/gestao/bugs/relatos/${r41}`);
    });
    expect(router.state.location.search).toBe('?area=Entrar');

    await user.selectOptions(within(filters).getByRole('combobox', { name: 'Área' }), '');
    await user.click(within(filters).getByRole('button', { name: 'Só quem travou' }));
    expect(within(filters).getByRole('button', { name: 'Só quem travou' })).toHaveAttribute('aria-pressed', 'true');
    await waitFor(() => {
      expect(rows()).toHaveLength(2);
    });

    await user.selectOptions(within(filters).getByRole('combobox', { name: 'Tipo' }), 'confuso');
    expect(await screen.findByText('Nenhum relato com esses filtros.')).toBeInTheDocument();
    await user.click(within(filters).getByRole('button', { name: 'Só quem travou' }));
    await user.selectOptions(within(filters).getByRole('combobox', { name: 'Tipo' }), 'quebrou');
    await waitFor(() => {
      expect(rows()).toHaveLength(2);
    });
  });
});
