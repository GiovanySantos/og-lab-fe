import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import nicknameRequired from '../../../../contracts/library/v1/nickname-required.json';
import rateLimited from '../../../../contracts/media/v1/rate-limited.json';
import { expectFocusedPageTitle } from '../../../test/pageTitle';
import { makePdf } from '../../../test/makePdf';
import { renderRoute } from '../../../test/renderRoute';
import { server } from '../../../test/server';
import { UnreadableImageError, reduceImage } from '../../media/reduceImage';
import { libraryPaths } from '../api/libraryPaths';
import { readImportFile } from './readFile';

vi.mock('../../media/reduceImage', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../media/reduceImage')>();
  return { ...actual, reduceImage: vi.fn() };
});

vi.mock('./readFile', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./readFile')>();
  return { ...actual, readImportFile: vi.fn(actual.readImportFile) };
});

afterEach(() => {
  vi.mocked(reduceImage).mockReset();
});

const markdown = ['# Solo vivo', 'O solo é *vida*.', '', '## Minhocas', 'Elas arejam.', '', '# Compostagem', 'Restos viram adubo.'].join('\n');
const fileInput = () => screen.getByLabelText('Arquivo do texto');

async function openImport() {
  renderRoute('/biblioteca/enviar', { session: 'admin' });
  await expectFocusedPageTitle('Enviar texto para a Biblioteca');
}

describe('sending a file to the Biblioteca', () => {
  it('reads a Markdown file on the device, lets the Professor review the chapters and publishes it', async () => {
    const user = userEvent.setup();
    await openImport();
    expect(screen.getByRole('note')).toHaveTextContent('A Biblioteca aceita só arquivos de texto.');
    expect(within(screen.getByRole('list', { name: 'Formatos aceitos' })).getAllByRole('listitem').map((item) => item.textContent)).toEqual(['PDF', 'EPUB', 'DOCX', 'TXT', 'Markdown']);
    expect(screen.getByRole('link', { name: /Prefere escrever aqui/ })).toHaveAttribute('href', '/biblioteca/novo');

    await user.upload(fileInput(), new File([markdown], 'guia_do_solo.md', { type: 'text/markdown' }));
    expect(await screen.findByText(/2 capítulos e 10 palavras/)).toBeInTheDocument();
    expect(screen.getByLabelText('Título')).toHaveValue('guia do solo');
    expect(screen.getByRole('button', { name: 'Trocar arquivo' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Enviar e conferir' }));
    await expectFocusedPageTitle('guia do solo');
    const chapters = screen.getByRole('region', { name: 'Capítulos achados' });
    expect(within(chapters).getAllByRole('button', { name: /^\d/ }).map((button) => button.textContent)).toEqual(['1Solo vivo', '2Compostagem']);
    const preview = screen.getByRole('region', { name: 'Solo vivo' });
    expect(within(preview).getByText('vida')).toHaveProperty('tagName', 'EM');
    expect(within(preview).getByRole('heading', { name: 'Minhocas' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'O que entrou' })).toHaveTextContent('2 capítulos');

    // Split before «Minhocas»: the heading names the new chapter.
    await user.click(screen.getByRole('button', { name: 'Dividir capítulo aqui' }));
    const splits = screen.getAllByRole('button', { name: 'Começar um capítulo aqui' });
    await user.click(splits[0] ?? document.body);
    expect(within(chapters).getAllByRole('button', { name: /^\d/ }).map((button) => button.textContent)).toEqual(['1Solo vivo', '2Minhocas', '3Compostagem']);
    expect(screen.getByLabelText('Nome do capítulo')).toHaveValue('Minhocas');

    // Rename it, then merge it with «Compostagem».
    await user.clear(screen.getByLabelText('Nome do capítulo'));
    await user.type(screen.getByLabelText('Nome do capítulo'), 'Bichos do solo{Enter}');
    await user.click(screen.getByRole('button', { name: 'Juntar com o próximo' }));
    expect(within(chapters).getAllByRole('button', { name: /^\d/ }).map((button) => button.textContent)).toEqual(['1Solo vivo', '2Bichos do solo']);
    await user.click(within(chapters).getByRole('button', { name: /Solo vivo/ }));
    expect(screen.getByLabelText('Nome do capítulo')).toHaveValue('Solo vivo');

    await user.click(screen.getByRole('button', { name: 'Publicar na Biblioteca' }));
    expect(await screen.findByRole('link', { name: /Bichos do solo/ })).toBeInTheDocument();
    await expectFocusedPageTitle('guia do solo');
  });

  it('cleans a PDF, warns about the pages that are only an image, sends its images and saves a draft', async () => {
    const user = userEvent.setup();
    vi.mocked(reduceImage).mockResolvedValueOnce(new Blob([new Uint8Array(64)], { type: 'image/webp' })).mockRejectedValueOnce(new UnreadableImageError('no'));
    const body = (y: number, text: string) => ({ x: 72, y, size: 11, text });
    const pdf = makePdf({
      title: 'Pragas',
      pages: [
        { texts: [body(800, 'Pragas - 1'), { x: 72, y: 760, size: 22, text: 'Ácaros' }, body(700, 'Pontos claros na folha.'), body(40, '1')] },
        { texts: [body(800, 'Pragas - 2'), body(700, 'Lave a folha.'), body(40, '2')], images: [{ name: 'Folha', x: 72, y: 300, width: 200, height: 150, pixels: 30 }] },
        { images: [{ name: 'Foto', x: 0, y: 0, width: 595, height: 842, pixels: 30, rgb: [9, 9, 9] }] },
        { texts: [body(800, 'Pragas - 4'), body(700, 'Fim.'), body(40, '4')] },
      ],
    });
    await openImport();
    await user.upload(fileInput(), new File([new Uint8Array(pdf)], 'pragas.pdf', { type: 'application/pdf' }));
    expect(await screen.findByText(/1 capítulo, \d+ palavras e 2 imagens/)).toBeInTheDocument();
    expect(screen.getByLabelText('Título')).toHaveValue('Pragas');
    await user.click(screen.getByRole('button', { name: 'Enviar e conferir' }));
    await expectFocusedPageTitle('Pragas');

    const report = screen.getByRole('region', { name: 'O que entrou' });
    expect(within(report).getByText('cabeçalhos e rodapés repetidos')).toBeInTheDocument();
    expect(within(report).getByText('números de página')).toBeInTheDocument();
    expect(within(report).getByRole('note')).toHaveTextContent('Página 3 é só imagem.');
    expect(screen.getByRole('img', { name: 'tem páginas sem texto' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Salvar rascunho' }));
    expect(await screen.findByLabelText('Título do capítulo')).toHaveValue('Ácaros');
    await expectFocusedPageTitle('Pragas');
    // The image this browser could not open was left out; the other one was sent.
    expect(reduceImage).toHaveBeenCalledTimes(2);
  });

  it('tells the page a long PDF is at while it reads, for the file chosen last', async () => {
    const heard: ((page: number, pages: number) => void)[] = [];
    vi.mocked(readImportFile).mockImplementation((_file, _limit, onPage) => {
      if (onPage !== undefined) {
        heard.push(onPage);
      }
      return new Promise(() => undefined);
    });
    const user = userEvent.setup();
    await openImport();

    await user.upload(fileInput(), new File(['%PDF'], 'primeira.pdf'));
    await user.upload(fileInput(), new File(['%PDF'], 'apostila.pdf'));
    expect(screen.getByRole('status')).toHaveTextContent('Lendo «apostila.pdf» no seu aparelho…');
    heard[0]?.(9, 10);
    heard[1]?.(3, 152);

    expect(await screen.findByText('Lendo «apostila.pdf» no seu aparelho… Página 3 de 152.')).toBeInTheDocument();
    vi.mocked(readImportFile).mockReset();
  });

  it('refuses a format it does not read, and asks for a file before going on', async () => {
    const user = userEvent.setup({ applyAccept: false });
    await openImport();
    await user.click(screen.getByRole('button', { name: 'Enviar e conferir' }));
    expect(await screen.findByText('Escolha um arquivo para enviar.')).toBeInTheDocument();
    expect(screen.getByText('Dê um título ao texto.')).toBeInTheDocument();
    await user.upload(fileInput(), new File(['x'], 'texto.odt'));
    expect(await screen.findByRole('alert')).toHaveTextContent('A Biblioteca lê só PDF, EPUB, DOCX, TXT e Markdown.');
  });

  it('takes 50 MB on a phone, and tells of the computer\'s 200 MB', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    const user = userEvent.setup();
    const handout = () => {
      const file = new File(['# Apostila\ntexto'], 'apostila.md');
      Object.defineProperty(file, 'size', { value: 80 * 1024 * 1024 });
      return file;
    };

    try {
      await openImport();
      expect(screen.getByText('Um arquivo por vez, até 50 MB.')).toBeInTheDocument();
      await user.upload(fileInput(), handout());
      expect(await screen.findByRole('alert')).toHaveTextContent('O arquivo passa de 50 MB. Divida-o e envie em partes. No computador, o limite é 200 MB.');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('reads a handout of 80 MB on a computer', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(pointer: fine)' }));
    const user = userEvent.setup();
    const handout = new File(['# Apostila\ntexto'], 'apostila.md');
    Object.defineProperty(handout, 'size', { value: 80 * 1024 * 1024 });

    try {
      await openImport();
      expect(screen.getByText('Um arquivo por vez, até 200 MB.')).toBeInTheDocument();
      await user.upload(fileInput(), handout);
      expect(await screen.findByText(/«apostila\.md»/)).toBeInTheDocument();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('takes a dropped file, keeps what was typed, and goes back to the form from the review', async () => {
    const user = userEvent.setup();
    await openImport();
    await user.type(screen.getByLabelText('Tema (opcional)'), 'Cultivo');
    const zone = screen.getByText('Arraste o arquivo para cá').parentElement ?? document.body;
    fireEvent.dragOver(zone);
    expect(zone).toHaveAttribute('data-dragging', 'true');
    fireEvent.dragLeave(zone);
    fireEvent.drop(zone, { dataTransfer: { files: [new File(['Um parágrafo.'], 'notas.txt', { type: 'text/plain' })] } });
    expect(await screen.findByText(/1 capítulo e 2 palavras/)).toBeInTheDocument();
    expect(screen.getByLabelText('Tema (opcional)')).toHaveValue('Cultivo');
    expect(screen.getByLabelText('Título')).toHaveValue('notas');

    await user.click(screen.getByRole('button', { name: 'Enviar e conferir' }));
    await user.click(await screen.findByRole('button', { name: '‹ Arquivo e dados' }));
    expect(await screen.findByLabelText('Título')).toHaveValue('notas');
    expect(screen.getByLabelText('Tema (opcional)')).toHaveValue('Cultivo');
  });

  it('says when sending stops after the text exists, and does not send it twice', async () => {
    const user = userEvent.setup();
    vi.mocked(reduceImage).mockResolvedValue(new Blob([new Uint8Array(64)], { type: 'image/webp' }));
    server.use(http.post('/media/images', () => HttpResponse.json(rateLimited.body, { status: rateLimited.status, headers: { 'Retry-After': '60' } })));
    const pdf = makePdf({ pages: [{ texts: [{ x: 72, y: 700, size: 11, text: 'Texto da página.' }], images: [{ name: 'A', x: 72, y: 300, width: 100, height: 100, pixels: 30 }] }] });
    await openImport();
    await user.upload(fileInput(), new File([new Uint8Array(pdf)], 'a.pdf'));
    await screen.findByText(/1 capítulo/);
    await user.click(screen.getByRole('button', { name: 'Enviar e conferir' }));
    await user.click(await screen.findByRole('button', { name: 'Publicar na Biblioteca' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('O envio parou no meio: Muitas imagens seguidas. Aguarde um pouco e tente de novo. O texto ficou como rascunho');
    expect(within(alert).getByRole('link', { name: 'Abrir o rascunho no editor' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Publicar na Biblioteca' })).toBeDisabled();
  });

  it('sends a Professor without a nickname to the profile', async () => {
    const user = userEvent.setup();
    server.use(http.post(libraryPaths.texts, () => HttpResponse.json(nicknameRequired.body, { status: nicknameRequired.status })));
    await openImport();
    await user.upload(fileInput(), new File(['Texto.'], 'a.txt'));
    await screen.findByText(/1 capítulo/);
    await user.click(screen.getByRole('button', { name: 'Enviar e conferir' }));
    await user.click(await screen.findByRole('button', { name: 'Salvar rascunho' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Defina seu apelido no Perfil antes de criar um texto.');
    expect(within(alert).getByRole('link', { name: 'Ir para o Perfil' })).toHaveAttribute('href', '/perfil');
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Salvar rascunho' })).toBeEnabled();
    });
  });
});
