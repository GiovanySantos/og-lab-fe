import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import nicknameRequired from '../../../../contracts/library/v1/nickname-required.json';
import stale from '../../../../contracts/library/v1/stale.json';
import textDefault from '../../../../contracts/library/v1/text.default.json';
import { expectFocusedPageTitle } from '../../../test/pageTitle';
import { renderRoute } from '../../../test/renderRoute';
import { server } from '../../../test/server';
import { libraryPaths } from '../api/libraryPaths';
import { UnreadableImageError, reduceImage } from '../../media/reduceImage';

vi.mock('../../media/reduceImage', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../media/reduceImage')>();
  return { ...actual, reduceImage: vi.fn() };
});

afterEach(() => {
  vi.mocked(reduceImage).mockReset();
});

/** An admin writes a new text in the mock, as a Professor would, and lands in its editor. */
async function writeText(user: ReturnType<typeof userEvent.setup>) {
  renderRoute('/biblioteca/novo', { session: 'admin' });
  await expectFocusedPageTitle('Escrever texto');
  await user.type(screen.getByLabelText('Título'), 'Secagem e cura');
  await user.type(screen.getByLabelText('Tema (opcional)'), 'Pós-colheita');
  await user.click(screen.getByRole('radio', { name: 'Vinho' }));
  await user.click(screen.getByRole('button', { name: 'Criar e escrever' }));
  await expectFocusedPageTitle('Secagem e cura');
}

describe('the Professor\'s editor', () => {
  it('creates a text, writes a chapter with bold and a list, and publishes it', async () => {
    const user = userEvent.setup();

    await writeText(user);
    expect(screen.getByText('Este texto ainda não tem capítulos.')).toBeInTheDocument();

    await user.type(screen.getByLabelText('Novo capítulo'), 'Quando colher');
    await user.click(screen.getByRole('button', { name: '+ Novo capítulo' }));
    expect(await screen.findByLabelText('Título do capítulo')).toHaveValue('Quando colher');

    await user.click(screen.getByRole('button', { name: '+ Parágrafo' }));
    await user.keyboard('Os tricomas leitosos');
    await user.click(screen.getByRole('button', { name: 'Negrito' }));
    await user.click(screen.getByRole('button', { name: '+ Lista' }));
    await user.keyboard('Lupa{Enter}Tesoura');
    expect(screen.getByLabelText('Bloco 1, Parágrafo')).toHaveValue('Os tricomas leitosos****');
    await user.clear(screen.getByLabelText('Bloco 1, Parágrafo'));
    await user.type(screen.getByLabelText('Bloco 1, Parágrafo'), 'Os **tricomas** leitosos');
    expect(screen.getByRole('button', { name: 'Publicar capítulo' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText(/^Salvo às/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Publicar capítulo' }));
    expect(await screen.findByRole('button', { name: 'Voltar a rascunho' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Publicar texto' }));
    await waitFor(() => {
      expect(screen.getAllByText('Publicado').length).toBeGreaterThan(1);
    });

    await user.click(screen.getByRole('link', { name: 'Ver como aluno' }));
    expect(await screen.findByText('tricomas')).toHaveProperty('tagName', 'STRONG');
    expect(screen.getByText('Tesoura')).toBeInTheDocument();
  });

  it('refuses an empty block before sending, and moves and removes blocks', async () => {
    const user = userEvent.setup();

    await writeText(user);
    await user.type(screen.getByLabelText('Novo capítulo'), 'Um');
    await user.click(screen.getByRole('button', { name: '+ Novo capítulo' }));
    await screen.findByLabelText('Título do capítulo');
    await user.click(screen.getByRole('button', { name: '+ Título' }));
    await user.click(screen.getByRole('button', { name: '+ Citação' }));
    await user.keyboard('Uma citação');
    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText('Bloco 1: Título: o bloco está vazio.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Subir o bloco 2' }));
    expect(screen.getByLabelText('Bloco 1, Citação')).toHaveValue('Uma citação');
    await user.click(screen.getByRole('button', { name: 'Remover o bloco 2' }));
    await user.selectOptions(screen.getByLabelText('Tipo do bloco 1'), 'note');
    expect(screen.getByLabelText('Bloco 1, Nota do Professor')).toHaveValue('Uma citação');
    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText(/^Salvo às/)).toBeInTheDocument();
  });

  it('offers to reload a chapter that changed elsewhere', async () => {
    const user = userEvent.setup();

    await writeText(user);
    await user.type(screen.getByLabelText('Novo capítulo'), 'Um');
    await user.click(screen.getByRole('button', { name: '+ Novo capítulo' }));
    await screen.findByLabelText('Título do capítulo');
    server.use(http.put(/\/library\/texts\/[^/]+\/chapters\/[^/]+$/, () => HttpResponse.json(stale.body, { status: stale.status })));
    await user.click(screen.getByRole('button', { name: '+ Parágrafo' }));
    await user.keyboard('Texto');
    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText('Este capítulo mudou em outro lugar desde que você abriu.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Recarregar o capítulo' }));
    await waitFor(() => {
      expect(screen.queryByLabelText('Bloco 1, Parágrafo')).not.toBeInTheDocument();
    });
  });

  it('lets the author choose who reads, and refuses a choice with nobody', async () => {
    const user = userEvent.setup();

    await writeText(user);
    await user.click(screen.getByRole('button', { name: 'Dados do texto' }));

    const dialog = await screen.findByRole('dialog', { name: 'Dados do texto' });

    expect(await within(dialog).findByRole('radio', { name: 'Todos os membros que podem ver a Biblioteca' })).toBeChecked();
    await user.click(within(dialog).getByRole('radio', { name: 'Só quem eu escolher' }));
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    expect(within(dialog).getByText('Escolha um nível e um plano, ou ao menos um cargo.')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('checkbox', { name: 'A partir de um nível e um plano' }));
    await user.selectOptions(within(dialog).getByLabelText('Nível mínimo'), 'Grower');
    await user.selectOptions(within(dialog).getByLabelText('Plano mínimo'), 'Médio');
    await user.click(within(dialog).getByRole('checkbox', { name: 'Mestre' }));
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Dados do texto' })).not.toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Dados do texto' }));

    const again = await screen.findByRole('dialog', { name: 'Dados do texto' });

    expect(await within(again).findByRole('radio', { name: 'Só quem eu escolher' })).toBeChecked();
    expect(within(again).getByLabelText('Nível mínimo')).toHaveValue('grower');
    expect(within(again).getByLabelText('Plano mínimo')).toHaveValue('intermediate');
    expect(within(again).getByRole('checkbox', { name: 'Mestre' })).toBeChecked();
    await user.click(within(again).getByRole('checkbox', { name: 'A partir de um nível e um plano' }));
    expect(within(again).getByText('Quem tiver um destes cargos:')).toBeInTheDocument();
  });

  it('adds an image block, sent for the library, and saves it with a caption', async () => {
    const user = userEvent.setup();

    vi.mocked(reduceImage).mockRejectedValueOnce(new UnreadableImageError('no')).mockResolvedValueOnce(new Blob([new Uint8Array(64)], { type: 'image/webp' }));
    await writeText(user);
    await user.type(screen.getByLabelText('Novo capítulo'), 'Com foto');
    await user.click(screen.getByRole('button', { name: '+ Novo capítulo' }));
    await screen.findByLabelText('Título do capítulo');

    const input = document.querySelector<HTMLInputElement>('input[type=file]');

    expect(input).not.toBeNull();
    await user.upload(input ?? document.createElement('input'), new File(['x'], 'foto.heic', { type: 'image/heic' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível abrir esta imagem.');
    await user.upload(input ?? document.createElement('input'), new File(['x'], 'foto.jpg', { type: 'image/jpeg' }));
    await user.type(await screen.findByLabelText('Bloco 1, Imagem: legenda'), 'Tricomas');
    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText(/^Salvo às/)).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('keeps the rule a text has when the choices cannot load', async () => {
    const user = userEvent.setup();

    server.use(http.get(libraryPaths.audiences, () => HttpResponse.json({ error: 'down' }, { status: 503 })));
    await writeText(user);
    await user.click(screen.getByRole('button', { name: 'Dados do texto' }));

    const dialog = await screen.findByRole('dialog', { name: 'Dados do texto' });

    expect(await within(dialog).findByText(/Fica valendo todos os membros que podem ver a Biblioteca\./)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Dados do texto' })).not.toBeInTheDocument();
    });
  });

  it('edits the details and deletes the text', async () => {
    const user = userEvent.setup();

    await writeText(user);
    await user.click(screen.getByRole('button', { name: 'Dados do texto' }));

    const dialog = await screen.findByRole('dialog', { name: 'Dados do texto' });
    const title = within(dialog).getByLabelText('Título');

    await user.clear(title);
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    expect(within(dialog).getByText('Dê um título ao texto.')).toBeInTheDocument();
    await user.type(title, 'Cura lenta');
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Cura lenta' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Dados do texto' })).toHaveFocus();

    await user.click(screen.getByRole('button', { name: 'Excluir texto' }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Excluir este texto?' })).getByRole('button', { name: 'Excluir' }));
    expect(await screen.findByRole('region', { name: 'Meus textos' })).toBeInTheDocument();
  });

  it('asks for a nickname first, and keeps a text from anyone who did not write it', async () => {
    const user = userEvent.setup();

    server.use(http.post(libraryPaths.texts, () => HttpResponse.json(nicknameRequired.body, { status: nicknameRequired.status })));
    renderRoute('/biblioteca/novo', { session: 'admin' });
    await user.click(await screen.findByRole('button', { name: 'Criar e escrever' }));
    expect(screen.getByText('Dê um título ao texto.')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Título'), 'T');
    await user.click(screen.getByRole('button', { name: 'Criar e escrever' }));
    expect(await screen.findByRole('link', { name: 'Ir para o Perfil' })).toBeInTheDocument();
  });

  it('keeps a text from anyone who did not write it', async () => {
    server.use(http.get(libraryPaths.text(textDefault.body.text.id), () => HttpResponse.json(textDefault.body)));
    renderRoute(`/biblioteca/${textDefault.body.text.id}/editar`);
    expect(await screen.findByText('Só quem escreveu este texto pode editá-lo.')).toBeInTheDocument();
  });
});
