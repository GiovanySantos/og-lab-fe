import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';

import textsDefault from '../../../contracts/library/v1/texts.default.json';
import unavailable from '../../../contracts/library/v1/unavailable.json';
import { expectFocusedPageTitle } from '../../test/pageTitle';
import { renderRoute } from '../../test/renderRoute';
import { server } from '../../test/server';
import { libraryPaths } from './api/libraryPaths';
import { resetMockLibrary } from '../../mocks/libraryHandlers';
import { textOnlyNote } from './libraryText';

const [solo, genetica] = textsDefault.body.texts;

describe('the Biblioteca shelf', () => {
  it('shows the covers, the topics and «Continuar lendo» to whoever may read', async () => {
    const user = userEvent.setup();

    server.use(http.get(libraryPaths.texts, () => HttpResponse.json(textsDefault.body)));
    renderRoute('/biblioteca');

    await expectFocusedPageTitle('Biblioteca');
    expect(document.title).toBe('Biblioteca · OGLAB');

    const shelf = await screen.findByRole('region', { name: 'Estante' });

    const links = within(shelf).getAllByRole('link');

    expect(links).toHaveLength(textsDefault.body.texts.length);
    textsDefault.body.texts.forEach((text, index) => {
      expect(links[index]).toHaveTextContent(text.title);
    });
    expect(within(shelf).getByText(textOnlyNote)).toBeInTheDocument();

    const reading = screen.getByRole('region', { name: 'Continuar lendo' });

    expect(within(reading).getByRole('link', { name: solo?.title ?? '' })).toHaveAttribute(
      'href',
      `/biblioteca/${solo?.id ?? ''}/ler/${solo?.progress?.chapterId ?? ''}`,
    );
    expect(within(reading).getByRole('progressbar', { name: `Progresso de ${solo?.title ?? ''}` })).toHaveAttribute('aria-valuenow', '42');
    // A text read to the end is not «Continuar lendo».
    expect(within(reading).getAllByRole('listitem')).toHaveLength(1);

    await user.click(within(shelf).getByRole('button', { name: 'Genética' }));
    expect(within(shelf).getByRole('button', { name: 'Genética' })).toHaveAttribute('aria-pressed', 'true');
    expect(within(shelf).getAllByRole('link')).toHaveLength(1);
    expect(within(shelf).getByRole('link', { name: new RegExp(genetica?.title ?? '') })).toBeInTheDocument();

    // A student is no Professor: no «Meus textos», no «Escrever texto».
    expect(screen.queryByRole('link', { name: 'Escrever texto' })).not.toBeInTheDocument();
  });

  it('says so when the shelf is empty, and offers a retry when it fails', async () => {
    const user = userEvent.setup();

    resetMockLibrary('empty');
    renderRoute('/biblioteca');
    expect(await screen.findByText('Nenhum texto na estante ainda.')).toBeInTheDocument();

    server.use(http.get(libraryPaths.texts, () => HttpResponse.json(unavailable.body, { status: unavailable.status })));
    renderRoute('/biblioteca');

    const alert = await screen.findByText('Não foi possível carregar a estante.');

    server.resetHandlers();
    server.use(http.get(libraryPaths.texts, () => HttpResponse.json(textsDefault.body)));
    await user.click(within(alert.closest('section') ?? document.body).getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findAllByRole('region', { name: 'Estante' })).not.toHaveLength(0);
  });

  it('gives a Professor «Meus textos» and «Escrever texto»', async () => {
    const user = userEvent.setup();

    renderRoute('/biblioteca', { session: 'admin' });

    const write = await screen.findByRole('link', { name: 'Escrever texto' });

    expect(write).toHaveAttribute('href', '/biblioteca/novo');
    await user.click(screen.getByRole('link', { name: 'Meus textos' }));

    const mine = await screen.findByRole('region', { name: 'Meus textos' });

    expect(within(mine).getByText('Você ainda não escreveu nenhum texto.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Meus textos' })).toHaveAttribute('aria-current', 'page');
  });
});
