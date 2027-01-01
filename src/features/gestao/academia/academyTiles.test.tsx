import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { describe, expect, it } from 'vitest';

import courseEmpty from '../../../../contracts/academy/v1/course-empty.json';
import lastLesson from '../../../../contracts/academy/v1/last-lesson.json';
import requestClosed from '../../../../contracts/academy/v1/request-closed.json';
import spaceFull from '../../../../contracts/academy/v1/space-full.json';
import stale from '../../../../contracts/academy/v1/stale.json';
import unavailable from '../../../../contracts/academy/v1/unavailable.json';
import { academyAdminHandlers, mockAcademyAdminState } from '../../../mocks/academyAdminHandlers';
import { fixtureResponse } from '../../../mocks/sessionHandlers';
import { renderRoute } from '../../../test/renderRoute';
import { server } from '../../../test/server';
import { academyAdminPaths } from './academyAdminApi';
import { TracksTile } from './TracksTile';
import { VideoRequestsTile } from './VideoRequestsTile';

/** The two tiles as the frame of `/gestao/academia` places them in its slots. */
function renderTiles(session: 'admin' | 'signedIn' = 'admin') {
  return renderRoute('/tiles', {
    session,
    routeTable: [
      {
        path: '/tiles',
        element: (
          <main>
            <h1>Academia</h1>
            <VideoRequestsTile className="md:col-span-6 md:min-h-0" />
            <TracksTile className="md:col-span-6 md:min-h-0" />
          </main>
        ),
      },
    ],
  });
}

const techniquesId = '9c2f6b10-4e7a-4b8c-9d01-2e3f4a5b6c03';
const pestsRequestId = '8b4c3d60-1a5b-4c6d-9e27-0f1a2b3c4d01';

const requestsTile = () => screen.getByRole('region', { name: 'Pedidos de vídeo' });
const tracksTile = () => screen.getByRole('region', { name: 'Trilhas e cursos' });
const dialog = () => screen.getByRole('dialog');

async function openPage(options: { readonly scenario?: 'default' | 'empty' | 'error' } = {}) {
  if (options.scenario !== undefined) {
    server.use(...academyAdminHandlers({ academyAdmin: options.scenario }));
  }
  const user = userEvent.setup();
  renderTiles();
  await screen.findByRole('region', { name: 'Pedidos de vídeo' });
  return { user };
}

async function openLoaded() {
  const opened = await openPage();
  await within(requestsTile()).findByRole('list', { name: 'Pedidos pendentes' });
  await within(tracksTile()).findByRole('list', { name: 'Trilhas' });
  return opened;
}

async function openCourse(user: ReturnType<typeof userEvent.setup>, name: RegExp) {
  await user.click(within(tracksTile()).getByRole('button', { name }));
  await within(await screen.findByRole('dialog')).findByRole('form', { name: 'Dados do curso' });
  return dialog();
}

describe('«Gestão › Academia»: video requests', () => {
  it('tells an account that is not an admin it has no access, in both tiles', async () => {
    renderTiles('signedIn');
    expect(await within(await screen.findByRole('region', { name: 'Pedidos de vídeo' })).findByText('Sua conta não tem acesso à gestão.')).toBeInTheDocument();
    expect(await within(tracksTile()).findByText('Sua conta não tem acesso à gestão.')).toBeInTheDocument();
  });

  it('shows the pending requests, what approving them leaves and the video space', async () => {
    await openLoaded();

    const tile = requestsTile();
    const rows = within(within(tile).getByRole('list', { name: 'Pedidos pendentes' })).getAllByRole('listitem');
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringContaining('3.4 Manejo de pragas@prof_ana · Técnicas de Cultivo · 15 min · ~150 MB'),
      expect.stringContaining('4.1 Cronograma de floração@mestre_leo · Floração e Colheita · 22 min · ~210 MB'),
    ]);
    expect(within(tile).getByText('pedidos pendentes', { exact: false }).parentElement).toHaveTextContent('2 pedidos pendentes');
    expect(within(tile).getByText('1 pedido aprovado espera o envio do professor.')).toBeInTheDocument();
    expect(within(tile).getByText(/^Aprovando os dois, sobram 3,2 GB para vídeo \(~5h31 de aula\)\.$/)).toBeInTheDocument();
    expect(within(tile).getByText('Vídeo gravado:').parentElement).toHaveTextContent('Vídeo gravado: 2,4 de 6 GB · 4h05 de aula');
    expect(within(tile).getByRole('progressbar', { name: 'Espaço de vídeo usado' })).toHaveAttribute('aria-valuenow', '40');
    expect(within(tile).getByText('Limites: 1h00 e 700 MB por vídeo, 10 aulas por módulo.')).toBeInTheDocument();
  });

  it('approves a request: a toast, and the list read again', async () => {
    const { user } = await openLoaded();

    await user.click(within(requestsTile()).getByRole('button', { name: 'Aprovar 3.4 Manejo de pragas' }));

    expect(await screen.findByText('Pedido aprovado: 3.4 Manejo de pragas. @prof_ana tem 7 dias para enviar o vídeo.')).toBeInTheDocument();
    await waitFor(() => {
      expect(within(requestsTile()).queryByRole('button', { name: 'Aprovar 3.4 Manejo de pragas' })).not.toBeInTheDocument();
    });
    expect(within(requestsTile()).getByText('2 pedidos aprovados esperam o envio dos professores.')).toBeInTheDocument();
    expect(within(requestsTile()).getByText(/^Aprovando este pedido, sobram/)).toBeInTheDocument();
  });

  it('says why an approval was refused', async () => {
    server.use(http.post(`${academyAdminPaths.request(pestsRequestId)}/approve`, () => fixtureResponse(spaceFull)));
    const { user } = await openLoaded();

    await user.click(within(requestsTile()).getByRole('button', { name: 'Aprovar 3.4 Manejo de pragas' }));

    expect(await within(requestsTile()).findByRole('alert')).toHaveTextContent(
      'O espaço de vídeo está cheio: aprovar este pedido passaria do limite.',
    );
  });

  it('refuses a request with a reason, checked first', async () => {
    const { user } = await openLoaded();

    await user.click(within(requestsTile()).getByRole('button', { name: 'Recusar 4.1 Cronograma de floração' }));
    expect(dialog()).toHaveAccessibleName('Recusar «4.1 Cronograma de floração»?');

    const reason = within(dialog()).getByRole('textbox', { name: 'Motivo (opcional)' });
    await user.type(reason, 'x'.repeat(241));
    await user.click(within(dialog()).getByRole('button', { name: 'Recusar pedido' }));
    expect(within(dialog()).getByText('Até 240 caracteres.')).toBeInTheDocument();

    await user.clear(reason);
    await user.type(reason, 'O áudio ficou baixo.');
    await user.click(within(dialog()).getByRole('button', { name: 'Recusar pedido' }));

    expect(await screen.findByText('Pedido recusado: 4.1 Cronograma de floração.')).toBeInTheDocument();
    expect(mockAcademyAdminState().requests.find((request) => request.title === 'Cronograma de floração')?.reason).toBe('O áudio ficou baixo.');
  });

  it('refuses without a reason, and shows a refusal of the server in the dialog', async () => {
    const { user } = await openLoaded();

    server.use(http.post(`${academyAdminPaths.request(pestsRequestId)}/refuse`, () => fixtureResponse(requestClosed)));
    await user.click(within(requestsTile()).getByRole('button', { name: 'Recusar 3.4 Manejo de pragas' }));
    await user.click(within(dialog()).getByRole('button', { name: 'Recusar pedido' }));
    expect(await within(dialog()).findByText('Este pedido já foi decidido ou cancelado. A lista foi atualizada.')).toBeInTheDocument();

    server.resetHandlers();
    await user.click(within(dialog()).getByRole('button', { name: 'Recusar pedido' }));
    expect(await screen.findByText('Pedido recusado: 3.4 Manejo de pragas.')).toBeInTheDocument();
    expect(mockAcademyAdminState().requests.find((request) => request.id === pestsRequestId)?.reason).toBeNull();
  });

  it('edits the video limits, in minutes and megabytes', async () => {
    const { user } = await openLoaded();

    await user.click(within(requestsTile()).getByRole('button', { name: 'Limites' }));
    const minutes = within(dialog()).getByRole('textbox', { name: 'Duração máxima de um vídeo (minutos)' });
    expect(minutes).toHaveValue('60');
    expect(within(dialog()).getByRole('textbox', { name: 'Tamanho máximo de um vídeo (MB)' })).toHaveValue('700');

    await user.clear(minutes);
    await user.type(minutes, '500');
    await user.click(within(dialog()).getByRole('button', { name: 'Salvar limites' }));
    expect(within(dialog()).getByText('Um número inteiro de 1 a 120.')).toBeInTheDocument();

    await user.clear(minutes);
    await user.type(minutes, '90');
    const lessons = within(dialog()).getByRole('textbox', { name: 'Aulas por módulo' });
    await user.clear(lessons);
    await user.type(lessons, '12');
    await user.click(within(dialog()).getByRole('button', { name: 'Salvar limites' }));

    expect(await screen.findByText('Limites de vídeo salvos.')).toBeInTheDocument();
    expect(mockAcademyAdminState().limits).toEqual({ maxDurationSeconds: 5400, maxSizeBytes: 734003200, maxVideosPerModule: 12 });
    expect(await within(requestsTile()).findByText('Limites: 1h30 e 700 MB por vídeo, 12 aulas por módulo.')).toBeInTheDocument();
  });

  it('shows a failed read in both tiles, and reads again', async () => {
    const { user } = await openPage({ scenario: 'error' });

    expect(await within(requestsTile()).findByText('Não foi possível carregar os pedidos de vídeo.')).toBeInTheDocument();
    expect(within(tracksTile()).getByText('Não foi possível carregar as trilhas e os cursos.')).toBeInTheDocument();

    server.use(...academyAdminHandlers({ academyAdmin: 'default' }));
    await user.click(within(tracksTile()).getByRole('button', { name: 'Tentar novamente' }));
    expect(await within(tracksTile()).findByRole('list', { name: 'Trilhas' })).toBeInTheDocument();
  });

  it('says when there is nothing yet', async () => {
    await openPage({ scenario: 'empty' });

    expect(await within(requestsTile()).findByText('Nenhum pedido esperando decisão.')).toBeInTheDocument();
    expect(within(requestsTile()).getByText('Vídeo gravado:').parentElement).toHaveTextContent('Vídeo gravado: 0 de 6 GB · nenhuma aula ainda');
    expect(within(tracksTile()).getByText('Nenhuma trilha ainda. Crie a primeira com «Nova trilha».')).toBeInTheDocument();
  });
});

describe('«Gestão › Academia»: tracks', () => {
  it('lists each track with its counts and status, its courses, and the loose courses', async () => {
    await openLoaded();

    const tile = tracksTile();
    expect(within(tile).getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)).toEqual([
      'Novato · Guia do Cultivador',
      'Livre · Cursos avulsos',
      'Aluno · Solo vivo e nutrição',
      'Grower · Genética e seleção',
      'Fora de trilha',
    ]);
    expect(within(tile).getByText('4 cursos · rascunho, 6 de 18 aulas com vídeo')).toBeInTheDocument();
    expect(within(tile).getByText('3 cursos · 11 aulas · publicada')).toBeInTheDocument();
    expect(within(within(tile).getByRole('list', { name: 'Cursos fora de trilha' })).getByRole('button')).toHaveTextContent(
      'Clones e estacasSem professor · nenhuma aula · rascunho',
    );
  });

  it('publishes a draft track and unpublishes a published one', async () => {
    const { user } = await openLoaded();

    await user.click(within(tracksTile()).getByRole('button', { name: 'Publicar a trilha Genética e seleção' }));
    expect(await screen.findByText('Trilha Genética e seleção publicada.')).toBeInTheDocument();
    expect(await within(tracksTile()).findByRole('button', { name: 'Despublicar a trilha Genética e seleção' })).toBeInTheDocument();

    await user.click(within(tracksTile()).getByRole('button', { name: 'Despublicar a trilha Cursos avulsos' }));
    expect(await screen.findByText('Trilha Cursos avulsos despublicada: volta a ser rascunho.')).toBeInTheDocument();
  });

  it('says why a publication failed', async () => {
    server.use(http.post(`${academyAdminPaths.overview}/tracks/:id/publish`, () => fixtureResponse(unavailable)));
    const { user } = await openLoaded();

    await user.click(within(tracksTile()).getByRole('button', { name: 'Publicar a trilha Genética e seleção' }));
    expect(await within(tracksTile()).findByRole('alert')).toHaveTextContent('Não foi possível concluir agora. Tente de novo em instantes.');
  });

  it('creates a track, checking its title, with a level', async () => {
    const { user } = await openLoaded();

    await user.click(within(tracksTile()).getByRole('button', { name: /Nova trilha/ }));
    expect(dialog()).toHaveAccessibleName('Nova trilha');
    await user.click(within(dialog()).getByRole('button', { name: 'Criar trilha' }));
    expect(within(dialog()).getByText('Dê um título.')).toBeInTheDocument();

    await user.type(within(dialog()).getByRole('textbox', { name: 'Título' }), 'Cultivo ao ar livre');
    const level = within(dialog()).getByRole('combobox', { name: 'Nível' });
    await within(level).findByRole('option', { name: 'Aluno' });
    await user.selectOptions(level, 'aluno');
    await user.click(within(dialog()).getByRole('button', { name: 'Criar trilha' }));

    expect(await screen.findByText('Trilha Cultivo ao ar livre criada, como rascunho.')).toBeInTheDocument();
    expect(await within(tracksTile()).findByRole('heading', { name: 'Aluno · Cultivo ao ar livre' })).toBeInTheDocument();
  });

  it('edits a track, moves it and says when it changed meanwhile', async () => {
    const { user } = await openLoaded();

    await user.click(within(tracksTile()).getByRole('button', { name: 'Editar a trilha Genética e seleção' }));
    const title = within(dialog()).getByRole('textbox', { name: 'Título' });
    await user.clear(title);
    await user.type(title, 'Genética');
    await user.selectOptions(within(dialog()).getByRole('combobox', { name: 'Posição na lista' }), '1');

    server.use(http.patch(`${academyAdminPaths.overview}/tracks/:id`, () => fixtureResponse(stale)));
    await user.click(within(dialog()).getByRole('button', { name: 'Salvar trilha' }));
    expect(await within(dialog()).findByText(/Alguém mudou este item enquanto você editava/)).toBeInTheDocument();

    server.resetHandlers();
    await user.click(within(dialog()).getByRole('button', { name: 'Salvar trilha' }));
    expect(await screen.findByText('Trilha Genética salva.')).toBeInTheDocument();
    await waitFor(() => {
      expect(within(tracksTile()).getAllByRole('heading', { level: 3 })[0]).toHaveTextContent('Grower · Genética');
    });
  });

  it('deletes a track after a confirmation; its courses stay outside any track', async () => {
    const { user } = await openLoaded();

    await user.click(within(tracksTile()).getByRole('button', { name: 'Editar a trilha Solo vivo e nutrição' }));
    await user.click(within(dialog()).getByRole('button', { name: 'Excluir trilha' }));
    expect(dialog()).toHaveAccessibleName('Excluir a trilha Solo vivo e nutrição?');
    await user.click(within(dialog()).getByRole('button', { name: 'Cancelar' }));
    await user.click(within(dialog()).getByRole('button', { name: 'Excluir trilha' }));
    await user.click(within(dialog()).getByRole('button', { name: 'Excluir trilha' }));

    expect(await screen.findByText('Trilha Solo vivo e nutrição excluída. Os cursos dela ficaram fora de trilha.')).toBeInTheDocument();
    const loose = await within(tracksTile()).findByRole('list', { name: 'Cursos fora de trilha' });
    await waitFor(() => {
      expect(within(loose).getAllByRole('button')).toHaveLength(5);
    });
  });
});

describe('«Gestão › Academia»: the course editor', () => {
  it('creates a course and opens it, then builds its modules and lessons', async () => {
    const { user } = await openLoaded();

    await user.click(within(tracksTile()).getByRole('button', { name: 'Novo curso' }));
    await user.click(within(dialog()).getByRole('button', { name: 'Criar curso' }));
    expect(within(dialog()).getByText('Dê um título.')).toBeInTheDocument();
    await user.type(within(dialog()).getByRole('textbox', { name: 'Título' }), 'Luz de LED');
    await user.selectOptions(within(dialog()).getByRole('combobox', { name: 'Trilha' }), 'Guia do Cultivador');
    await user.click(within(dialog()).getByRole('button', { name: 'Criar curso' }));

    expect(await screen.findByText('Curso Luz de LED criado, como rascunho.')).toBeInTheDocument();
    expect(await screen.findByRole('dialog', { name: 'Curso Luz de LED' })).toBeInTheDocument();
    expect(within(dialog()).getByText('Rascunho · 0 de 0 aulas com vídeo')).toBeInTheDocument();
    expect(within(dialog()).getByText('Nenhum módulo ainda. Crie o primeiro abaixo.')).toBeInTheDocument();

    await user.click(within(dialog()).getByRole('button', { name: 'Adicionar módulo' }));
    expect(within(dialog()).getByText('Dê um título.')).toBeInTheDocument();
    await user.type(within(dialog()).getByRole('textbox', { name: 'Novo módulo' }), 'Espectro');
    await user.click(within(dialog()).getByRole('button', { name: 'Adicionar módulo' }));
    expect(await within(dialog()).findByText('Módulo Espectro criado.')).toBeInTheDocument();
    await user.type(within(dialog()).getByRole('textbox', { name: 'Novo módulo' }), 'Potência');
    await user.click(within(dialog()).getByRole('button', { name: 'Adicionar módulo' }));
    await within(dialog()).findByRole('heading', { name: 'Módulo 2: Potência' });

    await user.type(within(dialog()).getByRole('textbox', { name: 'Nova aula no módulo Espectro' }), 'Cores da luz');
    await user.click(within(dialog()).getByRole('button', { name: 'Adicionar aula ao módulo Espectro' }));
    expect(await within(dialog()).findByText('Aula Cores da luz criada, sem vídeo.')).toBeInTheDocument();
    await user.type(within(dialog()).getByRole('textbox', { name: 'Nova aula no módulo Espectro' }), 'Kelvin');
    await user.click(within(dialog()).getByRole('button', { name: 'Adicionar aula ao módulo Espectro' }));
    const lessons = await within(dialog()).findByRole('list', { name: 'Aulas do módulo Espectro' });
    await within(lessons).findByText('6.2 Kelvin');
    expect(within(lessons).getAllByText('sem vídeo · oculta para os alunos')).toHaveLength(2);

    // Moves: the second module up, the second lesson up.
    await user.click(within(dialog()).getByRole('button', { name: 'Subir o módulo Potência' }));
    await within(dialog()).findByRole('heading', { name: 'Módulo 1: Potência' });
    await user.click(within(dialog()).getByRole('button', { name: 'Descer o módulo Potência' }));
    await within(dialog()).findByRole('heading', { name: 'Módulo 2: Potência' });
    await user.click(within(dialog()).getByRole('button', { name: 'Subir a aula Kelvin' }));
    await within(dialog()).findByText('6.1 Kelvin');
    await user.click(within(dialog()).getByRole('button', { name: 'Descer a aula Kelvin' }));
    await within(dialog()).findByText('6.2 Kelvin');

    // Renames.
    await user.click(within(dialog()).getByRole('button', { name: 'Renomear o módulo Espectro' }));
    const moduleName = within(dialog()).getByRole('textbox', { name: 'Novo nome do módulo Espectro' });
    expect(moduleName).toHaveFocus();
    await user.click(within(dialog()).getByRole('button', { name: 'Cancelar' }));
    await user.click(within(dialog()).getByRole('button', { name: 'Renomear o módulo Espectro' }));
    await user.clear(within(dialog()).getByRole('textbox', { name: 'Novo nome do módulo Espectro' }));
    await user.type(within(dialog()).getByRole('textbox', { name: 'Novo nome do módulo Espectro' }), 'Espectro de luz');
    await user.click(within(dialog()).getByRole('button', { name: 'Salvar nome' }));
    await within(dialog()).findByRole('heading', { name: 'Módulo 1: Espectro de luz' });

    await user.click(within(dialog()).getByRole('button', { name: 'Renomear a aula Kelvin' }));
    await user.clear(within(dialog()).getByRole('textbox', { name: 'Novo nome da aula Kelvin' }));
    await user.type(within(dialog()).getByRole('textbox', { name: 'Novo nome da aula Kelvin' }), 'Temperatura de cor');
    await user.click(within(dialog()).getByRole('button', { name: 'Salvar nome' }));
    expect(await within(dialog()).findByText('Aula renomeada: Temperatura de cor.')).toBeInTheDocument();

    // Deletes, confirmed first.
    await user.click(within(dialog()).getByRole('button', { name: 'Excluir a aula Temperatura de cor' }));
    expect(screen.getByRole('dialog', { name: 'Excluir a aula Temperatura de cor?' })).toBeInTheDocument();
    await user.click(within(screen.getByRole('dialog', { name: 'Excluir a aula Temperatura de cor?' })).getByRole('button', { name: 'Cancelar' }));
    await user.click(within(dialog()).getByRole('button', { name: 'Excluir a aula Temperatura de cor' }));
    await user.click(within(screen.getByRole('dialog', { name: 'Excluir a aula Temperatura de cor?' })).getByRole('button', { name: 'Excluir' }));
    expect(await within(screen.getByRole('dialog', { name: 'Curso Luz de LED' })).findByText('Aula Temperatura de cor excluída.')).toBeInTheDocument();

    await user.click(within(dialog()).getByRole('button', { name: 'Excluir o módulo Potência' }));
    await user.click(within(screen.getByRole('dialog', { name: 'Excluir o módulo Potência?' })).getByRole('button', { name: 'Excluir' }));
    expect(await within(screen.getByRole('dialog', { name: 'Curso Luz de LED' })).findByText('Módulo Potência excluído.')).toBeInTheDocument();

    // A course with no ready video cannot be published.
    await user.click(within(dialog()).getByRole('button', { name: 'Publicar curso' }));
    expect(await within(dialog()).findByText('Para publicar, o curso precisa de ao menos uma aula com vídeo pronto.')).toHaveAttribute('role', 'alert');
    expect(within(dialog()).getByRole('link', { name: 'Abrir «Enviar aula»' })).toHaveAttribute('href', '/academia/enviar');

    await user.click(within(dialog()).getByRole('button', { name: 'Fechar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(within(tracksTile()).getByRole('button', { name: /^Luz de LED/ })).toHaveTextContent('Sem professor · 1 aula, 0 com vídeo · rascunho');
  }, 30_000);

  it('saves the course details: teacher, track and place, progression, audience and support text', async () => {
    const { user } = await openLoaded();
    const editor = await openCourse(user, /^Técnicas de Cultivo/);

    expect(editor).toHaveAccessibleName('Curso Técnicas de Cultivo');
    expect(within(editor).getByText('Publicado · 5 de 6 aulas com vídeo')).toBeInTheDocument();
    expect(within(editor).getByRole('combobox', { name: 'Professor' })).toHaveValue('0e5c8a11-2b3d-4c4e-9f5a-6b7c8d9e0a01');
    expect(within(editor).getByRole('combobox', { name: 'Posição na trilha' })).toHaveValue('3');
    expect(within(editor).getByRole('radio', { name: /Módulos em ordem/ })).toBeChecked();
    expect(await within(editor).findByRole('group', { name: 'Quem pode ver' })).toBeInTheDocument();
    expect(within(editor).getByRole('radio', { name: 'Só quem eu escolher' })).toBeChecked();

    const title = within(editor).getByRole('textbox', { name: 'Título' });
    await user.clear(title);
    await user.click(within(editor).getByRole('button', { name: 'Salvar dados do curso' }));
    expect(within(editor).getByText('Dê um título.')).toBeInTheDocument();

    await user.type(title, 'Técnicas de cultivo indoor');
    await user.selectOptions(within(editor).getByRole('combobox', { name: 'Professor' }), '@mestre_leo');
    await user.click(within(editor).getByRole('radio', { name: /Tudo livre/ }));
    await user.click(within(editor).getByRole('radio', { name: 'Todos os membros que podem ver a Academia' }));
    await user.selectOptions(within(editor).getByRole('combobox', { name: 'Texto de apoio' }), 'Treinamento de plantas');
    await user.selectOptions(within(editor).getByRole('combobox', { name: 'Posição na trilha' }), '1');
    await user.click(within(editor).getByRole('button', { name: 'Salvar dados do curso' }));

    expect(await within(editor).findByText('Dados do curso salvos.')).toBeInTheDocument();
    const saved = mockAcademyAdminState().courses.get(techniquesId);
    expect(saved).toMatchObject({
      title: 'Técnicas de cultivo indoor',
      teacher: { nickname: 'mestre_leo' },
      progression: 'free',
      audience: null,
      supportText: { title: 'Treinamento de plantas' },
      position: 1,
    });
    expect(within(editor).getByRole('combobox', { name: 'Posição na trilha' })).toHaveValue('1');

    // Out of its track, the place goes.
    await user.selectOptions(within(editor).getByRole('combobox', { name: 'Trilha' }), 'Fora de trilha (curso avulso)');
    expect(within(editor).queryByRole('combobox', { name: 'Posição na trilha' })).not.toBeInTheDocument();
    await user.selectOptions(within(editor).getByRole('combobox', { name: 'Trilha' }), 'Genética e seleção');
    expect(within(editor).getByRole('combobox', { name: 'Posição na trilha' })).toHaveValue('5');
    await user.click(within(editor).getByRole('button', { name: 'Salvar dados do curso' }));
    expect(await within(editor).findByText('Dados do curso salvos.')).toBeInTheDocument();
    expect(mockAcademyAdminState().courses.get(techniquesId)).toMatchObject({ trackId: '7d1e4a20-3b5c-4d6e-8f70-1a2b3c4d5e04', position: 5 });
  });

  it('asks for a level and plan or a role when the audience is chosen, and reloads a course that changed meanwhile', async () => {
    const { user } = await openLoaded();
    const editor = await openCourse(user, /^Técnicas de Cultivo/);
    await within(editor).findByRole('group', { name: 'Quem pode ver' });

    await user.click(within(editor).getByRole('checkbox', { name: 'A partir de um nível e um plano' }));
    await user.click(within(editor).getByRole('button', { name: 'Salvar dados do curso' }));
    expect(within(editor).getByText('Escolha um nível e um plano, ou ao menos um cargo.')).toBeInTheDocument();

    await user.click(within(editor).getByRole('checkbox', { name: 'A partir de um nível e um plano' }));
    server.use(http.patch(academyAdminPaths.course(techniquesId), () => fixtureResponse(stale)));
    await user.click(within(editor).getByRole('button', { name: 'Salvar dados do curso' }));
    expect(await within(editor).findByText(/Alguém mudou este item enquanto você editava/)).toBeInTheDocument();
  });

  it('unpublishes and publishes a course, and refuses to remove its last visible lesson', async () => {
    const { user } = await openLoaded();
    const editor = await openCourse(user, /^Técnicas de Cultivo/);

    server.use(http.delete(`${academyAdminPaths.overview}/lessons/:id`, () => fixtureResponse(lastLesson)));
    await user.click(within(editor).getByRole('button', { name: 'Excluir a aula Germinação e mudas' }));
    await user.click(within(screen.getByRole('dialog', { name: 'Excluir a aula Germinação e mudas?' })).getByRole('button', { name: 'Excluir' }));
    expect(await within(dialog()).findByText('Esta é a última aula visível de um curso publicado: despublique o curso antes.')).toBeInTheDocument();

    await user.click(within(dialog()).getByRole('button', { name: 'Despublicar' }));
    expect(await within(dialog()).findByText('Curso despublicado: os alunos não o veem mais.')).toBeInTheDocument();
    expect(within(dialog()).getByText('Rascunho · 5 de 6 aulas com vídeo')).toBeInTheDocument();
    await user.click(within(dialog()).getByRole('button', { name: 'Publicar curso' }));
    expect(await within(dialog()).findByText('Curso publicado: os alunos já o veem.')).toBeInTheDocument();
  });

  it('shows a course-empty refusal', async () => {
    server.use(http.post(`${academyAdminPaths.overview}/courses/:id/publish`, () => fixtureResponse(courseEmpty)));
    const { user } = await openLoaded();
    const editor = await openCourse(user, /^Polinização controlada/);

    await user.click(within(editor).getByRole('button', { name: 'Publicar curso' }));
    expect(await within(editor).findByText('Para publicar, o curso precisa de ao menos uma aula com vídeo pronto.')).toBeInTheDocument();
  });

  it('uploads a cover, checking its type and size first', async () => {
    const { user } = await openLoaded();
    const editor = await openCourse(user, /^Ambiente e luz/);

    expect(within(editor).getByText('Sem capa')).toBeInTheDocument();
    const input = within(editor).getByLabelText('Enviar capa');
    await userEvent.setup({ applyAccept: false }).upload(input, new File(['gif'], 'capa.gif', { type: 'image/gif' }));
    expect(within(editor).getByText('Escolha uma imagem JPEG, PNG ou WebP.')).toBeInTheDocument();
    await user.upload(input, new File([new Uint8Array(5 * 1_048_576 + 1)], 'capa.png', { type: 'image/png' }));
    expect(within(editor).getByText('A capa pode ter até 5 MB.')).toBeInTheDocument();

    await user.upload(input, new File([new Uint8Array([1, 2, 3])], 'capa.png', { type: 'image/png' }));
    expect(await within(editor).findByText('Capa salva.')).toBeInTheDocument();
    expect(within(editor).getByLabelText('Trocar capa')).toBeInTheDocument();
    expect(within(editor).queryByText('Escolha uma imagem JPEG, PNG ou WebP.')).not.toBeInTheDocument();
  });

  it('deletes a course after a confirmation', async () => {
    const { user } = await openLoaded();
    const editor = await openCourse(user, /^Clones e estacas/);

    await user.click(within(editor).getByRole('button', { name: 'Excluir curso' }));
    expect(dialog()).toHaveAccessibleName('Excluir o curso Clones e estacas?');
    await user.click(within(dialog()).getByRole('button', { name: 'Cancelar' }));
    await user.click(within(dialog()).getByRole('button', { name: 'Excluir curso' }));
    await user.click(within(dialog()).getByRole('button', { name: 'Excluir curso' }));

    expect(await screen.findByText('Curso Clones e estacas excluído.')).toBeInTheDocument();
    await waitFor(() => {
      expect(within(tracksTile()).queryByRole('list', { name: 'Cursos fora de trilha' })).not.toBeInTheDocument();
    });
  });

  it('shows a course that cannot be read, and reads it again', async () => {
    server.use(http.get(academyAdminPaths.course(techniquesId), () => HttpResponse.json(unavailable.body, { status: 503 }), { once: true }));
    const { user } = await openLoaded();

    await user.click(within(tracksTile()).getByRole('button', { name: /^Técnicas de Cultivo/ }));
    expect(await within(dialog()).findByText('Não foi possível concluir agora. Tente de novo em instantes.')).toBeInTheDocument();
    await user.click(within(dialog()).getByRole('button', { name: 'Tentar novamente' }));
    expect(await within(dialog()).findByRole('form', { name: 'Dados do curso' })).toBeInTheDocument();
  });
});
