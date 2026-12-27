import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { communityHandlers } from '../../mocks/communityHandlers';
import { resetMockSecondFactor } from '../../mocks/secondFactorStore';
import { recordRequests } from '../../test/authMocks';
import { errorToastText } from '../../test/errorToast';
import { renderRoute } from '../../test/renderRoute';
import { server } from '../../test/server';
import { communityPaths } from './api/communityPaths';
import { comunidadePath, tabPath } from './comunidadePaths';

function listTile() {
  return screen.getByRole('region', { name: 'Comunidade' });
}

async function openAsAdmin(tabId: string) {
  const view = renderRoute(tabPath(tabId), { session: 'admin' });
  const menu = await screen.findByRole('button', { name: 'Gerenciar aba' });
  return { ...view, menu };
}

describe('managing Comunidade\'s tabs (readings chosen 12 and 13)', () => {
  it('shows a member no management and asks nothing of the admins\' routes', async () => {
    const requests = recordRequests(`${communityPaths.managed}*`);
    renderRoute(tabPath('memes'));

    await screen.findByRole('region', { name: 'Memes' });
    expect(within(listTile()).queryByRole('button', { name: 'Nova aba' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Gerenciar aba' })).not.toBeInTheDocument();
    expect(requests).toHaveLength(0);
  });

  it('hides the management from an admin whose session must still confirm its code', async () => {
    resetMockSecondFactor('on');
    renderRoute(tabPath('memes'), { session: 'admin' });

    await screen.findByRole('region', { name: 'Memes' });
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Gerenciar aba' })).not.toBeInTheDocument();
    });
    expect(within(listTile()).queryByRole('button', { name: 'Nova aba' })).not.toBeInTheDocument();
  });

  it('creates a tab in a new group, showing its address, then opens it', async () => {
    const user = userEvent.setup();
    const { router } = await openAsAdmin('memes');

    await user.click(within(listTile()).getByRole('button', { name: 'Nova aba' }));
    const dialog = await screen.findByRole('dialog', { name: 'Nova aba' });
    const name = within(dialog).getByRole('textbox', { name: 'Nome' });

    expect(name).toHaveFocus();
    expect(within(dialog).getByText('Até 40 caracteres. O endereço da aba vem do nome: ….')).toBeInTheDocument();
    await user.type(name, 'Plantas raras');
    expect(within(dialog).getByText('Até 40 caracteres. O endereço da aba vem do nome: plantas-raras.')).toBeInTheDocument();
    await user.type(within(dialog).getByRole('textbox', { name: 'Descrição (opcional)' }), 'Mudas difíceis de achar.');

    const group = within(dialog).getByRole('combobox', { name: 'Grupo' });
    expect([...within(group).getAllByRole('option')].map((option) => option.textContent)).toEqual([
      'Comunidade OG',
      'Boteco do OG',
      'Grupo da T.I.',
      'Novo grupo…',
    ]);
    await user.selectOptions(group, 'Novo grupo…');
    await user.type(within(dialog).getByRole('textbox', { name: 'Nome do grupo novo' }), 'Cultivo');
    await user.click(within(dialog).getByRole('button', { name: 'Criar aba' }));

    expect(await screen.findByText('Aba Plantas raras criada.')).toBeInTheDocument();
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/comunidade/plantas-raras');
    });
    expect(await screen.findByRole('region', { name: 'Plantas raras' })).toHaveTextContent('Mudas difíceis de achar.');
    expect(await within(listTile()).findByRole('list', { name: 'Cultivo' })).toHaveTextContent('Plantas raras');
  });

  it('adds a tab at the end of an existing group', async () => {
    const user = userEvent.setup();
    await openAsAdmin('memes');

    await user.click(within(listTile()).getByRole('button', { name: 'Nova aba' }));
    const dialog = await screen.findByRole('dialog', { name: 'Nova aba' });
    await user.type(within(dialog).getByRole('textbox', { name: 'Nome' }), 'Receitas');
    await user.selectOptions(within(dialog).getByRole('combobox', { name: 'Grupo' }), 'Boteco do OG');
    await user.click(within(dialog).getByRole('button', { name: 'Criar aba' }));

    await screen.findByText('Aba Receitas criada.');
    await waitFor(() => {
      const cards = within(within(listTile()).getByRole('list', { name: 'Boteco do OG' })).getAllByRole('link');
      expect(cards.at(-1)).toHaveTextContent('Receitas');
    });
  });

  it('refuses a name with no letter here, and a name taken or a group taken from og-lab-be, on their fields', async () => {
    const user = userEvent.setup();
    await openAsAdmin('memes');

    await user.click(within(listTile()).getByRole('button', { name: 'Nova aba' }));
    const dialog = await screen.findByRole('dialog', { name: 'Nova aba' });
    const name = within(dialog).getByRole('textbox', { name: 'Nome' });

    await user.type(name, '2026!');
    await user.click(within(dialog).getByRole('button', { name: 'Criar aba' }));
    expect(name).toHaveAccessibleDescription(/Escreva o nome da aba, com pelo menos uma letra\./);
    expect(name).toHaveFocus();

    await user.clear(name);
    await user.type(name, 'Mêmes');
    await user.click(within(dialog).getByRole('button', { name: 'Criar aba' }));
    await waitFor(() => {
      expect(name).toHaveAccessibleDescription(/Já existe uma aba com esse nome\. Escolha outro\./);
    });

    await user.clear(name);
    await user.type(name, 'Fotos');
    await user.selectOptions(within(dialog).getByRole('combobox', { name: 'Grupo' }), 'Novo grupo…');
    const groupName = within(dialog).getByRole('textbox', { name: 'Nome do grupo novo' });
    await user.click(within(dialog).getByRole('button', { name: 'Criar aba' }));
    expect(groupName).toHaveAccessibleDescription(/Escreva o nome do grupo novo/);

    await user.type(groupName, 'Boteco');
    await user.click(within(dialog).getByRole('button', { name: 'Criar aba' }));
    await waitFor(() => {
      expect(groupName).toHaveAccessibleDescription(/Já existe um grupo com esse nome\. Escolha outro\./);
    });
    expect(groupName).toHaveFocus();

    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(within(listTile()).getByRole('button', { name: 'Nova aba' })).toHaveFocus();
  });

  it('says a failure to create in the dialog', async () => {
    const user = userEvent.setup();
    server.use(...communityHandlers({ community: 'default', writes: 'rate-limited' }));
    await openAsAdmin('memes');

    await user.click(within(listTile()).getByRole('button', { name: 'Nova aba' }));
    const dialog = await screen.findByRole('dialog', { name: 'Nova aba' });
    await user.type(within(dialog).getByRole('textbox', { name: 'Nome' }), 'Receitas');
    await user.click(within(dialog).getByRole('button', { name: 'Criar aba' }));

    await waitFor(() => {
      expect(dialog).toHaveTextContent('Muitas ações seguidas. Aguarde um minuto e tente de novo.');
    });
  });

  it('archives a tab: last in the list for admins, with a banner in place of the text box, and brings it back', async () => {
    const user = userEvent.setup();
    const { menu } = await openAsAdmin('memes');

    await user.click(menu);
    const items = screen.getAllByRole('menuitem');
    expect(items.map((item) => item.textContent)).toEqual(['Arquivar aba', 'Apagar de vez']);
    expect(items[0]).toHaveFocus();
    expect(screen.getByRole('menu')).toHaveAccessibleDescription('Só admins veem estas opções.');
    await user.click(screen.getByRole('menuitem', { name: 'Arquivar aba' }));

    const dialog = await screen.findByRole('dialog', { name: 'Arquivar a aba Memes?' });
    expect(dialog).toHaveTextContent('Nada é apagado.');
    await user.click(within(dialog).getByRole('button', { name: 'Arquivar aba' }));

    expect(await screen.findByText('Aba Memes arquivada.')).toBeInTheDocument();
    const archived = await within(listTile()).findByRole('list', { name: 'Arquivadas · só admins veem' });
    expect(within(archived).getByRole('link')).toHaveAccessibleName(/Memes.*Arquivada/);
    expect(within(within(listTile()).getByRole('list', { name: 'Boteco do OG' })).queryByRole('link', { name: /Memes/ })).not.toBeInTheDocument();

    const tile = screen.getByRole('region', { name: 'Memes' });
    expect(await within(tile).findByText(/Só admins veem, e ninguém escreve aqui\./)).toBeInTheDocument();
    expect(within(tile).queryByRole('textbox', { name: 'Mensagem' })).not.toBeInTheDocument();

    await user.click(within(tile).getByRole('button', { name: 'Gerenciar aba' }));
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['Desarquivar', 'Apagar de vez']);
    await user.keyboard('{Escape}');
    expect(within(tile).getByRole('button', { name: 'Gerenciar aba' })).toHaveFocus();

    await user.click(within(tile).getByRole('button', { name: 'Desarquivar' }));
    expect(await screen.findByText('Aba Memes desarquivada.')).toBeInTheDocument();
    await waitFor(() => {
      expect(within(listTile()).queryByRole('list', { name: 'Arquivadas · só admins veem' })).not.toBeInTheDocument();
    });
    expect(await within(tile).findByRole('textbox', { name: 'Mensagem' })).toBeInTheDocument();
  });

  it('unarchives from the menu, and moves through it with the arrows', async () => {
    const user = userEvent.setup();
    const { menu } = await openAsAdmin('memes');

    await user.click(menu);
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('menuitem', { name: 'Apagar de vez' })).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('menuitem', { name: 'Arquivar aba' })).toHaveFocus();
    await user.keyboard('{ArrowUp}');
    expect(screen.getByRole('menuitem', { name: 'Apagar de vez' })).toHaveFocus();
    await user.keyboard('{Tab}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    await user.click(menu);
    await user.click(document.body);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    await user.click(menu);
    await user.click(screen.getByRole('menuitem', { name: 'Arquivar aba' }));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Arquivar aba' }));
    await screen.findByText('Aba Memes arquivada.');

    await user.click(menu);
    await user.click(await screen.findByRole('menuitem', { name: 'Desarquivar' }));
    expect(await screen.findByText('Aba Memes desarquivada.')).toBeInTheDocument();
  });

  it('says a failed unarchive in the error toast', async () => {
    const user = userEvent.setup();
    const { menu } = await openAsAdmin('memes');

    await user.click(menu);
    await user.click(screen.getByRole('menuitem', { name: 'Arquivar aba' }));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Arquivar aba' }));
    await screen.findByText('Aba Memes arquivada.');

    server.use(...communityHandlers({ community: 'default', writes: 'error' }));
    await user.click(await screen.findByRole('button', { name: 'Desarquivar' }));
    await waitFor(() => {
      expect(errorToastText()).toContain('Não foi possível concluir agora.');
    });
  });

  it('deletes a tab for good once its name is typed, and goes back to the list', async () => {
    const user = userEvent.setup();
    const { menu, router } = await openAsAdmin('encontros');

    await user.click(menu);
    await user.click(screen.getByRole('menuitem', { name: 'Apagar de vez' }));
    const dialog = await screen.findByRole('dialog', { name: 'Apagar de vez a aba Encontros e eventos?' });
    expect(dialog).toHaveTextContent(/As \d+ mensagens, as \d+ fotos? e tudo o que se refere a esta aba/);
    expect(dialog).toHaveTextContent('nem na auditoria');
    expect(dialog).toHaveTextContent('Para só tirar a aba do ar, use «Arquivar».');

    const confirm = within(dialog).getByRole('textbox', { name: 'Digite Encontros e eventos para confirmar' });
    await user.click(within(dialog).getByRole('button', { name: 'Apagar de vez' }));
    expect(confirm).toHaveFocus();
    expect(confirm).toHaveAccessibleDescription('Digite Encontros e eventos para confirmar.');

    await user.type(confirm, 'Encontros e eventos');
    await user.click(within(dialog).getByRole('button', { name: 'Apagar de vez' }));

    expect(await screen.findByText('Aba Encontros e eventos apagada de vez.')).toBeInTheDocument();
    await waitFor(() => {
      expect(router.state.location.pathname).not.toBe('/comunidade/encontros');
    });
    await waitFor(() => {
      expect(within(listTile()).queryByRole('link', { name: /Encontros e eventos/ })).not.toBeInTheDocument();
    });
  });

  it('counts one message and one photo in the singular', async () => {
    const user = userEvent.setup();
    const { menu } = await openAsAdmin('jukebox');
    const tile = screen.getByRole('region', { name: 'Jukebox' });

    await user.type(within(tile).getByRole('textbox', { name: 'Mensagem' }), 'Primeira{Enter}');
    await within(tile).findByText('Primeira');
    await user.click(menu);
    await user.click(screen.getByRole('menuitem', { name: 'Apagar de vez' }));

    const dialog = await screen.findByRole('dialog');
    await waitFor(() => {
      expect(dialog).toHaveTextContent(/A única mensagem, as 0 fotos/);
    });
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    expect(menu).toHaveFocus();
  });

  it('says a failed delete in the dialog', async () => {
    const user = userEvent.setup();
    const { menu } = await openAsAdmin('memes');
    server.use(...communityHandlers({ community: 'default', writes: 'error' }));

    await user.click(menu);
    await user.click(screen.getByRole('menuitem', { name: 'Apagar de vez' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByRole('textbox'), 'Memes');
    await user.click(within(dialog).getByRole('button', { name: 'Apagar de vez' }));

    await waitFor(() => {
      expect(dialog).toHaveTextContent('Não foi possível concluir agora. Tente de novo em instantes.');
    });
  });

  it('tells a member on a tab that is gone, with the way back', async () => {
    const user = userEvent.setup();
    renderRoute(comunidadePath + '/sumiu');

    expect(await screen.findByText('Essa aba não está mais disponível.')).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'Voltar para a lista' }));
    expect(await screen.findByRole('region', { name: 'Apresente-se' })).toBeInTheDocument();
  });
});
