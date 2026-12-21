import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { errorToastText } from '../../test/errorToast';
import diariesDefault from '../../../contracts/diaries/v1/diaries.default.json';
import messagesDefault from '../../../contracts/diaries/v1/messages.default.json';
import {
  type DiaryWriteScenario,
  diariesHandlers,
  mockDiaryIds,
  mockReported,
  resetMockDiaries,
  touchMockDiary,
} from '../../mocks/diariesHandlers';
import { anaId } from '../../mocks/mockDirectory';
import { resetMockProfiles } from '../../mocks/profileHandlers';
import { recordRequests } from '../../test/authMocks';
import { expectStableLayout, layoutShape } from '../../test/layoutStability';
import { renderRoute } from '../../test/renderRoute';
import { server } from '../../test/server';
import { diaryPaths } from './api/diariesApi';
import { diaryPath } from './diaryPaths';

type User = ReturnType<typeof userEvent.setup>;

const northern = diariesDefault.body.diaries[0]?.id ?? '';
const cobalo = diariesDefault.body.diaries[1]?.id ?? '';
const cobaloMessage = messagesDefault.body.messages[1]?.id ?? '';

function useWrites(writes: DiaryWriteScenario) {
  server.use(...diariesHandlers({ diaries: 'default', writes }));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

async function openNorthern() {
  const view = renderRoute(diaryPath(northern));
  const tile = await screen.findByRole('region', { name: 'Northern Lights no armário' });
  await within(tile).findByText(/Semana 3 de vega/);
  return { ...view, tile };
}

async function openNewDiary(user: User) {
  const view = await openNorthern();
  await user.click(within(screen.getByRole('region', { name: 'Diários' })).getByRole('button', { name: 'Novo diário' }));
  return { ...view, dialog: screen.getByRole('dialog', { name: 'Novo diário' }) };
}

async function openSettings(user: User) {
  const view = await openNorthern();
  await user.click(within(view.tile).getByRole('button', { name: 'Configurações do diário' }));
  return { ...view, dialog: screen.getByRole('dialog', { name: 'Configurações do diário' }) };
}

function messageRow(tile: HTMLElement, text: RegExp): HTMLElement {
  const row = within(tile).getByText(text).closest('li');
  if (row === null) {
    throw new Error(`No message ${String(text)}`);
  }
  return row;
}

describe('«Novo diário»', () => {
  it('creates a diary with its strains and opens it', async () => {
    const user = userEvent.setup();
    const { dialog, router } = await openNewDiary(user);
    const name = within(dialog).getByLabelText('Nome do diário');
    const strain = within(dialog).getByRole('textbox', { name: 'Adicionar genética' });

    expect(name).toHaveFocus();
    await user.type(name, 'Indoor de verão');
    await user.type(strain, 'Haze{Enter}');
    await user.type(strain, 'Skunk');
    await user.click(within(dialog).getByRole('button', { name: 'Adicionar' }));
    await user.type(strain, 'Kush{Enter}');
    expect(within(within(dialog).getByRole('list', { name: 'Genéticas do diário' })).getAllByRole('listitem')).toHaveLength(3);
    await user.click(within(dialog).getByRole('button', { name: 'Remover Kush' }));
    expect(strain).toHaveFocus();
    await user.click(within(dialog).getByRole('checkbox', { name: 'Público por link' }));
    await user.click(within(dialog).getByRole('button', { name: 'Criar diário' }));

    expect(await screen.findByText('Diário criado.')).toBeInTheDocument();
    const created = await screen.findByRole('region', { name: 'Indoor de verão' });
    expect(within(created).getByText('Haze')).toBeInTheDocument();
    expect(within(created).getByText('Skunk')).toBeInTheDocument();
    expect(within(created).getByText('Público por link')).toBeInTheDocument();
    expect(await within(created).findByText('Ainda não há mensagens.')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(diaryPath(mockDiaryIds().at(-1) ?? ''));
  });

  it('checks the name and the strains before any request, in reserved room', async () => {
    const user = userEvent.setup();
    const requests = recordRequests(diaryPaths.list);
    const { dialog } = await openNewDiary(user);
    const before = layoutShape(dialog);
    const strain = within(dialog).getByRole('textbox', { name: 'Adicionar genética' });

    await user.click(within(dialog).getByRole('button', { name: 'Criar diário' }));
    expect(within(dialog).getByLabelText('Nome do diário')).toHaveFocus();
    expect(within(dialog).getByLabelText('Nome do diário')).toHaveAccessibleDescription('Dê um nome ao diário.');
    expect(errorToastText()).toBe(
      'Confira 2 campos: «Nome do diário», «Genéticas». Dê um nome ao diário. Adicione pelo menos uma genética.',
    );
    expect(strain).toHaveAccessibleDescription('Pelo menos uma, até dez. Adicione pelo menos uma genética.');
    expectStableLayout(dialog, before);

    await user.click(within(dialog).getByRole('button', { name: 'Adicionar' }));
    expect(strain).toHaveAccessibleDescription('Pelo menos uma, até dez. Escreva o nome da genética.');
    await user.type(strain, 'Haze{Enter}');
    await user.type(strain, 'haze{Enter}');
    expect(strain).toHaveAccessibleDescription('Pelo menos uma, até dez. Essa genética já está na lista.');
    expect(requests.filter((request) => request.method === 'POST')).toHaveLength(0);
  });

  it('adds a strain still typed when saving', async () => {
    const user = userEvent.setup();
    const { dialog } = await openNewDiary(user);

    await user.type(within(dialog).getByLabelText('Nome do diário'), 'Só um');
    await user.type(within(dialog).getByRole('textbox', { name: 'Adicionar genética' }), 'Haze');
    await user.click(within(dialog).getByRole('button', { name: 'Criar diário' }));

    const created = await screen.findByRole('region', { name: 'Só um' });
    expect(within(created).getByText('Haze')).toBeInTheDocument();
    expect(within(created).getByText('Só membros')).toBeInTheDocument();
  });

  it('asks for a nickname first, keeping the dialog’s shape', async () => {
    const user = userEvent.setup();
    resetMockProfiles('new');
    const { dialog } = await openNewDiary(user);
    const before = layoutShape(dialog);

    await user.type(within(dialog).getByLabelText('Nome do diário'), 'Sem apelido');
    await user.type(within(dialog).getByRole('textbox', { name: 'Adicionar genética' }), 'Haze{Enter}');
    const afterChip = layoutShape(dialog);
    expect(afterChip).not.toBe(before);
    await user.click(within(dialog).getByRole('button', { name: 'Criar diário' }));

    expect(await within(dialog).findByText('Escolha seu @apelido no Início antes de escrever em Diários.')).toBeInTheDocument();
    expectStableLayout(dialog, afterChip);
  });

  it('closes without creating', async () => {
    const user = userEvent.setup();
    const { dialog } = await openNewDiary(user);

    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('dialog', { name: 'Novo diário' })).not.toBeInTheDocument();
  });
});

describe('«Configurações do diário»', () => {
  it('saves the settings', async () => {
    const user = userEvent.setup();
    const { dialog } = await openSettings(user);
    const name = within(dialog).getByLabelText('Nome do diário');

    expect(name).toHaveValue('Northern Lights no armário');
    expect(within(dialog).getByRole('checkbox', { name: 'Público por link' })).toBeChecked();
    expect(within(dialog).getByText(`${window.location.origin}/public/diaries/${northern}`)).toBeInTheDocument();
    await user.clear(name);
    await user.type(name, 'Northern Lights 2');
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));

    expect(await screen.findByText('Configurações salvas.')).toBeInTheDocument();
    expect(await screen.findByRole('region', { name: 'Northern Lights 2' })).toBeInTheDocument();
    await waitFor(() => {
      expect(within(screen.getByRole('region', { name: 'Diários' })).getByRole('link', { name: /Northern Lights 2/ })).toBeInTheDocument();
    });
  });

  it('keeps the public link’s room while the diary is for members only', async () => {
    const user = userEvent.setup();
    const { dialog } = await openSettings(user);
    const before = layoutShape(dialog);
    const copy = within(dialog).getByRole('button', { name: 'Copiar link' });

    await user.click(within(dialog).getByRole('checkbox', { name: 'Público por link' }));
    expect(copy.parentElement).toHaveAttribute('aria-hidden', 'true');
    expect(copy).toHaveAttribute('tabindex', '-1');
    expectStableLayout(dialog, before);
  });

  it('copies the public link, and says when it cannot', async () => {
    const user = userEvent.setup();
    // userEvent's own clipboard stands in for the browser's.
    const writeText = vi.spyOn(navigator.clipboard, 'writeText');
    const { dialog } = await openSettings(user);

    await user.click(within(dialog).getByRole('button', { name: 'Copiar link' }));
    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/public/diaries/${northern}`);
    expect(await screen.findByText('Link copiado.')).toBeInTheDocument();

    writeText.mockImplementation(() => Promise.reject(new Error('denied')));
    await user.click(within(dialog).getByRole('button', { name: 'Copiar link' }));
    expect(await screen.findByText('Não foi possível copiar. Selecione o link e copie.')).toBeInTheDocument();
  });

  it('reloads a diary changed in another tab and asks to save again', async () => {
    const user = userEvent.setup();
    const { dialog } = await openSettings(user);
    const before = layoutShape(dialog);

    touchMockDiary(northern, 'Mudado em outra aba');
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));

    expect(
      await within(dialog).findByText('Este diário mudou em outra aba. Os dados foram atualizados: confira e salve de novo.'),
    ).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Nome do diário')).toHaveValue('Mudado em outra aba');
    expectStableLayout(dialog, before);

    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText('Configurações salvas.')).toBeInTheDocument();
  });

  it('shows a failed save in its reserved room', async () => {
    const user = userEvent.setup();
    useWrites('error');
    const { dialog } = await openSettings(user);
    const before = layoutShape(dialog);

    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    expect(await within(dialog).findByText('Não foi possível concluir agora. Tente de novo em instantes.')).toBeInTheDocument();
    expectStableLayout(dialog, before);
  });

  it('deletes the diary after confirming', async () => {
    const user = userEvent.setup();
    const { dialog, router } = await openSettings(user);

    await user.click(within(dialog).getByRole('button', { name: 'Apagar diário' }));
    const confirm = screen.getByRole('dialog', { name: 'Apagar o diário "Northern Lights no armário"?' });
    expect(confirm).toHaveAccessibleDescription('O diário e todas as mensagens dele somem de vez. Não dá para desfazer.');
    await user.click(within(confirm).getByRole('button', { name: 'Apagar diário' }));

    expect(await screen.findByText('Diário apagado.')).toBeInTheDocument();
    await waitFor(() => {
      // The list's next diary opens; the deleted one never comes back.
      expect(router.state.location.pathname).toBe(diaryPath(cobalo));
    });
    expect(mockDiaryIds()).not.toContain(northern);
  });

  it('goes back to the settings when the deletion is cancelled', async () => {
    const user = userEvent.setup();
    const { dialog } = await openSettings(user);

    await user.click(within(dialog).getByRole('button', { name: 'Apagar diário' }));
    await user.click(within(screen.getByRole('dialog', { name: /^Apagar o diário/ })).getByRole('button', { name: 'Cancelar' }));
    expect(screen.getByRole('dialog', { name: 'Configurações do diário' })).toBeInTheDocument();
  });
});

describe('a message’s actions', () => {
  it('edits the reader’s message, marked «(editada)»', async () => {
    const user = userEvent.setup();
    const { tile } = await openNorthern();

    await user.click(within(messageRow(tile, /Semana 3 de vega/)).getByRole('button', { name: 'Editar' }));
    const dialog = screen.getByRole('dialog', { name: 'Editar mensagem' });
    const field = within(dialog).getByLabelText('Mensagem');
    const before = layoutShape(dialog);
    expect(field).toHaveFocus();

    await user.clear(field);
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    expect(field).toHaveAccessibleDescription('0 de 4.000 caracteres Escreva a mensagem.');
    expectStableLayout(dialog, before);

    await user.type(field, 'Semana 4 de vega.');
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Editar mensagem' })).not.toBeInTheDocument();
    });
    expect(messageRow(tile, /Semana 4 de vega\./)).toHaveTextContent('(editada)');
  });

  it('shows a failed edit in the dialog', async () => {
    const user = userEvent.setup();
    useWrites('forbidden');
    const { tile } = await openNorthern();

    await user.click(within(messageRow(tile, /Semana 3 de vega/)).getByRole('button', { name: 'Editar' }));
    const dialog = screen.getByRole('dialog', { name: 'Editar mensagem' });
    const before = layoutShape(dialog);
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));

    expect(await within(dialog).findByText('Sua conta não pode fazer isso em Diários.')).toBeInTheDocument();
    expectStableLayout(dialog, before);
  });

  it('deletes a message for good after confirming', async () => {
    const user = userEvent.setup();
    const { tile } = await openNorthern();

    await user.click(within(messageRow(tile, /Que vigor!/)).getByRole('button', { name: 'Apagar' }));
    const dialog = screen.getByRole('dialog', { name: 'Apagar esta mensagem?' });
    await user.click(within(dialog).getByRole('button', { name: 'Apagar' }));

    expect(await screen.findByText('Mensagem apagada.')).toBeInTheDocument();
    expect(within(tile).queryByText(/Que vigor!/)).not.toBeInTheDocument();
    expect(within(tile).getByRole('region', { name: 'Mensagens' })).toHaveFocus();
  });

  it('tells a message already gone in the confirmation', async () => {
    const user = userEvent.setup();
    const { tile } = await openNorthern();

    await user.click(within(messageRow(tile, /Que vigor!/)).getByRole('button', { name: 'Apagar' }));
    const dialog = screen.getByRole('dialog', { name: 'Apagar esta mensagem?' });
    const before = layoutShape(dialog);
    // Gone behind the dialog's back: the mock answers 404.
    resetMockDiaries('default', 'empty');
    await user.click(within(dialog).getByRole('button', { name: 'Apagar' }));

    expect(await within(dialog).findByText('Esta mensagem não existe mais.')).toBeInTheDocument();
    expectStableLayout(dialog, before);
  });

  it('reports another member’s message', async () => {
    const user = userEvent.setup();
    const { tile } = await openNorthern();

    await user.click(within(messageRow(tile, /Que vigor!/)).getByRole('button', { name: 'Denunciar' }));
    const dialog = screen.getByRole('dialog', { name: 'Denunciar esta mensagem?' });
    expect(dialog).toHaveAccessibleDescription('A mensagem de @cobalo vai para a análise da administração.');
    await user.click(within(dialog).getByRole('button', { name: 'Denunciar' }));

    expect(await screen.findByText('Denúncia enviada')).toBeInTheDocument();
    expect(mockReported(anaId, cobaloMessage)).toBe(true);
  });
});
