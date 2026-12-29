import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import notFound from '../../../../contracts/library/v1/not-found.json';
import stale from '../../../../contracts/library/v1/stale.json';
import textAuthor from '../../../../contracts/library/v1/text.author.json';
import unavailable from '../../../../contracts/library/v1/unavailable.json';
import { renderRoute } from '../../../test/renderRoute';
import { server } from '../../../test/server';
import { UnreadableImageError, reduceImage } from '../../media/reduceImage';
import { libraryPaths } from '../api/libraryPaths';
import { type ImportedText, ImportRefusedError, emptyReport } from '../import/importModel';
import { readImportFile } from '../import/readFile';
import { readPdfPages } from '../import/readPdfPages';

vi.mock('../../media/reduceImage', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../media/reduceImage')>();
  return { ...actual, reduceImage: vi.fn() };
});

vi.mock('../import/readFile', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../import/readFile')>();
  return { ...actual, readImportFile: vi.fn(actual.readImportFile) };
});

vi.mock('../import/readPdfPages', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../import/readPdfPages')>();
  return { ...actual, readPdfPages: vi.fn() };
});

beforeEach(() => {
  vi.mocked(reduceImage).mockImplementation((file) => Promise.resolve(new Blob([file], { type: 'image/webp' })));
});

afterEach(() => {
  vi.mocked(reduceImage).mockReset();
  vi.mocked(readPdfPages).mockReset();
});

const editor = () => screen.getByRole('textbox', { name: 'Texto' });
const status = () => screen.getAllByRole('status')[0];

/** Pastes as a browser does, with the HTML and the plain text of the clipboard. */
function paste(html: string, plain = '', files: File[] = []) {
  fireEvent.paste(editor(), { clipboardData: { getData: (type: string) => (type === 'text/html' ? html : plain), files } });
}

/** Puts the caret at the end of `node`. */
function caretIn(node: Node) {
  editor().focus();
  const range = document.createRange();
  range.selectNodeContents(node);
  range.collapse(false);
  window.getSelection()?.removeAllRanges();
  window.getSelection()?.addRange(range);
}

async function newText(user: ReturnType<typeof userEvent.setup>, title = 'Pragas') {
  renderRoute('/biblioteca/novo', { session: 'admin' });
  await user.type(await screen.findByPlaceholderText('Título do texto'), title);
}

async function saved() {
  await waitFor(
    () => {
      expect(status()).toHaveTextContent(/salvo agora|atualizado agora/);
    },
    { timeout: 5000 },
  );
}

const pdfText = (pdf: ImportedText['pdf']): ImportedText => ({
  title: 'O Guia',
  author: '',
  source: 'pdf',
  chapters: [{ title: 'O Guia', blocks: [{ kind: 'paragraph', text: 'Texto separado.', emphasis: [], image: null }] }],
  report: emptyReport,
  ...(pdf === undefined ? {} : { pdf }),
});

const pages: ImportedText = {
  title: 'O Guia',
  author: '',
  source: 'pdf',
  chapters: [
    { title: 'Início', blocks: [{ kind: 'page', text: 'GUIA', emphasis: [], image: new Blob(['1'], { type: 'image/webp' }) }] },
    { title: 'Módulo 1 · Raízes', blocks: [{ kind: 'page', text: 'MÓDULO 1\nRaízes', emphasis: [], image: new Blob(['2'], { type: 'image/webp' }) }] },
  ],
  report: emptyReport,
};

describe('the writer', () => {
  it('starts with the help and which PDF to use, saves a pasted text by itself and publishes it', async () => {
    const user = userEvent.setup();
    await newText(user);

    const help = screen.getByRole('region', { name: 'Qual PDF usar' });
    expect(within(help).getByText('Recomendado')).toBeInTheDocument();
    expect(within(help).getByText('Não recomendado')).toBeInTheDocument();
    expect(screen.getAllByText('Ainda nenhum. Sem títulos, o texto todo vira um capítulo só.').length).toBeGreaterThan(0);

    caretIn(editor());
    paste('<h1>Por que prevenir</h1><p>A planta <b>forte</b> resiste.</p><h2>Sinais</h2><ul><li>Pontos</li></ul><h1>Ácaros</h1><p>Pequenos.</p><img src="https://x/y.png">');
    expect(await screen.findByText(/Colado: 2 títulos viraram capítulos; 1 imagem não veio/)).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Qual PDF usar' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Por que prevenir/ }).length).toBeGreaterThan(0);

    await saved();
    expect(editor().querySelector('h1')?.getAttribute('data-chapter')).toMatch(/^[0-9a-f-]{36}$/);
    expect(editor().querySelector('p')?.getAttribute('data-block')).toMatch(/^[0-9a-f-]{36}$/);

    await user.click(screen.getByRole('button', { name: 'Publicar' }));
    const dialog = await screen.findByRole('dialog', { name: /Publicar/ });
    expect(within(dialog).getByText(/2 capítulos/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Publicar agora' }));
    expect(await screen.findByRole('heading', { name: 'Pragas', level: 1 }, { timeout: 5000 })).toBeInTheDocument();
  });

  it('pastes a plain sentence where the caret is, and formats with the toolbar', async () => {
    const user = userEvent.setup();
    await newText(user);
    const first = document.createElement('p');
    first.textContent = 'Primeiro ';
    editor().replaceChildren(first);
    caretIn(first);
    paste('', 'e mais');
    expect(first.textContent).toBe('Primeiro e mais');

    caretIn(first);
    fireEvent.click(screen.getByRole('button', { name: 'Subtítulo' }));
    expect(editor().querySelector('h2')).toHaveTextContent('Primeiro e mais');
    caretIn(editor().querySelector('h2') ?? editor());
    fireEvent.click(screen.getByRole('button', { name: 'Capítulo' }));
    expect(editor().querySelector('h1')).toHaveTextContent('Primeiro e mais');

    const body = document.createElement('p');
    body.textContent = 'corpo do texto';
    editor().append(body);
    caretIn(body);
    fireEvent.click(screen.getByRole('button', { name: 'Lista' }));
    expect(editor().querySelector('ul li')).toHaveTextContent('corpo do texto');
    fireEvent.click(screen.getByRole('button', { name: 'Mais ▾' }));
    caretIn(editor().querySelector('li') ?? editor());
    fireEvent.click(within(screen.getByRole('group', { name: 'Mais formatos' })).getByRole('button', { name: 'Citação' }));
    expect(editor().querySelector('blockquote')).toHaveTextContent('corpo do texto');
    await user.click(screen.getByRole('button', { name: 'Mais ▾' }));
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('group', { name: 'Mais formatos' })).not.toBeInTheDocument();

    const words = editor().querySelector('blockquote p')?.firstChild;
    if (words === null || words === undefined) {
      throw new Error('no words');
    }
    const range = document.createRange();
    range.setStart(words, 0);
    range.setEnd(words, 5);
    window.getSelection()?.removeAllRanges();
    window.getSelection()?.addRange(range);
    fireEvent.click(screen.getByRole('button', { name: 'Negrito' }));
    expect(editor().querySelector('strong')).toHaveTextContent('corpo');
    fireEvent.click(screen.getByRole('button', { name: 'Itálico' }));
    expect(editor().querySelector('em')).toHaveTextContent('corpo');
    await saved();
  });

  it('adds an image and says when it cannot open one', async () => {
    const user = userEvent.setup();
    await newText(user);
    await user.upload(screen.getByLabelText('Imagem para o texto'), new File(['x'], 'folha.png', { type: 'image/png' }));
    await waitFor(() => {
      expect(editor().querySelector('figure[data-image]')).not.toBeNull();
    });
    expect(screen.getByText(/1 imagem/)).toBeInTheDocument();

    vi.mocked(reduceImage).mockRejectedValueOnce(new UnreadableImageError('x'));
    await user.upload(screen.getByLabelText('Imagem para o texto'), new File(['x'], 'heic.heic', { type: 'image/heic' }));
    expect(await screen.findByText('Não conseguimos abrir esta imagem. Tente outra foto.')).toBeInTheDocument();
  });

  it('opens a text file into the page, and says why a file is refused', async () => {
    const user = userEvent.setup({ applyAccept: false });
    renderRoute('/biblioteca/novo', { session: 'admin' });
    await user.upload(await screen.findByLabelText('Arquivo do texto'), new File(['# Solo\nO solo é *vida*.\n\n# Água\nRegue.'], 'guia_do_solo.md', { type: 'text/markdown' }));
    expect(await screen.findByText(/«guia_do_solo\.md»: 2 capítulos/)).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Título do texto')).toHaveValue('guia do solo');
    expect(editor().querySelectorAll('h1')).toHaveLength(2);

    await user.upload(screen.getByLabelText('Arquivo do texto'), new File(['x'], 'foto.jpg', { type: 'image/jpeg' }));
    expect(await screen.findByText('A Biblioteca lê só PDF, EPUB, DOCX, TXT e Markdown.')).toBeInTheDocument();
    vi.mocked(readImportFile).mockRejectedValueOnce(new Error('boom'));
    await user.upload(screen.getByLabelText('Arquivo do texto'), new File(['x'], 'a.txt', { type: 'text/plain' }));
    expect(await screen.findByText('Não foi possível ler este arquivo.')).toBeInTheDocument();
  });

  it('asks before a designed PDF comes in: its pages as images, keeping search and audio, or its text anyway', async () => {
    const user = userEvent.setup();
    renderRoute('/biblioteca/novo', { session: 'admin' });
    const input = await screen.findByLabelText('Arquivo do texto');
    const guide = new File(['%PDF'], 'O Guia.pdf', { type: 'application/pdf' });

    vi.mocked(readImportFile).mockResolvedValueOnce(pdfText({ kind: 'designed', pages: 2, parts: 'os 1 módulos' }));
    await user.upload(input, guide);
    let dialog = await screen.findByRole('dialog', { name: '«O Guia» é um PDF diagramado' });
    expect(within(dialog).getByText(/cada uma das 2 páginas entra como imagem, igual ao original, e os 1 módulos aparecem no sumário/)).toBeInTheDocument();
    expect(within(dialog).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'marcar trechos e escrever notas',
      'aumentar a letra ou trocar as cores da página: ela fica como foi feita, e o zoom perde nitidez',
    ]);
    expect(within(dialog).getByText(/Buscar palavras e ouvir em áudio continuam funcionando/)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Escolher outro arquivo' })).toHaveFocus();
    expect(editor().textContent).toBe('');

    await user.click(within(dialog).getByRole('button', { name: 'Separar só o texto mesmo assim' }));
    expect(await screen.findByText('Texto separado.')).toBeInTheDocument();

    vi.mocked(readImportFile).mockResolvedValueOnce(pdfText({ kind: 'designed', pages: 2, parts: null }));
    vi.mocked(readPdfPages).mockImplementationOnce((_file, _title, withText, onPage) => {
      expect(withText).toBe(true);
      onPage?.(1, 2);
      return Promise.resolve(pages);
    });
    await user.upload(input, guide);
    dialog = await screen.findByRole('dialog', { name: '«O Guia» é um PDF diagramado' });
    await user.click(within(dialog).getByRole('button', { name: 'Usar as páginas como imagem' }));
    expect(await screen.findByText('«O Guia.pdf»: 2 páginas entraram como imagem, em 2 capítulos. O texto de cada página fica guardado para a busca e o áudio.')).toBeInTheDocument();
    const figures = editor().querySelectorAll('figure[data-page]');
    expect(figures).toHaveLength(2);
    expect(figures[1]?.getAttribute('data-page-text')).toBe('MÓDULO 1\nRaízes');
    expect(Array.from(editor().querySelectorAll('h1'), (heading) => heading.textContent)).toContain('Módulo 1 · Raízes');
    await saved();
  });

  it('says what a scanned PDF loses, and lets the Professor choose another file', async () => {
    const user = userEvent.setup();
    renderRoute('/biblioteca/novo', { session: 'admin' });
    const input = await screen.findByLabelText('Arquivo do texto');
    const scan = new File(['%PDF'], 'apostila.pdf', { type: 'application/pdf' });
    const click = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => undefined);

    vi.mocked(readImportFile).mockResolvedValueOnce({ ...pdfText({ kind: 'scanned', pages: 3, parts: null }), chapters: [] });
    await user.upload(input, scan);
    let dialog = await screen.findByRole('dialog', { name: '«apostila» é um PDF escaneado' });
    expect(within(dialog).getAllByRole('listitem').map((item) => item.textContent).slice(0, 2)).toEqual(['buscar palavras', 'ouvir em áudio']);
    expect(within(dialog).queryByRole('button', { name: 'Separar só o texto mesmo assim' })).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Escolher outro arquivo' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(click).toHaveBeenCalled();
    click.mockRestore();

    vi.mocked(readImportFile).mockResolvedValueOnce({ ...pdfText({ kind: 'scanned', pages: 3, parts: null }), chapters: [] });
    vi.mocked(readPdfPages).mockRejectedValueOnce(new ImportRefusedError('Este PDF tem 301 páginas.'));
    await user.upload(input, scan);
    dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Usar as páginas como imagem' }));
    expect(await screen.findByText('Este PDF tem 301 páginas.')).toBeInTheDocument();

    vi.mocked(readImportFile).mockResolvedValueOnce({ ...pdfText({ kind: 'scanned', pages: 3, parts: null }), chapters: [] });
    vi.mocked(readPdfPages).mockRejectedValueOnce(new Error('canvas'));
    await user.upload(input, scan);
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Usar as páginas como imagem' }));
    expect(await screen.findByText('Não foi possível desenhar as páginas deste PDF.')).toBeInTheDocument();

    vi.mocked(readImportFile).mockResolvedValueOnce({ ...pdfText({ kind: 'scanned', pages: 301, parts: null }), chapters: [] });
    await user.upload(input, scan);
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Usar as páginas como imagem' }));
    expect(await screen.findByText(/ficaria com mais de 300 imagens/)).toBeInTheDocument();

    vi.mocked(readImportFile).mockResolvedValueOnce({ ...pdfText({ kind: 'scanned', pages: 1, parts: null }), chapters: [] });
    vi.mocked(readPdfPages).mockResolvedValueOnce({ ...pages, chapters: [{ title: 'Início', blocks: [{ kind: 'page', text: '', emphasis: [], image: new Blob(['1']) }] }] });
    vi.mocked(reduceImage).mockRejectedValueOnce(new UnreadableImageError('x'));
    await user.upload(input, scan);
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Usar as páginas como imagem' }));
    expect(await screen.findByText(/0 páginas entraram como imagem, em 1 capítulo\. 1 página não veio/)).toBeInTheDocument();

    vi.mocked(readImportFile).mockResolvedValueOnce({ ...pdfText({ kind: 'scanned', pages: 1, parts: null }), chapters: [] });
    await user.upload(input, scan);
    expect(await screen.findByText(/Se continuar, a única página entra como imagem/)).toBeInTheDocument();
  });
});

describe('editing a saved text', () => {
  async function created(user: ReturnType<typeof userEvent.setup>) {
    await newText(user, 'Secagem');
    const body = document.createElement('p');
    body.textContent = 'Seque devagar.';
    editor().replaceChildren(body);
    fireEvent.input(editor());
    await saved();
  }

  it('loads the text whole, holds a published text’s changes until «Atualizar», and moves it back to draft', { timeout: 20_000 }, async () => {
    const user = userEvent.setup();
    await created(user);
    await user.click(screen.getByRole('button', { name: 'Publicar' }));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Publicar agora' }));
    await screen.findByRole('heading', { name: 'Secagem', level: 1 }, { timeout: 5000 });
    await user.click(screen.getByRole('link', { name: 'Editar texto' }));

    expect(await screen.findByText('Seque devagar.')).toBeInTheDocument();
    expect(status()).toHaveTextContent('Publicado');
    expect(screen.getByRole('button', { name: 'Atualizar' })).toBeDisabled();
    const more = document.createElement('p');
    more.textContent = 'E guarde no escuro.';
    editor().append(more);
    fireEvent.input(editor());
    expect(status()).toHaveTextContent('Alterações ainda não enviadas aos leitores');
    await user.click(screen.getByRole('button', { name: 'Atualizar' }));
    await saved();

    await user.click(screen.getByRole('button', { name: /^Mais ações do texto/ }));
    await user.click(screen.getByRole('menuitem', { name: 'Dados do texto' }));
    const details = await screen.findByRole('dialog');
    await user.click(within(details).getByRole('button', { name: 'Cancelar' }));
    await user.click(screen.getByRole('button', { name: /^Mais ações do texto/ }));
    await user.click(screen.getByRole('menuitem', { name: 'Voltar a rascunho' }));
    await waitFor(() => {
      expect(status()).toHaveTextContent('Rascunho');
    });
  });

  it('offers to reload when someone else saved first, and deletes the text', { timeout: 20_000 }, async () => {
    const user = userEvent.setup();
    await created(user);
    server.use(http.put('/library/texts/:textId/chapters/:chapterId', () => HttpResponse.json(stale.body, { status: stale.status })));
    const more = document.createElement('p');
    more.textContent = 'Mais.';
    editor().append(more);
    fireEvent.input(editor());
    expect(await screen.findByRole('button', { name: 'Recarregar' }, { timeout: 5000 })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Mais ações do texto/ }));
    await user.click(screen.getByRole('menuitem', { name: 'Excluir texto' }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Excluir este texto?' })).getByRole('button', { name: 'Excluir' }));
    expect(await screen.findByRole('region', { name: 'Meus textos' }, { timeout: 5000 })).toBeInTheDocument();
  });

  it('says when the text is missing, failed to load or is someone else’s', async () => {
    const id = textAuthor.body.text.id;
    server.use(http.get(libraryPaths.text(id), () => HttpResponse.json(notFound.body, { status: notFound.status })));
    renderRoute(`/biblioteca/${id}/editar`, { session: 'admin' });
    expect(await screen.findByText('Este texto não existe ou você não tem acesso a ele.')).toBeInTheDocument();

    server.use(http.get(libraryPaths.text(id), () => HttpResponse.json(unavailable.body, { status: unavailable.status })));
    renderRoute(`/biblioteca/${id}/editar`, { session: 'admin' });
    expect(await screen.findByText('Não foi possível carregar o texto.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument();

    server.use(http.get(libraryPaths.text(id), () => HttpResponse.json({ text: { ...textAuthor.body.text, canEdit: false, chapters: [] } })));
    renderRoute(`/biblioteca/${id}/editar`, { session: 'admin' });
    expect(await screen.findByText('Só quem escreveu este texto pode editá-lo.')).toBeInTheDocument();
  });
});
