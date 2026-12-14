import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import adminCoursesDefault from '../../../../contracts/academy/v1/admin-courses.default.json';
import coverDefault from '../../../../contracts/academy/v1/cover.default.json';
import coverInvalid from '../../../../contracts/academy/v1/cover-invalid.json';
import forbidden from '../../../../contracts/admin/v1/forbidden.json';
import stale from '../../../../contracts/academy/v1/stale.json';
import videoNotShared from '../../../../contracts/academy/v1/video-not-shared.json';
import { academyHandlers } from '../../../mocks/academyHandlers';
import { adminCourses, deleteLesson } from '../../../mocks/coursesStore';
import { fixtureResponse } from '../../../mocks/sessionHandlers';
import { recordRequests } from '../../../test/authMocks';
import { expectFocusedPageTitle } from '../../../test/pageTitle';
import { renderRoute } from '../../../test/renderRoute';
import { server } from '../../../test/server';
import { adminCoursePath } from '../gestaoPaths';
import { noStaffAccessMessage } from '../api/adminErrors';
import { adminCoursePaths, courseRefusals } from './coursesApi';
import { photoMessages, prepareCover } from './coverPhoto';
// Loaded up front, so the lazy route resolves at once.
import './CoursesAdminPage';

vi.mock('./coverPhoto', async (original) => ({
  ...(await original<typeof import('./coverPhoto')>()),
  // jsdom has no canvas; `coverPhoto.test.ts` covers it.
  prepareCover: vi.fn(),
}));

const [fundamentos] = adminCoursesDefault.body.courses;
const soloVivo = adminCoursesDefault.body.courses[3];
const fundamentosId = fundamentos?.id ?? '';
const soloVivoId = soloVivo?.id ?? '';
const goodLink = 'https://drive.google.com/file/d/1OgLabNewLesson0001/view';

beforeEach(() => {
  vi.mocked(prepareCover).mockResolvedValue(coverDefault.body.cover.jpegBase64);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const courseList = () => screen.getByRole('list', { name: 'Cursos' });
const panel = () => within(screen.getByRole('region', { name: 'Curso escolhido' }));
const lessonTitles = () =>
  within(screen.getByRole('list', { name: 'Aulas, na ordem em que aparecem' }))
    .getAllByRole('listitem')
    .map((item) => item.querySelector('p')?.textContent);
const dialog = (name: string) => within(screen.getByRole('dialog', { name }));

async function open(id = fundamentosId) {
  const user = userEvent.setup();
  const rendered = renderRoute(adminCoursePath(id), { session: 'admin' });
  await screen.findByRole('list', { name: 'Cursos' });
  return { ...rendered, user };
}

/** Below `md`: one screen at a time. */
function onAPhone() {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}

describe('/gestao/cursos', () => {
  it('lists every course, drafts too, and opens the first beside the list', async () => {
    const { router } = renderRoute('/gestao/cursos', { session: 'admin' });

    await waitFor(() => {
      expect(router.state.location.pathname).toBe(adminCoursePath(fundamentosId));
    });
    await expectFocusedPageTitle('Cursos');
    expect(document.title).toBe('Cursos · Gestão · OGLAB');
    const rows = within(courseList()).getAllByRole('link');
    expect(rows.map((row) => row.textContent)).toEqual([
      'Fundamentos OG8 aulasPublicado',
      'História e cultura4 aulasPublicado',
      'Genética e pesquisa3 aulasPublicado',
      'Solo vivo1 aulaRascunho',
    ]);
    await waitFor(() => {
      expect(within(courseList()).getByRole('link', { name: /Fundamentos OG/ })).toHaveAttribute('aria-current', 'true');
    });
    expect(panel().getByRole('heading', { level: 2, name: 'Fundamentos OG' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Gestão', current: false })).toBeInTheDocument();
  });

  it('is the not-found page for anyone but an admin, with no request', async () => {
    const requests = recordRequests(adminCoursePaths.courses);
    renderRoute('/gestao/cursos');

    await expectFocusedPageTitle('Página não encontrada');
    expect(requests).toHaveLength(0);
  });

  it('shows one screen at a time on a phone', async () => {
    onAPhone();
    const user = userEvent.setup();
    const { router } = renderRoute('/gestao/cursos', { session: 'admin' });

    await screen.findByRole('list', { name: 'Cursos' });
    expect(router.state.location.pathname).toBe('/gestao/cursos');
    expect(screen.queryByRole('region', { name: 'Curso escolhido' })).not.toBeInTheDocument();

    await user.click(within(courseList()).getByRole('link', { name: /Solo vivo/ }));
    expect(panel().getByRole('heading', { level: 2, name: 'Solo vivo' })).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Cursos' })).not.toBeInTheDocument();

    await user.click(panel().getByRole('link', { name: 'Cursos' }));
    expect(courseList()).toBeInTheDocument();
  });

  it('says so when there is no course, and creates the first', async () => {
    server.use(http.get(adminCoursePaths.courses, () => HttpResponse.json({ courses: [], driveAccount: 'a@b.example' })));
    renderRoute('/gestao/cursos', { session: 'admin' });

    expect(await screen.findByText('Nenhum curso ainda.')).toBeInTheDocument();
    expect(panel().getByText('Crie o primeiro curso em «Novo curso».')).toBeInTheDocument();
  });

  it('says a course is gone when the address names none', async () => {
    await open('00000000-0000-4000-8000-000000000000');

    expect(panel().getByText('Este curso não existe mais.')).toBeInTheDocument();
  });

  it('tries again after a failure, and offers no way to who lost the role', async () => {
    const user = userEvent.setup();
    server.use(...academyHandlers({ courses: 'error', liveClasses: 'default' }));
    renderRoute('/gestao/cursos', { session: 'admin' });
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível carregar os cursos.');
    expect(panel().getByText('Os cursos não foram carregados.')).toBeInTheDocument();

    server.use(http.get(adminCoursePaths.courses, () => fixtureResponse(forbidden)));
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }));

    expect(await screen.findByText(noStaffAccessMessage)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Tentar novamente' })).not.toBeInTheDocument();
  });
});

describe('a course', () => {
  it('is created as a draft with its name, description and cover, and opens', async () => {
    const { router, user } = await open();
    const requests = recordRequests(adminCoursePaths.courses);

    await user.click(screen.getByRole('button', { name: 'Novo curso' }));
    const form = dialog('Novo curso');
    expect(form.getByLabelText('Nome do curso')).toHaveFocus();
    await user.type(form.getByLabelText('Nome do curso'), '  Colheita  ');
    await user.type(form.getByLabelText(/^Descrição curta/), 'O ponto certo.');
    await user.upload(form.getByLabelText('Arquivo da foto de capa'), new File(['x'], 'capa.jpg', { type: 'image/jpeg' }));
    expect(await form.findByRole('img', { name: 'Capa escolhida' })).toBeInTheDocument();
    await user.click(form.getByRole('button', { name: 'Criar curso' }));

    expect(await screen.findByText('Curso Colheita criado.')).toBeInTheDocument();
    await waitFor(() => {
      expect(panel().getByRole('heading', { level: 2, name: 'Colheita' })).toBeInTheDocument();
    });
    await expect(requests[0]?.json()).resolves.toEqual({
      title: 'Colheita',
      description: 'O ponto certo.',
      coverJpegBase64: coverDefault.body.cover.jpegBase64,
    });
    expect(router.state.location.pathname).toBe(adminCoursePath(adminCourses().at(-1)?.id ?? ''));
    // With no lesson it cannot be published.
    expect(panel().getByText('Adicione uma aula para poder publicar.')).toBeInTheDocument();
    expect(panel().getByRole('button', { name: 'Publicar curso' })).toBeDisabled();
  });

  it('is not sent without a name', async () => {
    const { user } = await open();
    const requests = recordRequests(adminCoursePaths.course(fundamentosId));

    await user.click(panel().getByRole('button', { name: 'Editar curso' }));
    const form = dialog('Editar curso');
    await user.clear(form.getByLabelText('Nome do curso'));
    await user.click(form.getByRole('button', { name: 'Salvar' }));

    expect(form.getByLabelText('Nome do curso')).toHaveAccessibleDescription('Informe o nome do curso.');
    expect(form.getByLabelText('Nome do curso')).toHaveFocus();
    expect(requests).toHaveLength(0);
  });

  it('keeps its cover when edited, unless it is removed', async () => {
    const { user } = await open();
    const requests = recordRequests(adminCoursePaths.course(fundamentosId));

    await user.click(panel().getByRole('button', { name: 'Editar curso' }));
    await dialog('Editar curso').findByRole('img', { name: 'Capa escolhida' });
    await user.click(dialog('Editar curso').getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText('Curso salvo.')).toBeInTheDocument();

    await user.click(panel().getByRole('button', { name: 'Editar curso' }));
    await user.click(dialog('Editar curso').getByRole('button', { name: 'Remover foto' }));
    expect(dialog('Editar curso').getByText('Sem foto')).toBeInTheDocument();
    expect(dialog('Editar curso').getByRole('button', { name: 'Escolher foto' })).toHaveFocus();
    await user.click(dialog('Editar curso').getByRole('button', { name: 'Salvar' }));
    await waitFor(() => {
      expect(adminCourses()[0]?.coverVersion).toBeNull();
    });

    const data = { title: fundamentos?.title, description: fundamentos?.description };
    await expect(Promise.all(requests.map((request): Promise<unknown> => request.json()))).resolves.toEqual([
      data,
      { ...data, coverJpegBase64: null },
    ]);
  });

  it('explains a photo it cannot use, its own checks and the server alike', async () => {
    const { user } = await open();
    await user.click(panel().getByRole('button', { name: 'Editar curso' }));
    const form = dialog('Editar curso');
    const input = form.getByLabelText('Arquivo da foto de capa');

    vi.mocked(prepareCover).mockRejectedValueOnce(new Error('broken'));
    await user.upload(input, new File(['x'], 'quebrada.png', { type: 'image/png' }));
    expect(await form.findByText(photoMessages.unreadable)).toBeInTheDocument();

    await userEvent.setup({ applyAccept: false }).upload(input, new File(['x'], 'capa.gif', { type: 'image/gif' }));
    expect(form.getByText(photoMessages.type)).toBeInTheDocument();

    server.use(http.patch(adminCoursePaths.course(fundamentosId), () => fixtureResponse(coverInvalid)));
    await user.upload(input, new File(['x'], 'capa.png', { type: 'image/png' }));
    await user.click(form.getByRole('button', { name: 'Salvar' }));
    expect(await form.findByText(courseRefusals.coverInvalid.text)).toBeInTheDocument();
    expect(form.queryByText(photoMessages.type)).not.toBeInTheDocument();
  });

  it('is not sent without the photo still being prepared', async () => {
    const { user } = await open();
    const requests = recordRequests(adminCoursePaths.course(fundamentosId));
    let ready: (jpegBase64: string) => void = () => undefined;
    vi.mocked(prepareCover).mockReturnValueOnce(
      new Promise((resolve) => {
        ready = resolve;
      }),
    );
    await user.click(panel().getByRole('button', { name: 'Editar curso' }));
    const form = dialog('Editar curso');
    await user.upload(form.getByLabelText('Arquivo da foto de capa'), new File(['x'], 'capa.jpg', { type: 'image/jpeg' }));

    await user.click(form.getByRole('button', { name: 'Salvar' }));
    expect(form.getByText(photoMessages.preparing)).toBeInTheDocument();
    expect(requests).toHaveLength(0);

    ready('/9j/nova');
    await waitFor(() => {
      expect(form.queryByText(photoMessages.preparing)).not.toBeInTheDocument();
    });
    await user.click(form.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => {
      expect(requests).toHaveLength(1);
    });
    await expect(requests[0]?.json()).resolves.toMatchObject({ coverJpegBase64: '/9j/nova' });
  });

  it('forgets a photo still being prepared when the cover is removed', async () => {
    const { user } = await open();
    let ready: (jpegBase64: string) => void = () => undefined;
    vi.mocked(prepareCover).mockReturnValueOnce(
      new Promise((resolve) => {
        ready = resolve;
      }),
    );
    await user.click(panel().getByRole('button', { name: 'Editar curso' }));
    const form = dialog('Editar curso');
    await user.upload(form.getByLabelText('Arquivo da foto de capa'), new File(['x'], 'capa.jpg', { type: 'image/jpeg' }));
    await user.click(form.getByRole('button', { name: 'Remover foto' }));
    ready('/9j/nova');
    await act(() => Promise.resolve());

    expect(form.getByText('Sem foto')).toBeInTheDocument();
    expect(form.getByRole('button', { name: 'Escolher foto' })).toBeInTheDocument();
  });

  it('says when its saved photo does not load, and tries again', async () => {
    const { user } = await open();
    server.use(
      http.get(adminCoursePaths.cover(fundamentosId), () => HttpResponse.json({ error: 'x' }, { status: 503 }), { once: true }),
    );
    await user.click(panel().getByRole('button', { name: 'Editar curso' }));
    const form = dialog('Editar curso');

    expect(await form.findByText('A foto não carregou.')).toBeInTheDocument();
    await user.click(form.getByRole('button', { name: 'Carregar de novo' }));
    expect(await form.findByRole('img', { name: 'Capa escolhida' })).toBeInTheDocument();
    expect(form.getByRole('button', { name: 'Trocar foto' })).toHaveFocus();
  });

  it('takes no more than 200 lessons, and says so', async () => {
    const [lesson] = fundamentos?.lessons ?? [];
    server.use(
      http.get(adminCoursePaths.courses, () =>
        HttpResponse.json({
          ...adminCoursesDefault.body,
          courses: [
            {
              ...fundamentos,
              lessons: Array.from({ length: 200 }, (_, index) => ({
                ...lesson,
                id: `1b000000-1111-4111-8111-${String(index).padStart(12, '0')}`,
              })),
            },
          ],
        }),
      ),
    );
    await open();

    expect(panel().getByText('Um curso tem no máximo 200 aulas.')).toBeInTheDocument();
    expect(panel().getByRole('button', { name: 'Adicionar aula' })).toBeDisabled();
  });

  it('is published and taken back to draft', async () => {
    const { user } = await open(soloVivoId);
    expect(panel().getByText('Só admins veem este curso até você publicar.')).toBeInTheDocument();

    await user.click(panel().getByRole('button', { name: 'Publicar curso' }));
    expect(await screen.findByText('Curso publicado.')).toBeInTheDocument();
    expect(within(courseList()).getByRole('link', { name: /Solo vivo/ })).toHaveTextContent('Publicado');

    await user.click(panel().getByRole('button', { name: 'Voltar para rascunho' }));
    expect(await screen.findByText('Curso voltou para rascunho.')).toBeInTheDocument();
    expect(adminCourses()[3]?.status).toBe('draft');
  });

  it('explains a publication the server refuses', async () => {
    const { user } = await open(soloVivoId);
    // Someone else deleted its only lesson meanwhile.
    deleteLesson(soloVivo?.lessons[0]?.id ?? '');

    await user.click(panel().getByRole('button', { name: 'Publicar curso' }));

    expect(await screen.findByText(courseRefusals.courseEmpty.text)).toBeInTheDocument();
    expect(await panel().findByText('Nenhuma aula ainda.')).toBeInTheDocument();
  });

  it('is deleted after a confirmation that says what is lost', async () => {
    const { user } = await open(soloVivoId);

    await user.click(panel().getByRole('button', { name: 'Excluir curso' }));
    const confirm = within(screen.getByRole('dialog', { name: 'Excluir o curso «Solo vivo»?' }));
    expect(confirm.getByText(/o progresso dos membros neste curso serão perdidos/)).toBeInTheDocument();
    await user.click(confirm.getByRole('button', { name: 'Excluir curso' }));

    expect(await screen.findByText('Curso Solo vivo excluído.')).toBeInTheDocument();
    await waitFor(() => {
      expect(within(courseList()).getAllByRole('link')).toHaveLength(3);
    });
    expect(adminCourses()).toHaveLength(3);
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Novo curso' })).toHaveFocus();
    });
  });
});

describe('a lesson', () => {
  async function openNewLesson(id = soloVivoId) {
    const opened = await open(id);
    await opened.user.click(panel().getByRole('button', { name: 'Adicionar aula' }));
    return { ...opened, form: dialog('Adicionar aula') };
  }

  it('is added with a title and a link that was checked', async () => {
    const { form, user } = await openNewLesson();
    const checks = recordRequests(adminCoursePaths.videoCheck);

    await user.type(form.getByLabelText('Título da aula'), 'Compostagem');
    await user.type(form.getByLabelText('Link do Google Drive'), goodLink);
    await user.click(form.getByRole('button', { name: 'Adicionar' }));
    expect(form.getByLabelText('Link do Google Drive')).toHaveAccessibleDescription('Verifique o link antes de salvar.');

    await user.click(form.getByRole('button', { name: 'Verificar link' }));
    expect(await form.findByText('Vídeo verificado: aula-gravada.mp4 · 15:15')).toBeInTheDocument();
    await expect(checks[0]?.json()).resolves.toEqual({ videoUrl: goodLink });
    await user.click(form.getByRole('button', { name: 'Adicionar' }));

    expect(await screen.findByText('Aula adicionada.')).toBeInTheDocument();
    expect(lessonTitles()).toEqual(['O que é solo vivo', 'Compostagem']);
  });

  it('must be checked again when the link changes', async () => {
    const { form, user } = await openNewLesson();

    await user.type(form.getByLabelText('Título da aula'), 'Compostagem');
    await user.type(form.getByLabelText('Link do Google Drive'), goodLink);
    await user.click(form.getByRole('button', { name: 'Verificar link' }));
    await form.findByText(/^Vídeo verificado/);
    await user.type(form.getByLabelText('Link do Google Drive'), '?usp=sharing');

    expect(form.queryByText(/^Vídeo verificado/)).not.toBeInTheDocument();
  });

  it('forgets the first check while the same link is checked again', async () => {
    const { form, user } = await openNewLesson();

    await user.type(form.getByLabelText('Link do Google Drive'), goodLink);
    await user.click(form.getByRole('button', { name: 'Verificar link' }));
    await form.findByText(/^Vídeo verificado/);
    // The file is no longer shared.
    server.use(http.post(adminCoursePaths.videoCheck, () => fixtureResponse(videoNotShared)));
    await user.click(form.getByRole('button', { name: 'Verificar link' }));

    expect(await form.findByText(courseRefusals.notShared.text)).toBeInTheDocument();
    expect(form.queryByText(/^Vídeo verificado/)).not.toBeInTheDocument();
  });

  it.each([
    ['privado', courseRefusals.notShared.text],
    ['documento', courseRefusals.notPlayable.text],
    ['processando', courseRefusals.notReady.text],
    ['publico', courseRefusals.public.text],
  ])('explains what to fix in Drive: %s', async (word, text) => {
    const { form, user } = await openNewLesson();

    await user.type(form.getByLabelText('Link do Google Drive'), `https://drive.google.com/file/d/1${word}00000000/view`);
    await user.click(form.getByRole('button', { name: 'Verificar link' }));

    expect(await form.findByText(text)).toBeInTheDocument();
  });

  it('refuses another address before asking the server', async () => {
    const { form, user } = await openNewLesson();
    const checks = recordRequests(adminCoursePaths.videoCheck);

    await user.type(form.getByLabelText('Link do Google Drive'), 'https://youtu.be/abc');
    await user.click(form.getByRole('button', { name: 'Verificar link' }));

    expect(form.getByLabelText('Link do Google Drive')).toHaveAccessibleDescription(/^Este não é o link de um arquivo/);
    expect(form.getByLabelText('Link do Google Drive')).toHaveFocus();
    expect(checks).toHaveLength(0);
  });

  it('says whom to share the file with, and copies it', async () => {
    const { form, user } = await openNewLesson();
    const address = adminCoursesDefault.body.driveAccount;

    expect(form.getByText(address)).toBeInTheDocument();
    await user.click(form.getByRole('button', { name: 'Copiar o endereço' }));
    expect(await form.findByText('Endereço copiado.')).toBeInTheDocument();
    await expect(navigator.clipboard.readText()).resolves.toBe(address);

    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValueOnce(new Error('denied'));
    await user.click(form.getByRole('button', { name: 'Copiar o endereço' }));
    expect(await form.findByText('Não foi possível copiar. Selecione o endereço e copie.')).toBeInTheDocument();
  });

  it('keeps its checked video when only the title changes', async () => {
    const { user } = await open(soloVivoId);

    await user.click(panel().getByRole('button', { name: 'Editar: O que é solo vivo' }));
    const form = dialog('Editar aula');
    expect(form.getByText(/^Vídeo verificado/)).toBeInTheDocument();
    await user.clear(form.getByLabelText('Título da aula'));
    await user.click(form.getByRole('button', { name: 'Salvar' }));
    expect(form.getByLabelText('Título da aula')).toHaveAccessibleDescription('Informe o título da aula.');

    await user.type(form.getByLabelText('Título da aula'), 'Solo vivo na prática');
    await user.click(form.getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText('Aula salva.')).toBeInTheDocument();
    expect(lessonTitles()).toEqual(['Solo vivo na prática']);
  });

  it('shows why it was not saved', async () => {
    const { user } = await open(soloVivoId);
    server.use(...academyHandlers({ courses: 'default', liveClasses: 'default', videos: 'error' }));

    await user.click(panel().getByRole('button', { name: 'Editar: O que é solo vivo' }));
    await user.click(dialog('Editar aula').getByRole('button', { name: 'Salvar' }));

    expect(await dialog('Editar aula').findByText(courseRefusals.videoUnavailable.text)).toBeInTheDocument();
  });

  it('moves up and down, with focus kept on the lesson', async () => {
    const { user } = await open();
    expect(panel().queryByRole('button', { name: 'Subir: Introdução' })).toBeDisabled();

    await user.click(panel().getByRole('button', { name: 'Descer: Introdução' }));
    expect(await screen.findByText('«Introdução» agora é a aula 2 de 8.')).toBeInTheDocument();
    expect(lessonTitles().slice(0, 3)).toEqual(['Conceitos básicos', 'Introdução', 'Ferramentas essenciais']);
    expect(panel().getByRole('button', { name: 'Descer: Introdução' })).toHaveFocus();

    // Back at the top there is no «Subir»: focus goes to the other button.
    await user.click(panel().getByRole('button', { name: 'Subir: Introdução' }));
    await waitFor(() => {
      expect(lessonTitles()[0]).toBe('Introdução');
    });
    expect(panel().getByRole('button', { name: 'Descer: Introdução' })).toHaveFocus();
  });

  it('does not move over a list that changed meanwhile, and reads it again', async () => {
    const { user } = await open();
    server.use(http.put(adminCoursePaths.lessonOrder(fundamentosId), () => fixtureResponse(stale)));
    const reads = recordRequests(adminCoursePaths.courses);

    await user.click(panel().getByRole('button', { name: 'Descer: Introdução' }));

    expect(await screen.findByText(courseRefusals.stale.text)).toBeInTheDocument();
    expect(lessonTitles()[0]).toBe('Introdução');
    await waitFor(() => {
      expect(reads).toHaveLength(1);
    });
  });

  it('is deleted after a confirmation, and focus goes to «Adicionar aula»', async () => {
    const { user } = await open();

    await user.click(panel().getByRole('button', { name: 'Excluir: Conclusão' }));
    const confirm = within(screen.getByRole('dialog', { name: 'Excluir a aula «Conclusão»?' }));
    await user.click(confirm.getByRole('button', { name: 'Excluir aula' }));

    expect(await screen.findByText('Aula excluída.')).toBeInTheDocument();
    expect(lessonTitles()).toHaveLength(7);
    await waitFor(() => {
      expect(panel().getByRole('button', { name: 'Adicionar aula' })).toHaveFocus();
    });
  });

  it('stays when it is the only one of a published course', async () => {
    const { user } = await open(soloVivoId);
    await user.click(panel().getByRole('button', { name: 'Publicar curso' }));
    await screen.findByText('Curso publicado.');

    await user.click(panel().getByRole('button', { name: 'Excluir: O que é solo vivo' }));
    const confirm = within(screen.getByRole('dialog'));
    await user.click(confirm.getByRole('button', { name: 'Excluir aula' }));

    expect(await confirm.findByText(courseRefusals.lastLesson.text)).toBeInTheDocument();
  });

  it('cannot be added while the videos are not set up, and the list says why', async () => {
    server.use(...academyHandlers({ courses: 'default', liveClasses: 'default', videos: 'not-set-up' }));
    await open(soloVivoId);

    expect(screen.getByText(/falta a chave do Google Drive/)).toBeInTheDocument();
    expect(panel().getByRole('button', { name: 'Adicionar aula' })).toBeDisabled();
    expect(panel().getByRole('button', { name: 'Editar: O que é solo vivo' })).toBeDisabled();
  });
});
