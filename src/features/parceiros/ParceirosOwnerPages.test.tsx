import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';

import mineDefault from '../../../contracts/partners/v1/mine.default.json';
import nicknameRequired from '../../../contracts/partners/v1/nickname-required.json';
import spaceExists from '../../../contracts/partners/v1/space-exists.json';
import { addOverride } from '../../mocks/accessStore';
import { anaId, brunoId } from '../../mocks/mockDirectory';
import { type PartnerWriteScenario, type PartnersScenario, partnersHandlers, resetMockPartners } from '../../mocks/partnersHandlers';
import { connectSession } from '../../lib/session';
import { renderRoute } from '../../test/renderRoute';
import { server } from '../../test/server';
import { createFakeAuthClient } from '../../test/testAuthClient';
import { partnerPaths } from './api/partnerPaths';
import { MySpaceLinks } from './NewSpacePage';
import { parceirosPaths } from './parceirosPaths';
import { couponLine, formatDay, initialsOf, timeAgo, todayInSaoPaulo } from './spaceText';
import { dayError, splitTags, tagMessages, tagsError } from './spaceFields';

const growbox = '7a1c0e2f-3b4d-4e5f-8a6b-0c1d2e3f4a01';

function setScenarios(partners: PartnersScenario, writes: PartnerWriteScenario = 'default') {
  resetMockPartners(partners);
  server.use(...partnersHandlers({ partners, writes }));
}

/** Ana may keep a space among «Criadores de conteúdo», as the function would let her. */
function letAnaCreate() {
  addOverride(brunoId, anaId, { targetId: 'parceiros.criadores', action: 'create-space', effect: 'allow', reason: 'Teste.', expiresAt: null });
}

async function openGrowbox() {
  setScenarios('owner');
  const view = renderRoute(parceirosPaths.mySpace(growbox));
  expect(await screen.findByRole('heading', { level: 1, name: 'Editando meu espaço' })).toBeInTheDocument();
  return view;
}

const field = (name: string) => screen.getByRole('textbox', { name });

describe('the partners paths and texts', () => {
  it('encode each id', () => {
    expect(parceirosPaths.home).toBe('/parceiros');
    expect(parceirosPaths.partner('a b')).toBe('/parceiros/a%20b');
    expect(parceirosPaths.mySpace('a/b')).toBe('/parceiros/meu-espaco/a%2Fb');
    expect(parceirosPaths.newSpace).toBe('/parceiros/novo-espaco');
    expect(parceirosPaths.moderation).toBe('/parceiros/moderacao');
    expect(parceirosPaths.review('x')).toBe('/parceiros/moderacao/x');
  });

  it('write dates, initials, coupons and times in pt-BR', () => {
    expect(formatDay('2026-12-31')).toBe('31/12/2026');
    expect(initialsOf('Growbox Sul')).toBe('GS');
    expect(initialsOf('@canal.do.cultivo')).toBe('CD');
    expect(initialsOf('Vidro')).toBe('VI');
    expect(initialsOf('')).toBe('?');
    expect(todayInSaoPaulo(Date.UTC(2026, 11, 18, 2))).toBe('2026-12-17');
    const coupon = { id: 'c', percent: 10, code: 'OG10', scope: 'Em todo o site', validUntil: '2026-12-31' };
    expect(couponLine(coupon, '2026-12-17')).toBe('Em todo o site · Até 31/12/2026');
    expect(couponLine(coupon, '2027-01-01')).toBe('Em todo o site · Vencido em 31/12/2026');
    expect(couponLine({ ...coupon, validUntil: null }, '2027-01-01')).toBe('Em todo o site · Sem prazo');
    const now = Date.UTC(2026, 11, 17, 12);
    expect(timeAgo(new Date(now - 10_000).toISOString(), now)).toBe('agora');
    expect(timeAgo(new Date(now - 12 * 60_000).toISOString(), now)).toBe('há 12 min');
    expect(timeAgo(new Date(now - 3 * 3_600_000).toISOString(), now)).toBe('há 3 h');
    expect(timeAgo(new Date(now - 30 * 3_600_000).toISOString(), now)).toBe('ontem');
    expect(timeAgo('2026-12-10T12:00:00.000Z', now)).toBe('em 10/12/2026');
  });

  it('check the tags line and a coupon’s last day', () => {
    expect(splitTags(' Iluminação, , LED ')).toEqual(['Iluminação', 'LED']);
    expect(tagsError('Iluminação, LED')).toBeUndefined();
    expect(tagsError('a1, b2, c3, d4, e5, f6')).toBe(tagMessages[0]);
    expect(tagsError('a')).toBe(tagMessages[1]);
    expect(tagsError('LED, led')).toBe(tagMessages[2]);
    expect(tagsError('LE\u200BD')).toBe(tagMessages[3]);
    expect(dayError('')).toBeUndefined();
    expect(dayError('2026-12-31')).toBeUndefined();
    expect(dayError('2026-02-30')).toBeDefined();
    expect(dayError('amanhã')).toBeDefined();
  });
});

describe('Meu espaço, the owner editing in place', () => {
  it('shows the draft with its state, the profile, the coupons and the showcase', async () => {
    await openGrowbox();

    expect(screen.getByText('Aguardando revisão')).toBeInTheDocument();
    expect(field('Nome')).toHaveValue('Growbox Sul');
    expect(field('Onde (opcional)')).toHaveValue('Porto Alegre, RS');
    expect(field('Etiquetas (opcional)')).toHaveValue('Espaço de cultivo, Iluminação, Ventilação');
    expect(field('Nome do link 1')).toHaveValue('Site');
    const coupons = screen.getByRole('region', { name: 'Cupons' });
    expect(within(coupons).getByText('TENDA15')).toBeInTheDocument();
    expect(within(coupons).getByRole('button', { name: 'Editar cupom OGLAB10' })).toBeInTheDocument();
    const showcase = screen.getByRole('region', { name: 'Vitrine' });
    expect(within(showcase).getAllByRole('img', { name: 'Foto do produto (provisória)' })).toHaveLength(6);
    expect(within(showcase).getByText('6 produtos · sem preço')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver meu espaço publicado' })).toHaveAttribute('href', parceirosPaths.partner(growbox));
  });

  it('saves the draft, which leaves the queue, and sends it for review again', async () => {
    const user = userEvent.setup();
    await openGrowbox();

    await user.clear(field('Chamada'));
    await user.type(field('Chamada'), 'Tendas e kits para indoor.');
    expect(screen.getByText('Alterações não salvas')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText('Rascunho salvo. Ele saiu da fila de revisão: envie de novo quando estiver pronto.')).toBeInTheDocument();
    expect(await screen.findByText('Publicado · rascunho com alterações não enviadas')).toBeInTheDocument();
    expect(field('Chamada')).toHaveValue('Tendas e kits para indoor.');

    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText('Rascunho salvo. Envie para revisão quando estiver pronto.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Enviar para revisão' }));
    expect(await screen.findByText('Enviado para revisão. A versão publicada segue no ar até a moderação aprovar.')).toBeInTheDocument();
    expect(await screen.findByText('Aguardando revisão')).toBeInTheDocument();
  });

  it('saves what changed before sending it', async () => {
    const user = userEvent.setup();
    await openGrowbox();

    await user.type(field('Descrição'), ' Atendemos aos sábados.');
    await user.click(screen.getByRole('button', { name: 'Enviar para revisão' }));
    expect(await screen.findByText('Enviado para revisão. A versão publicada segue no ar até a moderação aprovar.')).toBeInTheDocument();
    expect(field('Descrição')).toHaveValue(
      'Tendas, exaustores e kits completos para indoor. Montamos com você por chat e enviamos em embalagem discreta. Atendemos aos sábados.',
    );
  });

  it('checks every field and sends focus to the first that fails', async () => {
    const user = userEvent.setup();
    await openGrowbox();

    await user.clear(field('Nome'));
    await user.clear(field('Etiquetas (opcional)'));
    await user.type(field('Etiquetas (opcional)'), 'a');
    await user.clear(field('Endereço do link 1'));
    await user.type(field('Endereço do link 1'), 'http://growboxsul.example');
    await user.click(screen.getByRole('button', { name: 'Salvar' }));

    expect(await screen.findByText('Preencha este campo.')).toBeInTheDocument();
    expect(field('Nome')).toHaveFocus();
    expect(field('Nome')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText(tagMessages[1])).toBeInTheDocument();
    expect(screen.getByText('Use um endereço completo que comece com https://.')).toBeInTheDocument();

    await user.type(field('Nome'), 'Growbox Sul');
    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(field('Etiquetas (opcional)')).toHaveFocus();
    // The field that already has focus has its error read by the alert region.
    await user.click(screen.getByRole('button', { name: 'Enviar para revisão' }));
    expect(field('Etiquetas (opcional)')).toHaveFocus();
  });

  it('adds and removes links up to the limit', async () => {
    const user = userEvent.setup();
    await openGrowbox();

    await user.click(screen.getByRole('button', { name: 'Adicionar link' }));
    expect(screen.getByText('Limite de 4 links.')).toBeInTheDocument();
    await user.type(field('Nome do link 4'), 'Loja');
    await user.type(field('Endereço do link 4'), 'https://loja.example');
    await user.click(screen.getByRole('button', { name: 'Remover o link 1' }));
    expect(field('Nome do link 1')).toHaveValue('Instagram');
    expect(field('Nome do link 3')).toHaveValue('Loja');
    expect(screen.getByRole('button', { name: 'Adicionar link' })).toBeInTheDocument();
  });

  it('adds, edits and removes a coupon in the draft', async () => {
    const user = userEvent.setup();
    await openGrowbox();
    const coupons = screen.getByRole('region', { name: 'Cupons' });

    await user.click(within(coupons).getByRole('button', { name: 'Novo cupom' }));
    let dialog = await screen.findByRole('dialog', { name: 'Novo cupom' });
    await user.click(within(dialog).getByRole('button', { name: 'Adicionar' }));
    expect(await within(dialog).findByText('Use um número inteiro de 1 a 100.')).toBeInTheDocument();
    expect(within(dialog).getByRole('textbox', { name: 'Desconto (%)' })).toHaveFocus();

    await user.type(within(dialog).getByRole('textbox', { name: 'Desconto (%)' }), '20');
    await user.type(within(dialog).getByRole('textbox', { name: 'Código' }), 'oglab10');
    await user.click(within(dialog).getByRole('button', { name: 'Adicionar' }));
    expect(await within(dialog).findByText('Este código já está em outro cupom.')).toBeInTheDocument();

    await user.clear(within(dialog).getByRole('textbox', { name: 'Código' }));
    await user.type(within(dialog).getByRole('textbox', { name: 'Código' }), 'VERAO20');
    await user.type(within(dialog).getByRole('textbox', { name: 'Vale para' }), 'Em exaustores');
    await user.type(within(dialog).getByLabelText('Último dia (opcional)'), '2020-01-31');
    await user.click(within(dialog).getByRole('button', { name: 'Adicionar' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(within(coupons).getByText('VERAO20')).toBeInTheDocument();
    expect(within(coupons).getByText('Vencido: não aparece para os membros.')).toBeInTheDocument();

    await user.click(within(coupons).getByRole('button', { name: 'Editar cupom VERAO20' }));
    dialog = await screen.findByRole('dialog', { name: 'Editar cupom VERAO20' });
    await user.clear(within(dialog).getByRole('textbox', { name: 'Desconto (%)' }));
    await user.type(within(dialog).getByRole('textbox', { name: 'Desconto (%)' }), '25');
    await user.click(within(dialog).getByRole('button', { name: 'Aplicar' }));
    expect(await within(coupons).findByText('25%')).toBeInTheDocument();

    await user.click(within(coupons).getByRole('button', { name: 'Editar cupom VERAO20' }));
    dialog = await screen.findByRole('dialog', { name: 'Editar cupom VERAO20' });
    await user.click(within(dialog).getByRole('button', { name: 'Remover este cupom' }));
    await waitFor(() => {
      expect(within(coupons).queryByText('VERAO20')).not.toBeInTheDocument();
    });

    await user.click(within(coupons).getByRole('button', { name: 'Editar cupom TENDA15' }));
    dialog = await screen.findByRole('dialog', { name: 'Editar cupom TENDA15' });
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    expect(within(coupons).getByText('TENDA15')).toBeInTheDocument();
  });

  it('adds, reorders, edits and removes a product of the showcase', async () => {
    const user = userEvent.setup();
    await openGrowbox();
    const showcase = screen.getByRole('region', { name: 'Vitrine' });

    await user.click(within(showcase).getByRole('button', { name: 'Adicionar produto' }));
    let dialog = await screen.findByRole('dialog', { name: 'Adicionar produto' });
    await user.click(within(dialog).getByRole('button', { name: 'Adicionar' }));
    expect(await within(dialog).findByText('Preencha este campo.')).toBeInTheDocument();
    await user.type(within(dialog).getByRole('textbox', { name: 'Nome' }), 'Vaso de feltro');
    await user.type(within(dialog).getByRole('textbox', { name: 'Descrição (opcional)' }), 'Tecido respirável.');
    await user.click(within(dialog).getByRole('button', { name: 'Adicionar' }));
    expect(await within(showcase).findByText('Vaso de feltro')).toBeInTheDocument();
    expect(within(showcase).getByText('7 produtos · sem preço')).toBeInTheDocument();

    const names = () => within(within(showcase).getByRole('list')).getAllByRole('listitem').map((item) => item.querySelector('.font-semibold')?.textContent);
    await user.click(within(showcase).getByRole('button', { name: 'Mover Vaso de feltro para antes' }));
    expect(names().slice(-2)).toEqual(['Vaso de feltro', 'Timer digital']);
    await user.click(within(showcase).getByRole('button', { name: 'Mover Vaso de feltro para depois' }));
    expect(names().at(-1)).toBe('Vaso de feltro');

    await user.click(within(showcase).getByRole('button', { name: 'Editar Vaso de feltro' }));
    dialog = await screen.findByRole('dialog', { name: 'Editar Vaso de feltro' });
    await user.clear(within(dialog).getByRole('textbox', { name: 'Nome' }));
    await user.type(within(dialog).getByRole('textbox', { name: 'Nome' }), 'Vaso de feltro 11 L');
    await user.click(within(dialog).getByRole('button', { name: 'Aplicar' }));
    expect(await within(showcase).findByText('Vaso de feltro 11 L')).toBeInTheDocument();

    await user.click(within(showcase).getByRole('button', { name: 'Editar Vaso de feltro 11 L' }));
    dialog = await screen.findByRole('dialog', { name: 'Editar Vaso de feltro 11 L' });
    await user.click(within(dialog).getByRole('button', { name: 'Remover este produto' }));
    await waitFor(() => {
      expect(within(showcase).queryByText('Vaso de feltro 11 L')).not.toBeInTheDocument();
    });

    await user.click(within(showcase).getByRole('button', { name: 'Adicionar produto' }));
    dialog = await screen.findByRole('dialog', { name: 'Adicionar produto' });
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('reads the space again when it changed elsewhere, and says so', async () => {
    const user = userEvent.setup();
    await openGrowbox();
    server.use(...partnersHandlers({ partners: 'owner', writes: 'stale' }));

    await user.clear(field('Nome'));
    await user.type(field('Nome'), 'Growbox');
    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText('Este espaço mudou em outra aba. Os dados foram atualizados: confira e salve de novo.')).toBeInTheDocument();
  });

  it('says when writes are refused, limited or fail', async () => {
    const user = userEvent.setup();
    await openGrowbox();

    server.use(...partnersHandlers({ partners: 'owner', writes: 'rate-limited' }));
    await user.click(screen.getByRole('button', { name: 'Enviar para revisão' }));
    expect(await screen.findByText('Muitas ações seguidas. Aguarde um minuto e tente de novo.')).toBeInTheDocument();

    server.use(...partnersHandlers({ partners: 'owner', writes: 'forbidden' }));
    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText('Sua conta não pode fazer isso em Parceiros.')).toBeInTheDocument();
  });

  it('discards the draft back to the published version, then has nothing to send', async () => {
    const user = userEvent.setup();
    await openGrowbox();

    await user.click(screen.getByRole('button', { name: 'Descartar' }));
    const dialog = await screen.findByRole('dialog', { name: 'Descartar o rascunho?' });
    await user.click(within(dialog).getByRole('button', { name: 'Descartar' }));
    expect(await screen.findByText('Rascunho descartado. O espaço voltou à versão publicada.')).toBeInTheDocument();
    expect(await screen.findByText('Publicado')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Descartar' })).not.toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Cupons' })).queryByText('TENDA15')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Enviar para revisão' }));
    expect(await screen.findByText('Não há alterações para enviar à moderação.')).toBeInTheDocument();

    // Published and unchanged, «Descartar» only drops what the screen holds.
    await user.type(field('Entrega (opcional)'), ' e exterior');
    await user.click(screen.getByRole('button', { name: 'Descartar' }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Descartar o rascunho?' })).getByRole('button', { name: 'Descartar' }));
    expect(await screen.findByText('Alterações descartadas.')).toBeInTheDocument();
    expect(field('Entrega (opcional)')).toHaveValue('Todo o Brasil');
  });

  it('shows a refusal and a pause with their reasons', async () => {
    const [space] = mineDefault.body.spaces;
    server.use(
      http.get(partnerPaths.mine, () =>
        HttpResponse.json({
          spaces: [{ ...space, reviewState: 'refused', refusalReason: 'O cupom não funciona.', paused: true, pauseReason: 'Links fora do ar.' }],
          canCreateIn: [],
        }),
      ),
    );
    renderRoute(parceirosPaths.mySpace(growbox));

    expect(await screen.findByText('Recusado pela moderação')).toBeInTheDocument();
    expect(screen.getByText(/O cupom não funciona\./)).toBeInTheDocument();
    expect(screen.getByText(/Links fora do ar\./)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Ver meu espaço publicado' })).not.toBeInTheDocument();
  });

  it('answers a space that is not the reader’s as not found', async () => {
    setScenarios('owner');
    renderRoute(parceirosPaths.mySpace('00000000-0000-4000-8000-00000000ffff'));

    expect(await screen.findByText('Este parceiro não existe mais ou você não tem acesso a ele.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver meus espaços' })).toHaveAttribute('href', parceirosPaths.newSpace);
  });

  it('offers to try again when the space cannot be read', async () => {
    setScenarios('error');
    const user = userEvent.setup();
    renderRoute(parceirosPaths.mySpace(growbox));

    expect(await screen.findByText('Não foi possível carregar seu espaço.')).toBeInTheDocument();
    setScenarios('owner');
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Editando meu espaço' })).toBeInTheDocument();
  });
});

describe('Criar meu espaço', () => {
  it('tells a member without a partner function that they cannot create one', async () => {
    renderRoute(parceirosPaths.newSpace);

    expect(await screen.findByText('Sua conta ainda não pode criar um espaço em Parceiros.')).toBeInTheDocument();
    expect(screen.getByText('Você ainda não tem um espaço.')).toBeInTheDocument();
  });

  it('lists the owner’s spaces when every section is taken', async () => {
    setScenarios('owner');
    renderRoute(parceirosPaths.newSpace);

    expect(await screen.findByText('Você já tem um espaço em cada seção em que pode criar.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Growbox Sul/ })).toHaveAttribute('href', parceirosPaths.mySpace(growbox));
  });

  it('creates a space as a draft, opens the editor and deletes it when discarded', async () => {
    setScenarios('owner');
    letAnaCreate();
    const user = userEvent.setup();
    const { router } = renderRoute(parceirosPaths.newSpace);

    const form = await screen.findByRole('region', { name: 'Criar meu espaço' });
    expect(within(form).getByRole('radio', { name: /Criadores de conteúdo/ })).toBeChecked();
    await user.click(within(form).getByRole('button', { name: 'Criar espaço' }));
    expect(await within(form).findAllByText('Preencha este campo.')).toHaveLength(3);
    expect(within(form).getByRole('textbox', { name: 'Nome' })).toHaveFocus();

    await user.type(within(form).getByRole('textbox', { name: 'Nome' }), 'Canal da Ana');
    await user.type(within(form).getByRole('textbox', { name: 'Chamada' }), 'Vídeos de cultivo orgânico.');
    await user.type(within(form).getByRole('textbox', { name: 'Descrição' }), 'Um vídeo novo toda semana.');
    await user.click(within(form).getByRole('button', { name: 'Criar espaço' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Editando meu espaço' })).toBeInTheDocument();
    expect(await screen.findByText('Espaço criado. Complete o que quiser e envie para revisão.')).toBeInTheDocument();
    expect(screen.getByText('Rascunho, ainda não publicado')).toBeInTheDocument();
    expect(router.state.location.pathname).toMatch(/^\/parceiros\/meu-espaco\//);

    await user.click(screen.getByRole('button', { name: 'Descartar' }));
    const dialog = await screen.findByRole('dialog', { name: 'Apagar este espaço?' });
    await user.click(within(dialog).getByRole('button', { name: 'Apagar espaço' }));
    expect(await screen.findByText('Espaço apagado.')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(parceirosPaths.newSpace);
    expect(await screen.findByRole('region', { name: 'Criar meu espaço' })).toBeInTheDocument();
  });

  it('sends a new space for review with the text for a first publication', async () => {
    setScenarios('owner');
    letAnaCreate();
    const user = userEvent.setup();
    renderRoute(parceirosPaths.newSpace);

    const form = await screen.findByRole('region', { name: 'Criar meu espaço' });
    await user.type(within(form).getByRole('textbox', { name: 'Nome' }), 'Canal da Ana');
    await user.type(within(form).getByRole('textbox', { name: 'Chamada' }), 'Vídeos de cultivo.');
    await user.type(within(form).getByRole('textbox', { name: 'Descrição' }), 'Toda semana.');
    await user.click(within(form).getByRole('button', { name: 'Criar espaço' }));
    await screen.findByRole('heading', { level: 1, name: 'Editando meu espaço' });

    await user.click(screen.getByRole('button', { name: 'Enviar para revisão' }));
    expect(await screen.findByText('Enviado para revisão. O espaço aparece para os membros quando a moderação aprovar.')).toBeInTheDocument();
  });

  it('says so when the section already has the reader’s space', async () => {
    setScenarios('owner');
    letAnaCreate();
    server.use(http.post(partnerPaths.mine, () => HttpResponse.json(spaceExists.body, { status: 409 })));
    const user = userEvent.setup();
    renderRoute(parceirosPaths.newSpace);

    const form = await screen.findByRole('region', { name: 'Criar meu espaço' });
    await user.type(within(form).getByRole('textbox', { name: 'Nome' }), 'Canal da Ana');
    await user.type(within(form).getByRole('textbox', { name: 'Chamada' }), 'Vídeos.');
    await user.type(within(form).getByRole('textbox', { name: 'Descrição' }), 'Toda semana.');
    await user.click(within(form).getByRole('button', { name: 'Criar espaço' }));
    expect(await screen.findByText('Você já tem um espaço nesta seção.')).toBeInTheDocument();
  });

  it('asks for the nickname first when the account has none', async () => {
    setScenarios('owner');
    letAnaCreate();
    server.use(http.post(partnerPaths.mine, () => HttpResponse.json(nicknameRequired.body, { status: 409 })));
    const user = userEvent.setup();
    renderRoute(parceirosPaths.newSpace);

    const form = await screen.findByRole('region', { name: 'Criar meu espaço' });
    await user.type(within(form).getByRole('textbox', { name: 'Nome' }), 'Canal da Ana');
    await user.type(within(form).getByRole('textbox', { name: 'Chamada' }), 'Vídeos.');
    await user.type(within(form).getByRole('textbox', { name: 'Descrição' }), 'Toda semana.');
    await user.click(within(form).getByRole('button', { name: 'Criar espaço' }));
    expect(await screen.findByText('Escolha seu @apelido no Início antes de criar um espaço.')).toBeInTheDocument();
  });

  it('offers to try again when the spaces cannot be read', async () => {
    setScenarios('error');
    const user = userEvent.setup();
    renderRoute(parceirosPaths.newSpace);

    expect(await screen.findByText('Não foi possível carregar seus espaços.')).toBeInTheDocument();
    setScenarios('default');
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByText('Sua conta ainda não pode criar um espaço em Parceiros.')).toBeInTheDocument();
  });
});

describe('the way into «Meu espaço»', () => {
  function renderLinks() {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    connectSession(createFakeAuthClient('student'));
    return render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <MySpaceLinks />
        </MemoryRouter>
      </QueryClientProvider>,
    );
  }

  it('links the owner’s space and «Criar meu espaço»', async () => {
    resetMockPartners('owner');
    server.use(
      http.get(partnerPaths.mine, () =>
        HttpResponse.json({ spaces: mineDefault.body.spaces, canCreateIn: [{ id: 'criadores', name: 'Criadores de conteúdo' }] }),
      ),
    );
    renderLinks();

    expect(await screen.findByRole('link', { name: 'Meu espaço: Growbox Sul' })).toHaveAttribute('href', parceirosPaths.mySpace(growbox));
    expect(screen.getByRole('link', { name: 'Criar meu espaço' })).toHaveAttribute('href', parceirosPaths.newSpace);
  });

  it('shows nothing to a member without a space or a function', async () => {
    let read = false;
    server.use(
      http.get(partnerPaths.mine, () => {
        read = true;
        return HttpResponse.json({ spaces: [], canCreateIn: [] });
      }),
    );
    const { container } = renderLinks();

    await waitFor(() => {
      expect(read).toBe(true);
    });
    expect(container).toBeEmptyDOMElement();
  });
});
