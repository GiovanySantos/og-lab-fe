import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse, type JsonBodyType } from 'msw';
import { describe, expect, it } from 'vitest';

import notFound from '../../../contracts/library/v1/not-found.json';
import textAuthor from '../../../contracts/library/v1/text.author.json';
import textDefault from '../../../contracts/library/v1/text.default.json';
import unavailable from '../../../contracts/library/v1/unavailable.json';
import { expectFocusedPageTitle } from '../../test/pageTitle';
import { renderRoute } from '../../test/renderRoute';
import { server } from '../../test/server';
import { libraryPaths } from './api/libraryPaths';

const text = textDefault.body.text;

function serve(body: JsonBodyType, status = 200) {
  server.use(http.get(libraryPaths.text(text.id), () => HttpResponse.json(body, { status })));
}

describe('a text of the Biblioteca', () => {
  it('shows its cover, details and chapters, and opens the reader where the reader stopped', async () => {
    serve({ text: { ...text, progress: { chapterId: text.chapters[1]?.id, blockId: text.chapters[1]?.id, percent: 30 } } });
    renderRoute(`/biblioteca/${text.id}`);

    await expectFocusedPageTitle(text.title);
    expect(screen.getByText(`${text.author} · por @${text.createdBy.nickname}`)).toBeInTheDocument();
    expect(screen.getByText(text.description)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Continuar lendo' })).toHaveAttribute('href', `/biblioteca/${text.id}/ler/${text.chapters[1]?.id ?? ''}`);
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '30');

    const summary = screen.getByRole('region', { name: 'Sumário' });

    expect(within(summary).getAllByRole('link')).toHaveLength(text.chapters.length);
    expect(screen.queryByRole('link', { name: 'Editar texto' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Arquivar' })).not.toBeInTheDocument();
  });

  it('starts at the first chapter with no place saved', async () => {
    serve({ text: { ...text, progress: null } });
    renderRoute(`/biblioteca/${text.id}`);

    expect(await screen.findByRole('link', { name: 'Começar a ler' })).toHaveAttribute('href', `/biblioteca/${text.id}/ler/${text.chapters[0]?.id ?? ''}`);
  });

  it('lets its author edit it and archive it', async () => {
    const user = userEvent.setup();
    const author = textAuthor.body.text;
    let archived = false;

    serve(textAuthor.body);
    server.use(
      http.put(libraryPaths.textStatus(author.id), () => {
        archived = true;
        return HttpResponse.json({ text: { ...author, status: 'archived' } });
      }),
    );
    renderRoute(`/biblioteca/${author.id}`);

    expect(await screen.findByRole('link', { name: 'Editar texto' })).toHaveAttribute('href', `/biblioteca/${author.id}/editar`);
    expect(screen.getByText('Rascunho')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Arquivar' }));

    const dialog = await screen.findByRole('dialog', { name: 'Arquivar este texto?' });

    await user.click(within(dialog).getByRole('button', { name: 'Arquivar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(archived).toBe(true);
  });

  it('says a hidden text does not exist, and offers a retry when the load fails', async () => {
    serve(notFound.body, notFound.status);
    renderRoute(`/biblioteca/${text.id}`);
    expect(await screen.findByText('Este texto não existe ou você não tem acesso a ele.')).toBeInTheDocument();
  });

  it('offers a retry when the load fails', async () => {
    serve(unavailable.body, unavailable.status);
    renderRoute(`/biblioteca/${text.id}`);
    expect(await screen.findByText('Não foi possível carregar o texto.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument();
  });
});
