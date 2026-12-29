import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse, type JsonBodyType } from 'msw';
import { describe, expect, it, vi } from 'vitest';

import forbidden from '../../../../contracts/library/v1/forbidden.json';
import marksEmpty from '../../../../contracts/library/v1/marks.empty.json';
import notebookDefault from '../../../../contracts/library/v1/notebook.default.json';
import reviewsDefault from '../../../../contracts/library/v1/reviews.default.json';
import reviewsEmpty from '../../../../contracts/library/v1/reviews.empty.json';
import textsDefault from '../../../../contracts/library/v1/texts.default.json';
import unavailable from '../../../../contracts/library/v1/unavailable.json';
import { expectFocusedPageTitle } from '../../../test/pageTitle';
import { renderRoute } from '../../../test/renderRoute';
import { server } from '../../../test/server';
import { libraryPaths } from '../api/libraryPaths';

const marks = notebookDefault.body.marks;

function serve(body: JsonBodyType, status = 200) {
  server.use(http.get(libraryPaths.marks, () => HttpResponse.json(body, { status })));
}

describe('«Meu caderno»', () => {
  it('shows every mark by text and chapter, and filters them', async () => {
    const user = userEvent.setup();

    serve(notebookDefault.body);
    renderRoute('/biblioteca/caderno');
    await expectFocusedPageTitle('Meu caderno');
    expect(document.title).toBe('Meu caderno · Biblioteca · OGLAB');

    const list = await screen.findByRole('region', { name: 'Marcações' });

    expect(within(list).getByRole('heading', { level: 3, name: 'Solo vivo na prática' })).toBeInTheDocument();
    expect(within(list).getAllByRole('heading', { level: 4 }).map((heading) => heading.textContent)).toEqual(['Por que solo vivo', 'Montando o substrato']);
    expect(within(list).getAllByRole('listitem')).toHaveLength(4);
    expect(within(list).getByText('Este trecho mudou no texto depois que você o marcou.')).toBeInTheDocument();
    expect(within(list).getByRole('link', { name: 'Abrir o capítulo' })).toHaveAttribute('href', `/biblioteca/${marks[0]?.textId ?? ''}/ler/${marks[0]?.chapterId ?? ''}`);
    expect(within(list).getAllByRole('link', { name: 'Abrir no texto' })[0]).toHaveAttribute(
      'href',
      `/biblioteca/${marks[1]?.textId ?? ''}/ler/${marks[1]?.chapterId ?? ''}?bloco=${marks[1]?.blockId ?? ''}`,
    );
    expect(within(list).getByText('· Tópico: Solo é organismo')).toBeInTheDocument();

    const filters = screen.getByRole('region', { name: 'Filtros' });

    await user.click(within(filters).getByRole('button', { name: /Revisar/ }));
    expect(within(list).getAllByRole('listitem')).toHaveLength(1);
    await user.click(within(filters).getByRole('button', { name: /Revisar/ }));
    await user.click(within(filters).getByRole('button', { name: /Só os tópicos fixados/ }));
    expect(within(list).getAllByRole('listitem')).toHaveLength(1);
    await user.click(within(filters).getByRole('button', { name: /Só os tópicos fixados/ }));
    await user.click(within(filters).getByRole('button', { name: /Solo vivo na prática/ }));
    expect(within(filters).getByRole('button', { name: /Solo vivo na prática/ })).toHaveAttribute('aria-pressed', 'true');
    expect(within(list).getAllByRole('listitem')).toHaveLength(4);
    await user.click(within(filters).getByRole('button', { name: /Solo vivo na prática/ }));
    await user.type(within(list).getByRole('searchbox', { name: 'Buscar no caderno' }), 'girassol');
    expect(within(list).getByRole('status')).toHaveTextContent('Nenhuma marcação com esses filtros.');
  });

  it('tells an empty notebook', async () => {
    serve(marksEmpty.body);
    renderRoute('/biblioteca/caderno');
    expect(await screen.findByText('Seu caderno está vazio.')).toBeInTheDocument();
  });

  it('tells a reader who may not mark, with no retry', async () => {
    serve(forbidden.body, 403);
    renderRoute('/biblioteca/caderno');
    expect(await screen.findByText('Seu acesso ainda não inclui marcar e anotar na Biblioteca.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Tentar/ })).not.toBeInTheDocument();
  });

  it('tells a failure, and reads again', async () => {
    const user = userEvent.setup();

    serve(unavailable.body, 503);
    renderRoute('/biblioteca/caderno');
    expect(await screen.findByText('Não foi possível carregar o caderno.')).toBeInTheDocument();
    serve(notebookDefault.body);
    await user.click(screen.getByRole('button', { name: /Tentar/ }));
    expect(await screen.findByRole('region', { name: 'Marcações' })).toBeInTheDocument();
  });

  it('is linked from the shelf for a reader who may mark', async () => {
    serve(notebookDefault.body);
    server.use(http.get(libraryPaths.texts, () => HttpResponse.json(textsDefault.body)));
    renderRoute('/biblioteca');
    expect(await screen.findByRole('link', { name: 'Meu caderno' })).toHaveAttribute('href', '/biblioteca/caderno');
  });

  it('links to the day\'s review, and downloads the filtered notebook as Markdown or PDF', async () => {
    const user = userEvent.setup();
    const saved: { name: string; type: string; size: number }[] = [];

    vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => {
      saved.push({ name: '', type: blob instanceof Blob ? blob.type : '', size: blob instanceof Blob ? blob.size : 0 });
      return 'blob:caderno';
    });
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      const last = saved.at(-1);
      if (last !== undefined) {
        last.name = this.download;
      }
    });
    serve(notebookDefault.body);
    server.use(http.get(libraryPaths.reviews, () => HttpResponse.json(reviewsDefault.body)));
    renderRoute('/biblioteca/caderno');

    expect(await screen.findByRole('link', { name: 'Revisar 2 de hoje' })).toHaveAttribute('href', '/biblioteca/caderno/revisao');
    await user.click(screen.getByRole('button', { name: 'Baixar em Markdown' }));
    await user.click(within(screen.getByRole('region', { name: 'Filtros' })).getByRole('button', { name: /Revisar/ }));
    await user.click(screen.getByRole('button', { name: 'Baixar em PDF' }));
    expect(saved.map(({ name, type }) => [name, type])).toEqual([
      ['meu-caderno.md', 'text/markdown;charset=utf-8'],
      ['meu-caderno.pdf', 'application/pdf'],
    ]);
    vi.restoreAllMocks();
  });

  it('says the review is done when nothing is due', async () => {
    serve(notebookDefault.body);
    server.use(http.get(libraryPaths.reviews, () => HttpResponse.json(reviewsEmpty.body)));
    renderRoute('/biblioteca/caderno');
    expect(await screen.findByRole('link', { name: 'Revisão em dia' })).toBeInTheDocument();
  });
});
