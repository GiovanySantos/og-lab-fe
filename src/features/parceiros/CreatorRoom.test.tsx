import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import nicknameRequired from '../../../contracts/creator-rooms/v1/nickname-required.json';
import notFound from '../../../contracts/creator-rooms/v1/not-found.json';
import { anaId } from '../../mocks/mockDirectory';
import { type PartnerWriteScenario, type PartnersScenario, mockGiveSpace, mockPauseSpace, partnersHandlers } from '../../mocks/partnersHandlers';
import { roomHandlers } from '../../mocks/roomHandlers';
import { canalRoomId, mockRoomMessages, mockRoomPostAs, mockRoomReports, roomPageSize } from '../../mocks/roomStore';
import { renderRoute } from '../../test/renderRoute';
import { server } from '../../test/server';
import { roomPaths } from './room/roomApi';
import { roomSendFailures } from './room/roomContract';
import { parceirosPaths } from './parceirosPaths';

const lauraRoom = '7a1c0e2f-3b4d-4e5f-8a6b-0c1d2e3f4a0a';
const quietRoom = '7a1c0e2f-3b4d-4e5f-8a6b-0c1d2e3f4a0b';
const anaMessage = 'Testei semana passada no meu solo vivo.';

function useScenarios(partners: PartnersScenario, writes: PartnerWriteScenario = 'default') {
  server.use(...partnersHandlers({ partners, writes }), ...roomHandlers({ partners, writes }));
}

/** Records the observers, so a test can bring the top of the feed into view. */
class FakeIntersectionObserver {
  static instances: FakeIntersectionObserver[] = [];
  disconnected = false;

  constructor(private readonly callback: (entries: { readonly isIntersecting: boolean }[]) => void) {
    FakeIntersectionObserver.instances.push(this);
  }

  observe() {
    return undefined;
  }

  disconnect() {
    this.disconnected = true;
  }

  static reach() {
    for (const observer of FakeIntersectionObserver.instances.filter((item) => !item.disconnected)) {
      observer.callback([{ isIntersecting: true }]);
    }
  }
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  FakeIntersectionObserver.instances = [];
});

async function openRoom(id = canalRoomId) {
  const view = renderRoute(parceirosPaths.partner(id));
  const feed = await screen.findByRole('region', { name: 'Mensagens da sala' });
  await waitFor(() => {
    expect(within(feed).queryByText('Carregando mensagens…')).not.toBeInTheDocument();
  });
  return { ...view, feed };
}

/** The row of the message whose text starts with `start`: the bubble's list item. */
function rowOf(feed: HTMLElement, start: string): HTMLElement {
  const item = within(feed)
    .getByText((_content, element) => element?.tagName === 'P' && element.textContent.startsWith(start) && !element.textContent.startsWith('@'))
    .closest('li');
  if (item === null) {
    throw new Error(`No row holds «${start}»`);
  }
  return item;
}

describe('a creator’s room', () => {
  it('is a chat with the creator’s profile beside it, and no coupons or showcase', async () => {
    const { feed } = await openRoom();

    expect(screen.getByRole('heading', { level: 2, name: 'Sala de @canal.do.cultivo' })).toBeInTheDocument();
    expect(await within(feed).findByText(/Saiu o ep\. 13/)).toBeInTheDocument();
    expect(within(feed).getAllByText('Criador')).toHaveLength(2);
    expect(within(rowOf(feed, 'Qual a proporção de composto por litro de água?')).getByRole('button', { name: 'Denunciar' })).toBeInTheDocument();
    const mine = rowOf(feed, anaMessage);
    expect(within(mine).getByText('(editada)')).toBeInTheDocument();
    expect(within(mine).getByRole('button', { name: 'Editar' })).toBeInTheDocument();
    expect(within(mine).getByRole('button', { name: 'Apagar' })).toBeInTheDocument();
    expect(within(mine).queryByRole('button', { name: 'Denunciar' })).not.toBeInTheDocument();

    const profile = screen.getByRole('region', { name: '@canal.do.cultivo' });
    expect(within(profile).getByText('Vídeos semanais de cultivo orgânico, do clone à cura.')).toBeInTheDocument();
    expect(within(profile).getByRole('button', { name: 'Reportar um problema com o parceiro' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Cupons' })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Vitrine' })).not.toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Mensagem' })).toHaveAttribute('placeholder', 'Escreva na sala de @canal.do.cultivo…');
    expect(document.title).toBe('@canal.do.cultivo · Parceiros · OGLAB');
  });

  it('sends a message with Enter, and says why an empty one is not sent', async () => {
    const user = userEvent.setup();
    const { feed } = await openRoom();
    const box = screen.getByRole('textbox', { name: 'Mensagem' });

    await user.type(box, '   {Enter}');
    // The composer's own line, which describes the box; the screen reader's copy in the
    // alert region follows two animation frames later, so the text alone may match twice.
    expect(box).toHaveAccessibleDescription(/Escreva a mensagem\.$/);
    expect(box).toHaveAttribute('aria-invalid', 'true');

    await user.clear(box);
    expect(box).not.toHaveAttribute('aria-invalid');
    await user.type(box, 'Vou testar com água descansada também.{Enter}');
    expect(await within(feed).findByText('Vou testar com água descansada também.')).toBeInTheDocument();
    expect(box).toHaveValue('');
    expect(mockRoomMessages(canalRoomId).at(-1)).toMatchObject({ author: 'aninha', text: 'Vou testar com água descansada também.' });
  });

  it('counts the characters near the limit and sends with the button', async () => {
    const user = userEvent.setup();
    const { feed } = await openRoom();
    const box = screen.getByRole('textbox', { name: 'Mensagem' });

    await user.click(box);
    await user.paste('a'.repeat(3600));
    expect(screen.getByText('3.600 de 4.000 caracteres')).toBeInTheDocument();
    await user.paste('a'.repeat(500));
    expect(screen.getByText('4.100 de 4.000 caracteres, acima do limite')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Enviar' }));
    expect(screen.getByText('A mensagem pode ter até 4.000 caracteres.')).toBeInTheDocument();

    await user.clear(box);
    await user.type(box, 'Pelo botão.');
    await user.click(screen.getByRole('button', { name: 'Enviar' }));
    expect(await within(feed).findByText('Pelo botão.')).toBeInTheDocument();
  });

  it('says when a message was not sent', async () => {
    const user = userEvent.setup();
    useScenarios('default', 'rate-limited');
    await openRoom();

    await user.type(screen.getByRole('textbox', { name: 'Mensagem' }), 'Muitas.{Enter}');
    expect(await screen.findByText(roomSendFailures.rateLimited)).toBeInTheDocument();

    server.use(http.post(roomPaths.messages(canalRoomId), () => HttpResponse.json(nicknameRequired.body, { status: 409 })));
    await user.type(screen.getByRole('textbox', { name: 'Mensagem' }), '{Enter}');
    expect(await screen.findByText(roomSendFailures.nicknameRequired)).toBeInTheDocument();
  });

  it('edits the reader’s own message, which then says «(editada)»', async () => {
    const user = userEvent.setup();
    const { feed } = await openRoom();

    await user.click(within(rowOf(feed, 'Qual a proporção de composto por litro de água?')).getByRole('button', { name: 'Denunciar' }));
    await user.click(within(screen.getByRole('dialog', { name: 'Denunciar esta mensagem?' })).getByRole('button', { name: 'Cancelar' }));

    await user.click(within(rowOf(feed, anaMessage)).getByRole('button', { name: 'Editar' }));
    const dialog = screen.getByRole('dialog', { name: 'Editar mensagem' });
    const field = within(dialog).getByRole('textbox', { name: 'Mensagem' });
    await user.clear(field);
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    expect(await within(dialog).findByText('Escreva a mensagem.')).toBeInTheDocument();

    await user.type(field, 'Testei e deu certo.');
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    expect(await within(feed).findByText('Testei e deu certo.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('says why an edit was not saved', async () => {
    const user = userEvent.setup();
    useScenarios('default', 'forbidden');
    const { feed } = await openRoom();

    await user.click(within(rowOf(feed, anaMessage)).getByRole('button', { name: 'Editar' }));
    await user.click(within(screen.getByRole('dialog', { name: 'Editar mensagem' })).getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText('Sua conta não pode fazer isso nesta sala.')).toBeInTheDocument();
  });

  it('deletes the reader’s own message for good', async () => {
    const user = userEvent.setup();
    const { feed } = await openRoom();

    await user.click(within(rowOf(feed, anaMessage)).getByRole('button', { name: 'Apagar' }));
    const dialog = screen.getByRole('dialog', { name: 'Apagar esta mensagem?' });
    await user.click(within(dialog).getByRole('button', { name: 'Apagar' }));

    expect(await screen.findByText('Mensagem apagada.')).toBeInTheDocument();
    expect(within(feed).queryByText(/Testei semana passada/)).not.toBeInTheDocument();
    expect(mockRoomMessages(canalRoomId)).toHaveLength(3);
  });

  it('drops a message already gone when its deletion is refused', async () => {
    const user = userEvent.setup();
    const { feed } = await openRoom();
    server.use(http.delete(`${roomPaths.messages(canalRoomId)}/:messageId`, () => HttpResponse.json(notFound.body, { status: 404 })));

    await user.click(within(rowOf(feed, anaMessage)).getByRole('button', { name: 'Apagar' }));
    await user.click(within(screen.getByRole('dialog', { name: 'Apagar esta mensagem?' })).getByRole('button', { name: 'Apagar' }));

    expect(await screen.findByText('Esta mensagem não existe mais, ou a sala fechou.')).toBeInTheDocument();
    expect(within(feed).queryByText(/Testei semana passada/)).not.toBeInTheDocument();
  });

  it('says why a deletion failed otherwise, and keeps the message', async () => {
    const user = userEvent.setup();
    useScenarios('default', 'error');
    const { feed } = await openRoom();

    await user.click(within(rowOf(feed, anaMessage)).getByRole('button', { name: 'Apagar' }));
    await user.click(within(screen.getByRole('dialog', { name: 'Apagar esta mensagem?' })).getByRole('button', { name: 'Apagar' }));

    expect(await screen.findByText('Não foi possível concluir agora. Tente de novo em instantes.')).toBeInTheDocument();
    expect(within(feed).getByText(/Testei semana passada/)).toBeInTheDocument();
  });

  it('reports another member’s message', async () => {
    const user = userEvent.setup();
    const { feed } = await openRoom();

    await user.click(within(rowOf(feed, 'Qual a proporção de composto por litro de água?')).getByRole('button', { name: 'Denunciar' }));
    const dialog = screen.getByRole('dialog', { name: 'Denunciar esta mensagem?' });
    expect(dialog).toHaveTextContent('A mensagem de @cobalo vai para a análise da administração.');
    await user.click(within(dialog).getByRole('button', { name: 'Denunciar' }));

    expect(await screen.findByText('Denúncia enviada')).toBeInTheDocument();
    expect(mockRoomReports().flatMap((item) => item.reports.map((report) => report.reporter))).toEqual(['zion', 'aninha']);
  });

  it('says why a report was not sent', async () => {
    const user = userEvent.setup();
    useScenarios('default', 'error');
    const { feed } = await openRoom();

    await user.click(within(rowOf(feed, 'Qual a proporção de composto por litro de água?')).getByRole('button', { name: 'Denunciar' }));
    await user.click(within(screen.getByRole('dialog', { name: 'Denunciar esta mensagem?' })).getByRole('button', { name: 'Denunciar' }));
    expect(await screen.findByText('Não foi possível concluir agora. Tente de novo em instantes.')).toBeInTheDocument();
  });

  it('lets the creator delete any message of their room', async () => {
    const user = userEvent.setup();
    mockGiveSpace(lauraRoom, anaId, 'aninha');
    const { feed } = await openRoom(lauraRoom);
    const row = rowOf(feed, 'Episódio novo amanhã às 20h.');

    expect(within(row).queryByText('Criador')).not.toBeInTheDocument();
    expect(within(row).queryByRole('button', { name: 'Editar' })).not.toBeInTheDocument();
    await user.click(within(row).getByRole('button', { name: 'Apagar' }));
    await user.click(within(screen.getByRole('dialog', { name: 'Apagar esta mensagem?' })).getByRole('button', { name: 'Apagar' }));
    expect(await within(feed).findByText('A sala ainda está quieta.')).toBeInTheDocument();
  });

  it('says when the room is still quiet', async () => {
    const { feed } = await openRoom(quietRoom);

    expect(await within(feed).findByText('A sala ainda está quieta.')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Mensagem' })).toHaveAttribute('placeholder', 'Escreva na sala de @flor.de.resina…');
  });

  it('offers to read the messages again when they fail', async () => {
    const user = userEvent.setup();
    server.use(http.get(roomPaths.messages(canalRoomId), () => HttpResponse.json({ error: 'x' }, { status: 503 })));
    const { feed } = await openRoom();

    expect(await within(feed).findByText('Não foi possível carregar as mensagens.')).toBeInTheDocument();
    server.resetHandlers();
    await user.click(within(feed).getByRole('button', { name: 'Tentar novamente' }));
    expect(await within(feed).findByText(/Saiu o ep\. 13/)).toBeInTheDocument();
  });

  it('loads older messages as the reader reaches the top', async () => {
    vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver);
    for (let index = 0; index < roomPageSize; index += 1) {
      mockRoomPostAs(canalRoomId, 'zion', `Mensagem ${String(index + 1)} do zion.`);
    }
    const { feed } = await openRoom();

    expect(await within(feed).findByText('Mensagem 20 do zion.')).toBeInTheDocument();
    expect(within(feed).queryByText(/Saiu o ep\. 13/)).not.toBeInTheDocument();
    expect(within(feed).getByText('Role para cima para ver mensagens mais antigas')).toBeInTheDocument();
    act(() => {
      FakeIntersectionObserver.reach();
    });
    expect(await within(feed).findByText(/Saiu o ep\. 13/)).toBeInTheDocument();
    await waitFor(() => {
      expect(within(feed).queryByText('Role para cima para ver mensagens mais antigas')).not.toBeInTheDocument();
    });
  });

  it('shows what another member posts while the room is open, and leaves when the room closes', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'], shouldAdvanceTime: true });
    const { feed } = await openRoom();
    await within(feed).findByText(/Saiu o ep\. 13/);

    mockRoomPostAs(canalRoomId, 'zion', 'Aqui uso melaço junto e dá muita espuma, normal?');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_000);
    });
    expect(await within(feed).findByText('Aqui uso melaço junto e dá muita espuma, normal?')).toBeInTheDocument();

    mockPauseSpace(canalRoomId);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_000);
    });
    expect(await screen.findByText('Este parceiro não existe mais ou você não tem acesso a ele.')).toBeInTheDocument();
  });
});
