import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { describe, expect, it } from 'vitest';

import pinnedDefault from '../../../contracts/diaries/v1/pinned.default.json';
import { diaryPaths } from '../diarios/api/diariesApi';
import { diaryPath } from '../diarios/diaryPaths';
import { resetMockDiaries } from '../../mocks/diariesHandlers';
import { renderRoute } from '../../test/renderRoute';
import { server } from '../../test/server';

const northern = pinnedDefault.body.diary.id;

describe('Início › «Diário fixado»', () => {
  it('shows the pinned diary as one link: name, nickname, strains and its last message', async () => {
    const { router } = renderRoute('/');

    const link = await screen.findByRole('link', { name: 'Diário fixado Northern Lights no armário' });
    expect(link).toHaveAttribute('href', diaryPath(northern));
    expect(within(link).getByText('por @aninha')).toBeInTheDocument();
    expect(within(link).getByText('Northern Lights', { selector: 'span.truncate' })).toBeInTheDocument();
    expect(
      await within(link).findByText('Responderam bem ao LST: copa mais plana, todas as pontas na mesma altura.'),
    ).toHaveClass('line-clamp-3');
    expect(within(link).getByText('Última mensagem')).toBeInTheDocument();
    expect(link).toHaveAccessibleDescription(/^por @aninha.*Última mensagem.*@aninha · 09\/12\/2026 \d{2}:\d{2}$/);
    expect(within(link).queryByText(', tem novidade')).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Diário fixado' })).toContainElement(link);

    await userEvent.setup().click(link);
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(diaryPath(northern));
    });
  });

  it('shows the dot, with its hidden text, when the diary has news', async () => {
    server.use(
      http.get(diaryPaths.pinned, () => HttpResponse.json({ diary: { ...pinnedDefault.body.diary, hasNew: true } })),
    );
    renderRoute('/');

    expect(await screen.findByRole('link', { name: 'Diário fixado Northern Lights no armário , tem novidade' })).toBeInTheDocument();
  });

  it('says a diary with no messages has none', async () => {
    resetMockDiaries('default', 'empty');
    renderRoute('/');

    const link = await screen.findByRole('link', { name: 'Diário fixado Northern Lights no armário' });
    expect(await within(link).findByText('Ainda não há mensagens.')).toBeInTheDocument();
  });

  it('invites to «Ver diários» with no pin', async () => {
    resetMockDiaries('default', 'default', 'none');
    renderRoute('/');

    const tile = screen.getByRole('region', { name: 'Diário fixado' });
    expect(await within(tile).findByText('Nenhum diário fixado.')).toBeInTheDocument();
    expect(within(tile).getByRole('link', { name: 'Ver diários' })).toHaveAttribute('href', '/diarios');
  });

  it('shows a failed reading with a retry, the tile keeping its frame', async () => {
    const user = userEvent.setup();
    server.use(http.get(diaryPaths.pinned, () => HttpResponse.json({ error: 'Service unavailable.' }, { status: 503 })));
    renderRoute('/');

    const tile = screen.getByRole('region', { name: 'Diário fixado' });
    expect(within(tile).getByText('Carregando o diário fixado…')).toBeInTheDocument();
    expect(await within(tile).findByText('Não foi possível carregar o diário fixado.')).toBeInTheDocument();
    expect(within(tile).getByRole('heading', { level: 2, name: 'Diário fixado' })).toBeInTheDocument();

    server.resetHandlers();
    await user.click(within(tile).getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByRole('link', { name: 'Diário fixado Northern Lights no armário' })).toBeInTheDocument();
  });

  it('says when the last message could not be read, still linking to the diary', async () => {
    server.use(http.get(`${diaryPaths.list}/:id/messages`, () => HttpResponse.json({ error: 'x' }, { status: 503 })));
    renderRoute('/');

    const link = await screen.findByRole('link', { name: 'Diário fixado Northern Lights no armário' });
    expect(await within(link).findByText('Não foi possível carregar a última mensagem.')).toBeInTheDocument();
  });
});
