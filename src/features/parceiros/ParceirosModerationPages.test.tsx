import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import reviewDefault from '../../../contracts/partners/v1/review.default.json';
import { addOverride } from '../../mocks/accessStore';
import { anaId, brunoId } from '../../mocks/mockDirectory';
import {
  type PartnerWriteScenario,
  type PartnersScenario,
  mockPartnerAudit,
  partnersHandlers,
  resetMockPartners,
} from '../../mocks/partnersHandlers';
import { renderRoute } from '../../test/renderRoute';
import { server } from '../../test/server';
import { partnerPaths } from './api/partnerPaths';
import { parceirosPaths } from './parceirosPaths';
import { changesSummary, diffContent, reviewItemLine } from './spaceText';

const growbox = '7a1c0e2f-3b4d-4e5f-8a6b-0c1d2e3f4a01';
const lampada = '7a1c0e2f-3b4d-4e5f-8a6b-0c1d2e3f4a05';
const canal = '7a1c0e2f-3b4d-4e5f-8a6b-0c1d2e3f4a09';
const marcenaria = '7a1c0e2f-3b4d-4e5f-8a6b-0c1d2e3f4a06';

function setScenarios(partners: PartnersScenario, writes: PartnerWriteScenario = 'default') {
  resetMockPartners(partners);
  server.use(...partnersHandlers({ partners, writes }));
}

/** Below `md`. */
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

function renderModeration(path: string = parceirosPaths.moderation) {
  return renderRoute(path, { session: 'admin' });
}

const queue = () => screen.getByRole('region', { name: 'Parceiros' });
const findQueue = () => screen.findByRole('region', { name: 'Parceiros' });

describe('the moderation texts', () => {
  const none = { added: 0, changed: 0, removed: 0 };
  const changes = { isNew: false, profile: false, links: false, coupons: none, products: none };

  it('sum up what a sending changes', () => {
    expect(changesSummary({ ...changes, isNew: true })).toBe('Espaço novo: primeira publicação');
    expect(changesSummary(changes)).toBe('Nenhuma mudança');
    expect(
      changesSummary({ ...changes, profile: true, links: true, coupons: { added: 1, changed: 2, removed: 1 }, products: { added: 2, changed: 1, removed: 3 } }),
    ).toBe('Perfil, Links, 1 cupom novo, 2 cupons alterados, 1 cupom removido, 2 produtos novos, 1 produto alterado e 3 produtos removidos');
  });

  it('say where a space stands when nothing is waiting', () => {
    const item = {
      id: growbox,
      section: { id: 'oficiais' as const, name: 'Parceiros OG Lab' },
      name: 'Growbox Sul',
      owner: { nickname: 'growboxsul' },
      submittedAt: '2026-12-14T14:28:00.000Z',
      updatedAt: '2026-12-14T14:28:00.000Z',
      changes: null,
    };
    expect(reviewItemLine({ ...item, reviewState: 'approved', paused: true })).toBe('Pausado');
    expect(reviewItemLine({ ...item, reviewState: 'refused', paused: false })).toBe('Recusado na última revisão');
    expect(reviewItemLine({ ...item, reviewState: 'editing', paused: false })).toBe('Em edição pelo dono');
    expect(reviewItemLine({ ...item, reviewState: 'approved', paused: false })).toBe('Publicado');
  });

  it('tell what a proposal keeps', () => {
    const { published } = reviewDefault.body.review;
    expect(diffContent(published, published).unchanged).toBe('nome, chamada, descrição, local, entrega, etiquetas, links, cupom OGLAB10 e a vitrine.');
    const everything = { ...published, name: 'X', headline: 'Y', description: 'Z', location: 'L', delivery: 'D', tags: [], links: [], coupons: [], products: [] };
    expect(diffContent(everything, published).unchanged).toBeNull();
  });
});

describe('Moderação de parceiros', () => {
  it('refuses a member without «moderate»', async () => {
    renderRoute(parceirosPaths.moderation);

    expect(await screen.findByText('Sua conta não pode fazer isso em Parceiros.')).toBeInTheDocument();
  });

  it('opens to a member holding «moderate» on Parceiros', async () => {
    addOverride(brunoId, anaId, { targetId: 'parceiros', action: 'moderate', effect: 'allow', reason: 'Teste.', expiresAt: null });
    renderRoute(parceirosPaths.moderation);

    expect(await screen.findByRole('button', { name: 'Para revisar · 4' })).toBeInTheDocument();
  });

  it('offers to try again when the access cannot be read', async () => {
    server.use(http.get('/access/me', () => HttpResponse.json({ error: 'Unavailable.' }, { status: 503 })));
    const user = userEvent.setup();
    renderModeration();

    expect(await screen.findByText('Não foi possível conferir o seu acesso.')).toBeInTheDocument();
    server.resetHandlers();
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByRole('button', { name: 'Para revisar · 4' })).toBeInTheDocument();
  });

  it('lists the queue, oldest first, with its counts, and asks to choose one', async () => {
    renderModeration();

    expect(await screen.findByRole('heading', { level: 1, name: 'Moderação de parceiros' })).toBeInTheDocument();
    expect(await within(await findQueue()).findByRole('button', { name: 'Para revisar · 4' })).toHaveAttribute('aria-pressed', 'true');
    expect(within(queue()).getByRole('button', { name: 'Pausados · 1' })).toBeInTheDocument();
    expect(within(queue()).getByRole('button', { name: 'Todos · 28' })).toBeInTheDocument();
    const links = within(queue()).getAllByRole('link');
    expect(links.map((link) => link.getAttribute('href'))).toEqual([marcenaria, canal, lampada, growbox].map(parceirosPaths.review));
    expect(links[3]).toHaveTextContent('Growbox Sul1 cupom novo e 2 produtos novosParceiro OG Lab');
    expect(screen.getByText('Escolha um parceiro na fila para revisar.')).toBeInTheDocument();
  });

  it('shows what a sending changes and what it keeps, and approves it', async () => {
    const user = userEvent.setup();
    renderModeration(parceirosPaths.review(growbox));

    const detail = await screen.findByRole('region', { name: 'Growbox Sul' });
    expect(within(detail).getByText(/enviado por @growboxsul/)).toBeInTheDocument();
    const coupon = within(detail).getByRole('region', { name: 'Novo · cupom' });
    expect(within(coupon).getByText('TENDA15')).toBeInTheDocument();
    const products = within(detail).getByRole('region', { name: 'Novo · 2 produtos na vitrine' });
    expect(within(products).getByText('Tenda 120×120')).toBeInTheDocument();
    expect(within(products).getAllByRole('img', { name: 'Foto do produto (provisória)' })).toHaveLength(2);
    expect(within(detail).getByRole('region', { name: 'Sem mudança' })).toHaveTextContent(
      'nome, chamada, descrição, local, entrega, etiquetas, links, cupom OGLAB10 e 4 produtos.',
    );
    expect(within(queue()).getByRole('link', { name: /Growbox Sul/ })).toHaveAttribute('aria-current', 'true');

    await user.click(within(detail).getByRole('button', { name: 'Aprovar' }));
    expect(await screen.findByText('«Growbox Sul» aprovado e publicado.')).toBeInTheDocument();
    expect(await within(detail).findByText('Publicado: nada aguarda revisão.')).toBeInTheDocument();
    expect(await within(queue()).findByRole('button', { name: 'Para revisar · 3' })).toBeInTheDocument();
    expect(mockPartnerAudit().map(({ action, partnerId, reason }) => ({ action, partnerId, reason }))).toEqual([{ action: 'partner_approved', partnerId: growbox, reason: null }]);
  });

  it('refuses with a reason the owner will read', async () => {
    const user = userEvent.setup();
    renderModeration(parceirosPaths.review(lampada));

    const detail = await screen.findByRole('region', { name: 'Lâmpada Certa' });
    const profile = within(detail).getByRole('region', { name: 'Mudou · perfil (chamada)' });
    expect(within(profile).getByText('LEDs full spectrum revisados, com 3 anos de garantia.')).toBeInTheDocument();

    await user.click(within(detail).getByRole('button', { name: 'Recusar com motivo' }));
    const dialog = await screen.findByRole('dialog', { name: 'Recusar a revisão de Lâmpada Certa?' });
    await user.click(within(dialog).getByRole('button', { name: 'Recusar' }));
    expect(await within(dialog).findByText('Preencha este campo.')).toBeInTheDocument();
    await user.type(within(dialog).getByRole('textbox', { name: 'Motivo' }), 'Primeira linha{Enter}segunda');
    await user.click(within(dialog).getByRole('button', { name: 'Recusar' }));
    expect(await within(dialog).findByText('Escreva o motivo num parágrafo só, sem quebra de linha.')).toBeInTheDocument();
    await user.clear(within(dialog).getByRole('textbox', { name: 'Motivo' }));
    await user.type(within(dialog).getByRole('textbox', { name: 'Motivo' }), 'A garantia não está no site.');
    await user.click(within(dialog).getByRole('button', { name: 'Recusar' }));

    expect(await screen.findByText('Revisão de «Lâmpada Certa» recusada.')).toBeInTheDocument();
    expect(await within(detail).findByText('A última revisão foi recusada: nada aguarda revisão.')).toBeInTheDocument();
    expect(mockPartnerAudit().at(-1)).toMatchObject({ action: 'partner_refused', reason: 'A garantia não está no site.' });
  });

  it('shows changed links and a changed coupon with what it was', async () => {
    const user = userEvent.setup();
    renderModeration(parceirosPaths.review(canal));

    const links = await screen.findByRole('region', { name: 'Mudou · links' });
    expect(within(links).getByText('https://youtube.com/@canal.do.cultivo.example', { exact: false })).toBeInTheDocument();

    await user.click(within(queue()).getByRole('link', { name: /Marcenaria Raiz/ }));
    const changed = await screen.findByRole('region', { name: 'Alterado · cupom' });
    expect(within(changed).getByText(/^Antes:/)).toBeInTheDocument();
  });

  it('pauses a partner with a reason and reactivates it', async () => {
    const user = userEvent.setup();
    renderModeration(parceirosPaths.review(growbox));

    const detail = await screen.findByRole('region', { name: 'Growbox Sul' });
    await user.click(within(detail).getByRole('button', { name: 'Pausar parceiro' }));
    let dialog = await screen.findByRole('dialog', { name: 'Pausar Growbox Sul?' });
    await user.type(within(dialog).getByRole('textbox', { name: 'Motivo' }), 'Cupom não funciona.');
    await user.click(within(dialog).getByRole('button', { name: 'Pausar parceiro' }));
    expect(await screen.findByText('«Growbox Sul» pausado.')).toBeInTheDocument();
    expect(within(detail).getByText(/Cupom não funciona\./)).toBeInTheDocument();
    expect(within(detail).queryByRole('link', { name: 'ver o espaço publicado' })).not.toBeInTheDocument();
    expect(await within(queue()).findByRole('button', { name: 'Pausados · 2' })).toBeInTheDocument();

    await user.click(within(detail).getByRole('button', { name: 'Reativar parceiro' }));
    dialog = await screen.findByRole('dialog', { name: 'Reativar Growbox Sul?' });
    await user.click(within(dialog).getByRole('button', { name: 'Reativar' }));
    expect(await screen.findByText('«Growbox Sul» reativado: os membros voltam a vê-lo.')).toBeInTheDocument();
    expect(mockPartnerAudit().map((row) => row.action)).toEqual(['partner_paused', 'partner_unpaused']);
  });

  it('cancels the dialogs without a change', async () => {
    const user = userEvent.setup();
    renderModeration(parceirosPaths.review(growbox));

    const detail = await screen.findByRole('region', { name: 'Growbox Sul' });
    await user.click(within(detail).getByRole('button', { name: 'Recusar com motivo' }));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancelar' }));
    await user.click(within(detail).getByRole('button', { name: 'Pausar parceiro' }));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(mockPartnerAudit()).toEqual([]);
  });

  it('filters the paused spaces and every space, a page at a time', async () => {
    const user = userEvent.setup();
    renderModeration();

    await user.click(await within(await findQueue()).findByRole('button', { name: 'Pausados · 1' }));
    const paused = await within(queue()).findByRole('link', { name: /Vidro Fino/ });
    expect(paused).toHaveTextContent('Pausado');

    await user.click(paused);
    const detail = await screen.findByRole('region', { name: 'Vidro Fino' });
    expect(within(detail).getByText(/Links fora do ar desde o dia 12\./)).toBeInTheDocument();
    expect(within(detail).queryByRole('button', { name: 'Aprovar' })).not.toBeInTheDocument();
    await user.click(within(detail).getByRole('button', { name: 'Reativar parceiro' }));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancelar' }));

    await user.click(within(queue()).getByRole('button', { name: 'Todos · 28' }));
    await waitFor(() => {
      expect(within(queue()).getAllByRole('link')).toHaveLength(20);
    });
    await user.click(within(queue()).getByRole('button', { name: 'Mostrar mais' }));
    await waitFor(() => {
      expect(within(queue()).getAllByRole('link')).toHaveLength(28);
    });
    expect(within(queue()).queryByRole('button', { name: 'Mostrar mais' })).not.toBeInTheDocument();
  });

  it('reads the review again when it changed meanwhile, and says so', async () => {
    setScenarios('default', 'stale');
    const user = userEvent.setup();
    renderModeration(parceirosPaths.review(growbox));

    const detail = await screen.findByRole('region', { name: 'Growbox Sul' });
    await user.click(within(detail).getByRole('button', { name: 'Aprovar' }));
    expect(await screen.findByText('Este espaço mudou em outra aba. Os dados foram atualizados: confira e salve de novo.')).toBeInTheDocument();

    await user.click(within(detail).getByRole('button', { name: 'Pausar parceiro' }));
    const dialog = await screen.findByRole('dialog', { name: 'Pausar Growbox Sul?' });
    await user.type(within(dialog).getByRole('textbox', { name: 'Motivo' }), 'Teste.');
    await user.click(within(dialog).getByRole('button', { name: 'Pausar parceiro' }));
    expect(
      await within(dialog).findByText('Este espaço mudou em outra aba. Os dados foram atualizados: confira e salve de novo.'),
    ).toBeInTheDocument();
  });

  it('says when a decision finds nothing pending', async () => {
    const pending = reviewDefault.body.review;
    server.use(
      http.post(partnerPaths.decision(growbox), () =>
        HttpResponse.json({ error: 'The partner space has nothing waiting for review.' }, { status: 409 }),
      ),
    );
    const user = userEvent.setup();
    renderModeration(parceirosPaths.review(pending.id));

    const detail = await screen.findByRole('region', { name: 'Growbox Sul' });
    await user.click(within(detail).getByRole('button', { name: 'Aprovar' }));
    expect(await screen.findByText('Este espaço não está mais aguardando revisão.')).toBeInTheDocument();
  });

  it('says when reactivating fails', async () => {
    setScenarios('default', 'rate-limited');
    const user = userEvent.setup();
    renderModeration();

    await user.click(await within(await findQueue()).findByRole('button', { name: 'Pausados · 1' }));
    await user.click(await within(queue()).findByRole('link', { name: /Vidro Fino/ }));
    const detail = await screen.findByRole('region', { name: 'Vidro Fino' });
    await user.click(within(detail).getByRole('button', { name: 'Reativar parceiro' }));
    const dialog = await screen.findByRole('dialog', { name: 'Reativar Vidro Fino?' });
    await user.click(within(dialog).getByRole('button', { name: 'Reativar' }));
    expect(await within(dialog).findByText('Muitas ações seguidas. Aguarde um minuto e tente de novo.')).toBeInTheDocument();
  });

  it('shows a space never published as a whole', async () => {
    const { review } = reviewDefault.body;
    server.use(
      http.get(partnerPaths.review(growbox), () =>
        HttpResponse.json({
          review: {
            ...review,
            published: null,
            proposed: { ...review.proposed, links: [], location: '', delivery: '' },
            changes: { ...review.changes, isNew: true, profile: true },
          },
        }),
      ),
    );
    renderModeration(parceirosPaths.review(growbox));

    expect(await screen.findByRole('region', { name: 'Espaço novo · perfil' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Espaço novo · links' })).toHaveTextContent('Nenhum link.');
    expect(screen.getByRole('region', { name: 'Espaço novo · 2 cupons' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Espaço novo · 6 produtos' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'ver o espaço publicado' })).not.toBeInTheDocument();
  });

  it('shows a new space with its place and tags', async () => {
    const { review } = reviewDefault.body;
    server.use(
      http.get(partnerPaths.review(growbox), () =>
        HttpResponse.json({ review: { ...review, published: null, changes: { ...review.changes, isNew: true, profile: true } } }),
      ),
    );
    renderModeration(parceirosPaths.review(growbox));

    const profile = await screen.findByRole('region', { name: 'Espaço novo · perfil' });
    expect(profile).toHaveTextContent('Porto Alegre, RS · Entrega: Todo o Brasil');
    expect(profile).toHaveTextContent('Etiquetas: Espaço de cultivo, Iluminação, Ventilação');
    expect(screen.getByRole('region', { name: 'Espaço novo · links' })).toHaveTextContent('Site: https://growboxsul.example');
  });

  it('shows every field that changed, and the coupons and products removed or changed', async () => {
    const { review } = reviewDefault.body;
    const { published } = review;
    const [firstProduct, ...otherProducts] = published.products;
    server.use(
      http.get(partnerPaths.review(growbox), () =>
        HttpResponse.json({
          review: {
            ...review,
            proposed: {
              ...published,
              name: 'Growbox',
              description: 'Nova descrição.',
              location: 'Canoas, RS',
              delivery: '',
              tags: ['Iluminação'],
              links: [],
              coupons: [],
              products: [{ ...firstProduct, description: 'Agora com janela dupla.' }, ...otherProducts.slice(1)],
            },
            changes: {
              ...review.changes,
              profile: true,
              links: true,
              coupons: { added: 0, changed: 0, removed: 1 },
              products: { added: 0, changed: 1, removed: 1 },
            },
          },
        }),
      ),
    );
    renderModeration(parceirosPaths.review(growbox));

    const profile = await screen.findByRole('region', { name: 'Mudou · perfil (nome, descrição, local, entrega e etiquetas)' });
    expect(profile).toHaveTextContent('Antes: Porto Alegre, RSAgora: Canoas, RS');
    expect(profile).toHaveTextContent('Agora: (vazio)');
    expect(profile).toHaveTextContent('Agora: Iluminação');
    expect(screen.getByRole('region', { name: 'Mudou · links' })).toHaveTextContent('Nenhum link.');
    expect(screen.getByRole('region', { name: 'Removido · cupom' })).toHaveTextContent('OGLAB10');
    expect(screen.getByRole('region', { name: 'Alterado · produto' })).toHaveTextContent('Agora com janela dupla.');
    expect(screen.getByRole('region', { name: 'Removido · produto' })).toHaveTextContent('Exaustor 150 mm');
    expect(screen.getByRole('region', { name: 'Sem mudança' })).toHaveTextContent('chamada e 2 produtos.');
  });

  it('answers an unknown space as not found', async () => {
    renderModeration(parceirosPaths.review('00000000-0000-4000-8000-00000000ffff'));

    expect(await screen.findByText('Este parceiro não existe mais ou você não tem acesso a ele.')).toBeInTheDocument();
  });

  it('offers to try again when the queue or a review fails', async () => {
    setScenarios('error');
    const user = userEvent.setup();
    renderModeration(parceirosPaths.review(growbox));

    expect(await screen.findByText('Não foi possível carregar a fila.')).toBeInTheDocument();
    expect(await screen.findByText('Não foi possível concluir agora. Tente de novo em instantes.')).toBeInTheDocument();
    setScenarios('default');
    for (const button of screen.getAllByRole('button', { name: 'Tentar novamente' })) {
      await user.click(button);
    }
    expect(await screen.findByRole('region', { name: 'Growbox Sul' })).toBeInTheDocument();
    expect(await within(queue()).findByRole('button', { name: 'Para revisar · 4' })).toBeInTheDocument();
  });

  it('says when the queue is empty', async () => {
    setScenarios('empty');
    renderModeration();

    expect(await screen.findByText('Nada para revisar.')).toBeInTheDocument();
  });

  it('shows the queue and the detail as two screens on a phone', async () => {
    usePhone();
    const user = userEvent.setup();
    const { router } = renderModeration();

    await user.click(await within(await findQueue()).findByRole('link', { name: /Growbox Sul/ }));
    expect(await screen.findByRole('region', { name: 'Growbox Sul' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Parceiros' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Moderação de parceiros' })).toHaveFocus();

    await user.click(screen.getByRole('link', { name: '‹ Fila de revisão' }));
    expect(router.state.location.pathname).toBe(parceirosPaths.moderation);
    expect(await within(queue()).findByRole('link', { name: /Growbox Sul/ })).toBeInTheDocument();
    expect(screen.queryByText('Escolha um parceiro na fila para revisar.')).not.toBeInTheDocument();
  });
});
