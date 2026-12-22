import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { describe, expect, it } from 'vitest';

import legalOutdated from '../../../contracts/profile/v1/legal.outdated.json';
import unavailable from '../../../contracts/profile/v1/unavailable.json';
import { legalConfigPath } from '../../lib/legalConfig';
import { legalConfigHandlers } from '../../mocks/legalConfigHandlers';
import { resetMockProfiles } from '../../mocks/profileHandlers';
import { fixtureResponse } from '../../mocks/sessionHandlers';
import { recordRequests } from '../../test/authMocks';
import { renderRoute } from '../../test/renderRoute';
import { server } from '../../test/server';

describe('the privacy notice and the terms', () => {
  it('shows the privacy notice signed out, with «a informar» for what the operator has not set', async () => {
    renderRoute('/privacidade', { session: 'signedOut' });

    expect(screen.getByRole('heading', { level: 1, name: 'Aviso de privacidade' })).toBeInTheDocument();
    expect(screen.getByText('Versão de 22/12/2026')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Carregando…');
    expect(await screen.findByText('Controlador: a informar')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Seus direitos' })).toBeInTheDocument();
    expect(screen.queryByRole('banner')).not.toBeInTheDocument();
    const links = within(screen.getByRole('navigation', { name: 'Documentos' })).getAllByRole('link');
    expect(links.map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
      ['Termos de uso', '/termos'],
      ['Voltar ao OG Lab', '/'],
    ]);
    await waitFor(() => {
      expect(document.title).toBe('Aviso de privacidade · OGLAB');
    });
  });

  it('shows the terms signed in, naming the operator once it is set', async () => {
    server.use(...legalConfigHandlers('example'));
    renderRoute('/termos');

    expect(await screen.findByText(/entre você e Exemplo Comunidade Ltda\./)).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Saúde e legalidade' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Aviso de privacidade' })).toHaveAttribute('href', '/privacidade');
  });

  it('still shows the texts when the operator cannot be read', async () => {
    server.use(http.get(legalConfigPath, () => new HttpResponse(null, { status: 503 })));
    renderRoute('/privacidade', { session: 'signedOut' });

    expect(await screen.findByText('Controlador: a informar')).toBeInTheDocument();
  });
});

describe('the acceptance over every signed-in page', () => {
  it('cannot be skipped, asks for both boxes and closes once accepted, before the nickname dialog', async () => {
    const user = userEvent.setup();
    resetMockProfiles('terms');
    server.use(...legalConfigHandlers('example'));
    const sent = recordRequests('/profile/legal');
    renderRoute('/');

    const dialog = await screen.findByRole('dialog', { name: 'Antes de continuar' });
    expect(within(dialog).getByRole('link', { name: 'Ler os Termos de uso (abre em nova aba)' })).toHaveAttribute('target', '_blank');
    expect(within(dialog).getByRole('link', { name: 'Ler o Aviso de privacidade (abre em nova aba)' })).toHaveAttribute(
      'href',
      '/privacidade',
    );
    expect(within(dialog).getByText(/não dá orientação de saúde/)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Sair' })).toBeInTheDocument();
    fireEvent.keyDown(dialog, { key: 'Escape' });
    act(() => {
      if (dialog instanceof HTMLDialogElement) {
        dialog.close();
      }
    });
    expect(dialog).toHaveAttribute('open');

    await user.click(within(dialog).getByRole('button', { name: 'Aceitar e continuar' }));
    expect(await within(dialog).findByText('Confirme que você tem 18 anos ou mais.')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('checkbox', { name: 'Tenho 18 anos ou mais.' }));
    await user.click(within(dialog).getByRole('button', { name: 'Aceitar e continuar' }));
    expect(
      await within(dialog).findByText('Confirme que leu e aceita os Termos de uso e o Aviso de privacidade.'),
    ).toBeInTheDocument();
    expect(sent.filter((request) => request.method === 'PUT')).toHaveLength(0);

    await user.click(within(dialog).getByRole('checkbox', { name: 'Li e aceito os Termos de uso e o Aviso de privacidade.' }));
    await user.click(within(dialog).getByRole('button', { name: 'Aceitar e continuar' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    const put = sent.find((request) => request.method === 'PUT');
    await expect(put?.json()).resolves.toEqual({ termsVersion: '2026-12-22', privacyVersion: '2026-12-22', adult: true });
  });

  it('says the texts changed when og-lab-be holds newer versions', async () => {
    const user = userEvent.setup();
    resetMockProfiles('terms');
    server.use(...legalConfigHandlers('example'));
    server.use(http.put('/profile/legal', () => fixtureResponse(legalOutdated)));
    renderRoute('/');

    const dialog = await screen.findByRole('dialog', { name: 'Antes de continuar' });
    await user.click(within(dialog).getByRole('checkbox', { name: 'Tenho 18 anos ou mais.' }));
    await user.click(within(dialog).getByRole('checkbox', { name: 'Li e aceito os Termos de uso e o Aviso de privacidade.' }));
    await user.click(within(dialog).getByRole('button', { name: 'Aceitar e continuar' }));

    expect(
      await within(dialog).findByText('Os textos foram atualizados. Recarregue a página para ler a versão nova.'),
    ).toBeInTheDocument();
  });

  it('says a failed save in general words, and keeps the dialog', async () => {
    const user = userEvent.setup();
    resetMockProfiles('terms');
    server.use(...legalConfigHandlers('example'));
    server.use(http.put('/profile/legal', () => fixtureResponse(unavailable)));
    renderRoute('/');

    const dialog = await screen.findByRole('dialog', { name: 'Antes de continuar' });
    await user.click(within(dialog).getByRole('checkbox', { name: 'Tenho 18 anos ou mais.' }));
    await user.click(within(dialog).getByRole('checkbox', { name: 'Li e aceito os Termos de uso e o Aviso de privacidade.' }));
    await user.click(within(dialog).getByRole('button', { name: 'Aceitar e continuar' }));

    expect(await within(dialog).findByText('Não foi possível salvar agora. Tente de novo em instantes.')).toBeInTheDocument();
  });

  it('waits until the installation names its operator and privacy e-mail', async () => {
    resetMockProfiles('terms');
    renderRoute('/');

    expect(await screen.findByRole('heading', { level: 1, name: 'Início' })).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Antes de continuar' })).not.toBeInTheDocument();
    });
  });

  it('leaves only the nickname dialog when the operator cannot be read', async () => {
    resetMockProfiles('new');
    server.use(http.get(legalConfigPath, () => new HttpResponse(null, { status: 503 })));
    renderRoute('/');

    expect(await screen.findByRole('dialog', { name: 'Escolha seu @apelido' })).toBeInTheDocument();
  });

  it('leaves only the nickname dialog when the standing cannot be read', async () => {
    resetMockProfiles('new');
    server.use(http.get('/profile/legal', () => fixtureResponse(unavailable)));
    renderRoute('/');

    expect(await screen.findByRole('dialog', { name: 'Escolha seu @apelido' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Antes de continuar' })).not.toBeInTheDocument();
  });
});
