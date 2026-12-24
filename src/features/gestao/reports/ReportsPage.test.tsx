import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { errorToastText } from '../../../test/errorToast';
import reportsDefault from '../../../../contracts/diaries/v1/reports.default.json';
import { mockCommunityRemovals, mockCommunityReportQueue } from '../../../mocks/communityHandlers';
import { mockDiscussionReportQueue, mockDiscussionRemovals } from '../../../mocks/discussionsHandlers';
import { brunoId } from '../../../mocks/mockDirectory';
import { mockPartnerAudit, mockPartnerReportQueue } from '../../../mocks/partnersHandlers';
import { canalRoomId, mockRoomMessages } from '../../../mocks/roomStore';
import {
  type DiaryWriteScenario,
  type ReportsScenario,
  diariesHandlers,
  mockMessageExists,
  mockSuspensionOf,
  resetMockDiaries,
} from '../../../mocks/diariesHandlers';
import { expectStableLayout, layoutShape } from '../../../test/layoutStability';
import { renderRoute } from '../../../test/renderRoute';
import { server } from '../../../test/server';
import { reportPath } from '../gestaoPaths';
import { reportPaths } from './reportsApi';

const diaryEntry = reportsDefault.body.reports.find((entry) => entry.source === 'diary');
const cobaloMessage = diaryEntry?.messageId ?? '';
const cobaloAccount = diaryEntry?.author?.accountId ?? '';
/** Tabacaria Ponto, the reported partner space, the oldest reported. */
const tabacaria = reportsDefault.body.reports.find((entry) => entry.source === 'partner')?.partner?.id ?? '';
/** @cobalo's question in the room of @canal.do.cultivo, the newest reported. */
const roomMessage = reportsDefault.body.reports.find((entry) => entry.source === 'room')?.messageId ?? '';
/** @stoned's message in «Boteco», the newest reported in Comunidade. */
const communityMessage = reportsDefault.body.reports.find((entry) => entry.source === 'community')?.messageId ?? '';
/** @cobalo's reply in «Folhas amarelando na 3ª semana de flora», the newest reported outside the rooms. */
const replyMessage = reportsDefault.body.reports.find((entry) => entry.source === 'discussion')?.messageId ?? '';
/** @stoned's message in «Zion: solo vivo», the newest reported in a diary. */
const stonedMessage = '00000000-0000-4000-8000-0000000000e6';
/** @bruno's message, an admin's. */
const brunoMessage = '00000000-0000-4000-8000-0000000000e7';

function useScenarios(scenarios: { reports?: ReportsScenario; writes?: DiaryWriteScenario }) {
  server.use(...diariesHandlers({ diaries: 'default', ...scenarios }));
}

function usePhone() {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

function listTile() {
  return screen.getByRole('region', { name: 'Denúncias abertas' });
}

function detailTile() {
  return screen.getByRole('region', { name: 'Mensagem denunciada' });
}

async function openQueue(path = '/gestao/denuncias') {
  const view = renderRoute(path, { session: 'admin' });
  await within(await screen.findByRole('list', { name: 'Mensagens denunciadas' })).findAllByRole('link');
  return view;
}

describe('«Gestão» › «Denúncias»', () => {
  it('lists the reported messages, the most recently reported first, and opens the first beside them', async () => {
    const { router } = await openQueue();

    const rows = within(screen.getByRole('list', { name: 'Mensagens denunciadas' })).getAllByRole('link');
    expect(rows.map((row) => row.getAttribute('href'))).toEqual([
      reportPath(roomMessage),
      reportPath(communityMessage),
      reportPath(replyMessage),
      reportPath(stonedMessage),
      reportPath(cobaloMessage),
      reportPath(brunoMessage),
      reportPath(tabacaria),
    ]);
    expect(rows[0]).toHaveAccessibleName(
      'Qual a proporção de composto por litro de água? @cobalo · Sala de @canal.do.cultivo · 15/12/2026 16:41, 1 denúncia',
    );
    expect(rows[1]).toHaveAccessibleName('Vendo clone, chama no privado. @stoned · Comunidade › Boteco · 13/12/2026 09:02, 2 denúncias');
    expect(rows[2]).toHaveAccessibleName(
      'Tá na semana 3 de flora mesmo? Se for só nas de baixo pode ser só a planta puxando nitrogênio. @cobalo · Dúvidas › Folhas amarelando na 3ª semana de flora · 13/12/2026 06:31, 1 denúncia',
    );
    expect(rows[3]).toHaveAccessibleName(
      'Vendo sementes, chama no privado que eu passo o contato. @stoned · Zion: solo vivo · 06/12/2026 18:14, 3 denúncias',
    );
    expect(rows[6]).toHaveAccessibleName(
      'O link do WhatsApp leva para uma página que não existe. Tabacaria Ponto · Parceiro · Empreendedores · 04/12/2026 15:05, 2 denúncias',
    );
    expect(within(listTile()).getByText('7 abertas')).toBeInTheDocument();
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(reportPath(roomMessage));
    });
    // The row is marked once the route's render settles, which can follow the location by a tick on a slow runner.
    await waitFor(() => {
      expect(rows[0]).toHaveAttribute('aria-current', 'page');
    });
    expect(within(screen.getByRole('main')).getByRole('link', { name: 'Gestão' })).toHaveAttribute('href', '/gestao');
    expect(document.title).toBe('Denúncias · Gestão · OGLAB');
  });

  it('shows the message with its diary, author, dates and reporters', async () => {
    await openQueue(reportPath(cobaloMessage));
    const detail = detailTile();

    expect(within(detail).getByText('Que vigor! Qual substrato você usou nesse ciclo?')).toBeInTheDocument();
    const facts = within(detail).getAllByRole('definition').map((item) => item.textContent);
    expect(facts).toEqual([
      'Northern Lights no armário',
      '@cobalo',
      '07/12/2026 07:40',
      '07/12/2026 09:00',
      '2',
      '@aninha, @zion',
    ]);
    expect(within(detail).getAllByRole('term').map((item) => item.textContent)).toEqual([
      'Diário',
      'Autor',
      'Enviada em',
      'Primeira denúncia',
      'Denúncias',
      'Denunciada por',
    ]);
    expect(within(detail).getByRole('button', { name: 'Suspender @cobalo' })).toBeInTheDocument();
  });

  it('shows a discussion message with its forum and discussion, and removes it with the moderation’s reason', async () => {
    const user = userEvent.setup();
    await openQueue(reportPath(replyMessage));
    const detail = detailTile();

    expect(within(detail).getAllByRole('term').map((item) => item.textContent)).toEqual([
      'Discussão',
      'Autor',
      'Enviada em',
      'Primeira denúncia',
      'Denúncias',
      'Denunciada por',
    ]);
    expect(within(detail).getAllByRole('definition')[0]).toHaveTextContent('Dúvidas › Folhas amarelando na 3ª semana de flora');

    await user.click(within(detail).getByRole('button', { name: 'Remover mensagem' }));
    const dialog = screen.getByRole('dialog', { name: 'Remover mensagem?' });
    expect(dialog).toHaveTextContent('passa a aparecer como «Mensagem removida pela moderação.»');
    await user.click(within(dialog).getByRole('button', { name: 'Remover mensagem' }));

    expect(await screen.findByText('Mensagem removida.')).toBeInTheDocument();
    expect(mockDiscussionReportQueue()).toEqual([]);
    expect(mockDiscussionRemovals()).toContainEqual(expect.objectContaining({ targetId: replyMessage, reason: 'Removida em «Denúncias».' }));
  });

  it('shows a room message with its room, and deletes it for good', async () => {
    const user = userEvent.setup();
    await openQueue(reportPath(roomMessage));
    const detail = detailTile();

    expect(within(detail).getAllByRole('definition')[0]).toHaveTextContent('Sala de @canal.do.cultivo');
    expect(within(detail).getAllByRole('term')[0]).toHaveTextContent('Sala');

    await user.click(within(detail).getByRole('button', { name: 'Excluir mensagem' }));
    const dialog = screen.getByRole('dialog', { name: 'Excluir mensagem?' });
    expect(dialog).toHaveTextContent('A mensagem de @cobalo sai da sala de @canal.do.cultivo para sempre, e as denúncias dela são fechadas.');
    await user.click(within(dialog).getByRole('button', { name: 'Excluir mensagem' }));

    expect(await screen.findByText('Mensagem excluída.')).toBeInTheDocument();
    expect(mockRoomMessages(canalRoomId).some((message) => message.id === roomMessage)).toBe(false);
  });

  it('ignores a room message’s reports with its own words', async () => {
    const user = userEvent.setup();
    await openQueue(reportPath(roomMessage));

    await user.click(within(detailTile()).getByRole('button', { name: 'Ignorar' }));
    expect(await screen.findByText('Denúncias ignoradas. A mensagem continua na sala.')).toBeInTheDocument();
    expect(mockRoomMessages(canalRoomId).some((message) => message.id === roomMessage)).toBe(true);
  });

  it('shows a community message with its tab, and removes it as the moderation does', async () => {
    const user = userEvent.setup();
    await openQueue(reportPath(communityMessage));
    const detail = detailTile();

    expect(within(detail).getByText('Vendo clone, chama no privado.')).toBeInTheDocument();
    expect(within(detail).getAllByRole('term')[0]).toHaveTextContent('Comunidade');
    expect(within(detail).getAllByRole('definition')[0]).toHaveTextContent('Comunidade › Boteco');

    await user.click(within(detail).getByRole('button', { name: 'Remover mensagem' }));
    const dialog = screen.getByRole('dialog', { name: 'Remover mensagem?' });
    expect(dialog).toHaveTextContent(
      'A mensagem de @stoned na aba «Boteco» passa a aparecer como «Mensagem removida pela moderação.», e as denúncias dela são fechadas. A remoção fica registrada.',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Remover mensagem' }));

    expect(await screen.findByText('Mensagem removida.')).toBeInTheDocument();
    expect(mockCommunityRemovals()).toEqual([{ messageId: communityMessage, by: brunoId, reason: 'Removida em «Denúncias».' }]);
  });

  it('ignores a community message’s reports with its own words', async () => {
    const user = userEvent.setup();
    await openQueue(reportPath(communityMessage));

    await user.click(within(detailTile()).getByRole('button', { name: 'Ignorar' }));
    expect(await screen.findByText('Denúncias ignoradas. A mensagem continua na aba.')).toBeInTheDocument();
    expect(mockCommunityReportQueue()).toEqual([]);
    expect(mockCommunityRemovals()).toEqual([]);
  });

  it('ignores a discussion message’s reports with its own words', async () => {
    const user = userEvent.setup();
    await openQueue(reportPath(replyMessage));

    await user.click(within(detailTile()).getByRole('button', { name: 'Ignorar' }));
    expect(await screen.findByText('Denúncias ignoradas. A mensagem continua na discussão.')).toBeInTheDocument();
    expect(mockDiscussionReportQueue()).toEqual([]);
  });

  it('shows a reported partner space with its source, a link to it and what each member wrote', async () => {
    await openQueue(reportPath(tabacaria));
    const detail = screen.getByRole('region', { name: 'Parceiro denunciado' });

    expect(within(detail).getAllByRole('term').map((item) => item.textContent)).toEqual([
      'Origem',
      'Parceiro',
      'Responsável',
      'Situação',
      'Primeira denúncia',
      'Denúncias',
    ]);
    expect(within(detail).getAllByRole('definition').map((item) => item.textContent)).toEqual([
      'Parceiro · Empreendedores',
      'Tabacaria Ponto',
      '@tabacaria.ponto',
      'No ar',
      '04/12/2026 12:20',
      '2',
    ]);
    expect(within(detail).getByRole('link', { name: 'Tabacaria Ponto' })).toHaveAttribute('href', `/parceiros/${tabacaria}`);
    const told = within(within(detail).getByRole('region', { name: 'O que os membros relataram' })).getAllByRole('listitem');
    expect(told.map((item) => item.textContent)).toEqual([
      '@zion · 04/12/2026 12:20O cupom PONTO10 não funciona no site: aparece como expirado.',
      '@aninha · 04/12/2026 15:05O link do WhatsApp leva para uma página que não existe.',
    ]);
    expect(within(detail).getByRole('button', { name: 'Ignorar' })).toBeInTheDocument();
    expect(within(detail).getByRole('button', { name: 'Pausar espaço' })).toBeInTheDocument();
    expect(within(detail).queryByRole('button', { name: /Suspender|Excluir|Remover/ })).not.toBeInTheDocument();
  });

  it('pauses a reported partner space with a required reason of one paragraph', async () => {
    const user = userEvent.setup();
    const { router } = await openQueue(reportPath(tabacaria));

    await user.click(within(screen.getByRole('region', { name: 'Parceiro denunciado' })).getByRole('button', { name: 'Pausar espaço' }));
    const dialog = screen.getByRole('dialog', { name: 'Pausar espaço?' });
    expect(dialog).toHaveTextContent('«Tabacaria Ponto» some para os membros até a moderação reativá-lo');
    const reason = within(dialog).getByRole('textbox', { name: 'Motivo' });
    expect(reason).toHaveFocus();
    const before = layoutShape(dialog);

    await user.click(within(dialog).getByRole('button', { name: 'Pausar espaço' }));
    expect(reason).toHaveAccessibleDescription(/Escreva o motivo\./);
    await user.type(reason, 'Cupom vencido.{Enter}Links quebrados.');
    await user.click(within(dialog).getByRole('button', { name: 'Pausar espaço' }));
    expect(reason).toHaveAccessibleDescription(/Escreva o motivo num parágrafo só, sem quebra de linha\./);
    expectStableLayout(dialog, before);
    expect(mockPartnerAudit()).toEqual([]);

    await user.clear(reason);
    await user.type(reason, ' Cupom vencido e links quebrados. ');
    await user.click(within(dialog).getByRole('button', { name: 'Pausar espaço' }));

    expect(await screen.findByText('Espaço «Tabacaria Ponto» pausado. As denúncias foram fechadas.')).toBeInTheDocument();
    expect(mockPartnerAudit()).toEqual([
      expect.objectContaining({ action: 'partner_paused', partnerId: tabacaria, reason: 'Cupom vencido e links quebrados.' }),
    ]);
    expect(mockPartnerReportQueue()).toEqual([]);
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(reportPath(brunoMessage));
    });
  });

  it('ignores a partner space’s reports, and shows a refused pause in its dialog', async () => {
    const user = userEvent.setup();
    useScenarios({ writes: 'rate-limited' });
    await openQueue(reportPath(tabacaria));

    await user.click(within(screen.getByRole('region', { name: 'Parceiro denunciado' })).getByRole('button', { name: 'Pausar espaço' }));
    const dialog = screen.getByRole('dialog', { name: 'Pausar espaço?' });
    await user.type(within(dialog).getByRole('textbox', { name: 'Motivo' }), 'Cupom vencido.');
    await user.click(within(dialog).getByRole('button', { name: 'Pausar espaço' }));
    expect(await within(dialog).findByText('Muitas ações seguidas. Aguarde um minuto e tente de novo.')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));

    useScenarios({});
    await user.click(within(screen.getByRole('region', { name: 'Parceiro denunciado' })).getByRole('button', { name: 'Ignorar' }));
    expect(await screen.findByText('Denúncias ignoradas. O espaço continua no ar.')).toBeInTheDocument();
    expect(mockPartnerReportQueue()).toEqual([]);
    expect(mockPartnerAudit()).toEqual([]);
  });

  it('says a pause that found the space resolved, and reads the queue again', async () => {
    const user = userEvent.setup();
    await openQueue(reportPath(tabacaria));
    server.use(http.post(reportPaths.pause(tabacaria), () => HttpResponse.json({ error: 'Not found.' }, { status: 404 })));

    await user.click(within(screen.getByRole('region', { name: 'Parceiro denunciado' })).getByRole('button', { name: 'Pausar espaço' }));
    const dialog = screen.getByRole('dialog', { name: 'Pausar espaço?' });
    await user.type(within(dialog).getByRole('textbox', { name: 'Motivo' }), 'Cupom vencido.');
    await user.click(within(dialog).getByRole('button', { name: 'Pausar espaço' }));
    expect(
      await within(dialog).findByText('Esta denúncia já foi resolvida ou a mensagem foi apagada. A lista foi atualizada.'),
    ).toBeInTheDocument();
  });

  it('offers only «Ignorar» for a space the moderation already paused', async () => {
    const entry = reportsDefault.body.reports.find((item) => item.source === 'partner');
    server.use(
      http.get(reportPaths.list, () =>
        HttpResponse.json({ reports: [{ ...entry, partner: { ...entry?.partner, paused: true } }] }, { headers: { 'Cache-Control': 'no-store' } }),
      ),
    );
    await openQueue(reportPath(tabacaria));
    const detail = screen.getByRole('region', { name: 'Parceiro denunciado' });

    expect(within(detail).getByText('Pausado pela moderação')).toBeInTheDocument();
    expect(within(detail).getByText('O espaço já está pausado: «Ignorar» fecha as denúncias.')).toBeInTheDocument();
    expect(within(detail).queryByRole('button', { name: 'Pausar espaço' })).not.toBeInTheDocument();
  });

  it('offers no suspension for an admin’s message, with a note', async () => {
    await openQueue(reportPath(brunoMessage));
    const detail = detailTile();

    expect(within(detail).queryByRole('button', { name: /Suspender/ })).not.toBeInTheDocument();
    expect(within(detail).getByText('@bruno tem o cargo admin: a suspensão não se aplica.')).toBeInTheDocument();
    expect(within(detail).getByRole('button', { name: 'Ignorar' })).toBeInTheDocument();
  });

  it('ignores the reports, keeps the message and opens the next', async () => {
    const user = userEvent.setup();
    const { router } = await openQueue(reportPath(stonedMessage));

    await user.click(within(detailTile()).getByRole('button', { name: 'Ignorar' }));
    expect(await screen.findByText('Denúncias ignoradas. A mensagem continua no diário.')).toBeInTheDocument();
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(reportPath(cobaloMessage));
    });
    expect(within(listTile()).getByText('6 abertas')).toBeInTheDocument();
    expect(mockMessageExists(stonedMessage)).toBe(true);
    expect(listTile().querySelector('h2')).toHaveFocus();
  });

  it('deletes the message after a confirmation', async () => {
    const user = userEvent.setup();
    await openQueue(reportPath(cobaloMessage));

    await user.click(within(detailTile()).getByRole('button', { name: 'Excluir mensagem' }));
    const dialog = screen.getByRole('dialog', { name: 'Excluir mensagem?' });
    expect(dialog).toHaveTextContent(
      'A mensagem de @cobalo sai do diário «Northern Lights no armário» para sempre, e as denúncias dela são fechadas.',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    expect(mockMessageExists(cobaloMessage)).toBe(true);

    await user.click(within(detailTile()).getByRole('button', { name: 'Excluir mensagem' }));
    await user.click(within(screen.getByRole('dialog', { name: 'Excluir mensagem?' })).getByRole('button', { name: 'Excluir mensagem' }));
    expect(await screen.findByText('Mensagem excluída.')).toBeInTheDocument();
    expect(mockMessageExists(cobaloMessage)).toBe(false);
    expect(within(listTile()).queryByRole('link', { name: /Que vigor/ })).not.toBeInTheDocument();
  });

  it('suspends the author with a required reason, for the chosen time, deleting the message when asked', async () => {
    const user = userEvent.setup();
    await openQueue(reportPath(cobaloMessage));

    await user.click(within(detailTile()).getByRole('button', { name: 'Suspender @cobalo' }));
    const dialog = screen.getByRole('dialog', { name: 'Suspender @cobalo' });
    const before = layoutShape(dialog);
    expect(within(dialog).getByRole('radio', { name: '7 dias' })).toBeChecked();
    expect(within(dialog).getByRole('radio', { name: '30 dias' })).not.toBeChecked();
    expect(within(dialog).getByRole('radio', { name: 'Sem prazo' })).not.toBeChecked();

    await user.click(within(dialog).getByRole('button', { name: 'Suspender' }));
    const reason = within(dialog).getByRole('textbox', { name: 'Motivo' });
    expect(reason).toHaveFocus();
    expect(reason).toHaveAccessibleDescription(/Escreva o motivo\./);
    expectStableLayout(dialog, before);
    expect(mockSuspensionOf(cobaloAccount)).toBeUndefined();

    await user.click(within(dialog).getByRole('radio', { name: 'Sem prazo' }));
    await user.type(reason, 'Venda de sementes.');
    await user.click(within(dialog).getByRole('checkbox', { name: 'Excluir a mensagem também' }));
    await user.click(within(dialog).getByRole('button', { name: 'Suspender' }));

    expect(await screen.findByText('Conta de @cobalo suspensa sem prazo. Mensagem excluída.')).toBeInTheDocument();
    expect(mockSuspensionOf(cobaloAccount)).toEqual({ duration: 'none', reason: 'Venda de sementes.', deleteMessage: true });
    expect(mockMessageExists(cobaloMessage)).toBe(false);
  });

  it('suspends for 7 days and keeps the message', async () => {
    const user = userEvent.setup();
    await openQueue(reportPath(stonedMessage));

    await user.click(within(detailTile()).getByRole('button', { name: 'Suspender @stoned' }));
    const dialog = screen.getByRole('dialog', { name: 'Suspender @stoned' });
    await user.type(within(dialog).getByRole('textbox', { name: 'Motivo' }), 'Venda.');
    await user.click(within(dialog).getByRole('button', { name: 'Suspender' }));

    expect(await screen.findByText('Conta de @stoned suspensa por 7 dias.')).toBeInTheDocument();
    expect(mockMessageExists(stonedMessage)).toBe(true);
  });

  it('shows a refused action in its dialog, keeping its shape', async () => {
    const user = userEvent.setup();
    useScenarios({ writes: 'rate-limited' });
    await openQueue(reportPath(stonedMessage));

    await user.click(within(detailTile()).getByRole('button', { name: 'Excluir mensagem' }));
    const dialog = screen.getByRole('dialog', { name: 'Excluir mensagem?' });
    const before = layoutShape(dialog);
    await user.click(within(dialog).getByRole('button', { name: 'Excluir mensagem' }));
    expect(await within(dialog).findByText('Muitas ações seguidas. Aguarde um minuto e tente de novo.')).toBeInTheDocument();
    expectStableLayout(dialog, before);
    expect(mockMessageExists(stonedMessage)).toBe(true);
  });

  it('says when a report was resolved elsewhere, and reads the queue again', async () => {
    const user = userEvent.setup();
    await openQueue(reportPath(stonedMessage));
    // Another admin ignores it meanwhile.
    server.use(http.post(reportPaths.ignore(stonedMessage), () => HttpResponse.json({ error: 'Not found.' }, { status: 404 })));

    await user.click(within(detailTile()).getByRole('button', { name: 'Ignorar' }));
    await waitFor(() => {
      expect(errorToastText()).toBe(
        'Não foi possível concluir. Esta denúncia já foi resolvida ou a mensagem foi apagada. A lista foi atualizada.',
      );
    });
  });

  it('shows the empty queue', async () => {
    resetMockDiaries('default', 'default', 'default', 'empty');
    renderRoute('/gestao/denuncias', { session: 'admin' });

    expect(await screen.findByText('Nenhuma denúncia aberta.')).toBeInTheDocument();
    expect(within(detailTile()).getByText('Nada para revisar.')).toBeInTheDocument();
    expect(within(listTile()).getByText('0 abertas')).toBeInTheDocument();
  });

  it('shows a queue that failed, and reads it again', async () => {
    const user = userEvent.setup();
    useScenarios({ reports: 'error' });
    renderRoute('/gestao/denuncias', { session: 'admin' });

    expect(await screen.findByText('Não foi possível carregar as denúncias.')).toBeInTheDocument();
    server.resetHandlers();
    await user.click(within(listTile()).getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByRole('list', { name: 'Mensagens denunciadas' })).toBeInTheDocument();
  });

  it('says a report that is not in the queue is resolved', async () => {
    renderRoute(reportPath('00000000-0000-4000-8000-00000000ffff'), { session: 'admin' });
    expect(await screen.findByText('Esta denúncia já foi resolvida ou a mensagem foi apagada.')).toBeInTheDocument();
  });

  it('is the not-found page for a member who is not an admin, with no request', async () => {
    const requests: string[] = [];
    server.events.on('request:start', ({ request }) => {
      requests.push(new URL(request.url).pathname);
    });
    renderRoute('/gestao/denuncias');

    expect(await screen.findByRole('heading', { level: 1, name: 'Página não encontrada' })).toBeInTheDocument();
    expect(requests.filter((path) => path.startsWith('/admin'))).toEqual([]);
    server.events.removeAllListeners('request:start');
  });

  it('keeps the list and the message as separate screens on a phone', async () => {
    usePhone();
    const user = userEvent.setup();
    renderRoute('/gestao/denuncias', { session: 'admin' });

    await user.click(await screen.findByRole('link', { name: /Que vigor/ }));
    expect(screen.queryByRole('region', { name: 'Denúncias abertas' })).not.toBeInTheDocument();
    const detail = detailTile();
    expect(within(detail).getByText('Que vigor! Qual substrato você usou nesse ciclo?')).toBeInTheDocument();

    await user.click(within(detail).getByRole('button', { name: 'Ignorar' }));
    expect(await screen.findByRole('region', { name: 'Denúncias abertas' })).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: /Vendo sementes/ }));
    await user.click(within(detailTile()).getByRole('link', { name: 'Denúncias' }));
    expect(await screen.findByRole('region', { name: 'Denúncias abertas' })).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: /Tabacaria Ponto/ }));
    const partner = screen.getByRole('region', { name: 'Parceiro denunciado' });
    expect(within(partner).getByRole('link', { name: 'Tabacaria Ponto' })).toBeInTheDocument();
    await user.click(within(partner).getByRole('link', { name: 'Denúncias' }));
    expect(await screen.findByRole('region', { name: 'Denúncias abertas' })).toBeInTheDocument();
  });
});
