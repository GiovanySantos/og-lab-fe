import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { describe, expect, it } from 'vitest';

import { errorToastText } from '../../test/errorToast';
import mineDefault from '../../../contracts/partners/v1/mine.default.json';
import nicknameRequired from '../../../contracts/partners/v1/nickname-required.json';
import spaceExists from '../../../contracts/partners/v1/space-exists.json';
import { addOverride } from '../../mocks/accessStore';
import { anaId, brunoId } from '../../mocks/mockDirectory';
import { type PartnerWriteScenario, type PartnersScenario, partnersHandlers, resetMockPartners } from '../../mocks/partnersHandlers';
import { renderRoute } from '../../test/renderRoute';
import { server } from '../../test/server';
import { partnerPaths } from './api/partnerPaths';
import { type PartnerContentInput, type PartnerSectionId, partnerSectionIds } from './api/partnersContract';
import { parceirosPaths } from './parceirosPaths';
import { missingNeedsToast, sectionProfiles, sendingNeeds } from './sectionProfiles';
import { needsMessage } from './SpaceEditor';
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
  expect(await screen.findByRole('heading', { level: 1, name: 'Editando: espaço de Parceiro OG Lab' })).toBeInTheDocument();
  return view;
}

const field = (name: string) => screen.getByRole('textbox', { name });

describe('the partners paths and texts', () => {
  it('encode each id', () => {
    expect(parceirosPaths.home).toBe('/parceiros');
    expect(parceirosPaths.partner('a b')).toBe('/parceiros/a%20b');
    expect(parceirosPaths.mySpace('a/b')).toBe('/parceiros/meu-espaco/a%2Fb');
    expect(parceirosPaths.newSpace('criadores')).toBe('/parceiros/novo-espaco/criadores');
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
    expect(field('Nome da marca')).toHaveValue('Growbox Sul');
    expect(field('Cidade (opcional)')).toHaveValue('Porto Alegre, RS');
    expect(field('Etiquetas (opcional)')).toHaveValue('Espaço de cultivo, Iluminação, Ventilação');
    expect(field('Nome do link 1')).toHaveValue('Site');
    const coupons = screen.getByRole('region', { name: 'Cupom da comunidade' });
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

    await user.clear(field('O que a marca oferece'));
    await user.type(field('O que a marca oferece'), 'Tendas e kits para indoor.');
    expect(screen.getByText('Alterações não salvas')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText('Rascunho salvo. Ele saiu da fila de revisão: envie de novo quando estiver pronto.')).toBeInTheDocument();
    expect(await screen.findByText('Publicado · rascunho com alterações não enviadas')).toBeInTheDocument();
    expect(field('O que a marca oferece')).toHaveValue('Tendas e kits para indoor.');

    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText('Rascunho salvo. Envie para revisão quando estiver pronto.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Enviar para revisão' }));
    expect(await screen.findByText('Enviado para revisão. A versão publicada segue no ar até a moderação aprovar.')).toBeInTheDocument();
    expect(await screen.findByText('Aguardando revisão')).toBeInTheDocument();
  });

  it('saves what changed before sending it', async () => {
    const user = userEvent.setup();
    await openGrowbox();

    await user.type(field('Conte mais sobre a marca'), ' Atendemos aos sábados.');
    await user.click(screen.getByRole('button', { name: 'Enviar para revisão' }));
    expect(await screen.findByText('Enviado para revisão. A versão publicada segue no ar até a moderação aprovar.')).toBeInTheDocument();
    expect(field('Conte mais sobre a marca')).toHaveValue(
      'Tendas, exaustores e kits completos para indoor. Montamos com você por chat e enviamos em embalagem discreta. Atendemos aos sábados.',
    );
  });

  it('checks every field and sends focus to the first that fails', async () => {
    const user = userEvent.setup();
    await openGrowbox();

    await user.clear(field('Nome da marca'));
    await user.clear(field('Etiquetas (opcional)'));
    await user.type(field('Etiquetas (opcional)'), 'a');
    await user.clear(field('Endereço do link 1'));
    await user.type(field('Endereço do link 1'), 'http://growboxsul.example');
    await user.click(screen.getByRole('button', { name: 'Salvar' }));

    expect(await screen.findByText('Preencha este campo.')).toBeInTheDocument();
    expect(field('Nome da marca')).toHaveFocus();
    expect(field('Nome da marca')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText(tagMessages[1])).toBeInTheDocument();
    expect(screen.getByText('Use um endereço completo que comece com https://.')).toBeInTheDocument();

    await user.type(field('Nome da marca'), 'Growbox Sul');
    await user.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(field('Etiquetas (opcional)')).toHaveFocus();
    // The field that already has focus has its error read by the alert region.
    await user.click(screen.getByRole('button', { name: 'Enviar para revisão' }));
    expect(field('Etiquetas (opcional)')).toHaveFocus();
  });

  it('adds links by their usual names or by another, up to the limit, and removes them', async () => {
    const user = userEvent.setup();
    await openGrowbox();
    const adding = () => screen.getByRole('group', { name: 'Adicionar link' });

    // «Site», «Instagram» and «WhatsApp» are taken: only «Outro link» is offered.
    expect(within(adding()).getAllByRole('button').map((button) => button.textContent)).toEqual(['Outro link']);
    await user.click(within(adding()).getByRole('button', { name: 'Outro link' }));
    expect(field('Nome do link 4')).toHaveFocus();
    await user.type(field('Nome do link 4'), 'Loja');
    await user.type(field('Endereço do link 4'), 'https://loja.example');
    await user.click(within(adding()).getByRole('button', { name: 'Outro link' }));
    await user.click(within(adding()).getByRole('button', { name: 'Outro link' }));
    expect(screen.getByText('Limite de 6 links.')).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Adicionar link' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Remover o link 6' }));
    await user.click(screen.getByRole('button', { name: 'Remover o link 5' }));
    await user.click(screen.getByRole('button', { name: 'Remover o link 1' }));
    expect(field('Nome do link 1')).toHaveValue('Instagram');
    expect(field('Nome do link 3')).toHaveValue('Loja');
    await user.click(within(adding()).getByRole('button', { name: 'Site' }));
    expect(field('Nome do link 4')).toHaveValue('Site');
    expect(field('Endereço do link 4')).toHaveFocus();
  });

  it('adds, edits and removes a coupon in the draft', async () => {
    const user = userEvent.setup();
    await openGrowbox();
    const coupons = screen.getByRole('region', { name: 'Cupom da comunidade' });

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
    // The fixture's own coupons expire on 2026-12-31, so count the expired ones rather than
    // assume the new coupon is the only one.
    const expiredBefore = within(coupons).queryAllByText('Vencido: não aparece para os membros.').length;
    await user.click(within(dialog).getByRole('button', { name: 'Adicionar' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(within(coupons).getByText('VERAO20')).toBeInTheDocument();
    expect(within(coupons).getAllByText('Vencido: não aparece para os membros.')).toHaveLength(expiredBefore + 1);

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

  it('adds a product with its link', async () => {
    const user = userEvent.setup();
    await openGrowbox();
    const showcase = screen.getByRole('region', { name: 'Vitrine' });

    await user.click(within(showcase).getByRole('button', { name: 'Adicionar produto' }));
    const dialog = await screen.findByRole('dialog', { name: 'Adicionar produto' });
    await user.type(within(dialog).getByRole('textbox', { name: 'Nome' }), 'Tenda 80');
    await user.type(within(dialog).getByRole('textbox', { name: 'Link (opcional)' }), 'http://growbox.example/tenda');
    await user.click(within(dialog).getByRole('button', { name: 'Adicionar' }));
    expect(await within(dialog).findByText('Use um endereço completo que comece com https://.')).toBeInTheDocument();
    await user.clear(within(dialog).getByRole('textbox', { name: 'Link (opcional)' }));
    await user.type(within(dialog).getByRole('textbox', { name: 'Link (opcional)' }), 'https://growbox.example/tenda');
    await user.click(within(dialog).getByRole('button', { name: 'Adicionar' }));
    expect(await within(showcase).findByText('Tenda 80')).toBeInTheDocument();
    expect(within(showcase).getByText('https://growbox.example/tenda')).toBeInTheDocument();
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

    await user.clear(field('Nome da marca'));
    await user.type(field('Nome da marca'), 'Growbox');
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
    expect(within(screen.getByRole('region', { name: 'Cupom da comunidade' })).queryByText('TENDA15')).not.toBeInTheDocument();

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
    expect(screen.getByRole('link', { name: 'Voltar para Parceiros' })).toHaveAttribute('href', parceirosPaths.home);
  });

  it('offers to try again when the space cannot be read', async () => {
    setScenarios('error');
    const user = userEvent.setup();
    renderRoute(parceirosPaths.mySpace(growbox));

    expect(await screen.findByText('Não foi possível carregar seu espaço.')).toBeInTheDocument();
    setScenarios('owner');
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Editando: espaço de Parceiro OG Lab' })).toBeInTheDocument();
  });
});

describe('Criar meu espaço', () => {
  const newCreator = async () => {
    setScenarios('owner');
    letAnaCreate();
    const view = renderRoute(parceirosPaths.newSpace('criadores'));
    expect(await screen.findByText('Novo espaço, ainda não salvo')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Seu espaço de Criador de conteúdo' })).toBeInTheDocument();
    return view;
  };

  const fillCreator = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.type(field('Nome no Parceiros'), 'Canal da Ana');
    await user.type(field('Sobre o que você fala'), 'Vídeos de cultivo orgânico.');
    await user.type(field('Conte mais sobre o seu conteúdo'), 'Um vídeo novo toda semana.');
  };

  it('tells a member without the section’s function that they cannot create one there', async () => {
    renderRoute(parceirosPaths.newSpace('criadores'));

    expect(await screen.findByText('Sua conta ainda não pode criar um espaço de criador.')).toBeInTheDocument();
    expect(screen.getByText('Este espaço é de quem tem a função «Criador de conteúdo», dada por um admin.')).toBeInTheDocument();
  });

  it('goes back to the entrance from a path without a section, or with one that is not', async () => {
    const { router } = renderRoute('/parceiros/novo-espaco');
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(parceirosPaths.home);
    });
    await router.navigate('/parceiros/novo-espaco/lojas');
    await waitFor(() => {
      expect(router.state.location.pathname).toBe(parceirosPaths.home);
    });
  });

  it('opens the space the reader already keeps in the section', async () => {
    setScenarios('owner');
    const { router } = renderRoute(parceirosPaths.newSpace('oficiais'));

    expect(await screen.findByRole('heading', { level: 1, name: 'Editando: espaço de Parceiro OG Lab' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(parceirosPaths.mySpace(growbox));
  });

  it('shows the creators’ own form, its preview and what a sending needs', async () => {
    const user = userEvent.setup();
    await newCreator();

    expect(screen.queryByRole('textbox', { name: 'Cidade (opcional)' })).not.toBeInTheDocument();
    // A creator's space is a room: no coupons and no showcase (docs/decisions.md, 2026-12-20).
    expect(screen.queryByRole('region', { name: 'Cupons' })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Em destaque' })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Vitrine' })).not.toBeInTheDocument();
    expect(screen.getByText('Sua sala na comunidade: converse com os membros e mostre onde você publica.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Apagar espaço' })).not.toBeInTheDocument();
    const needs = screen.getByRole('list', { name: 'O que um envio precisa' });
    expect(within(needs).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Nome: falta',
      'Sobre o que você fala: falta',
      'Descrição: falta',
      'Um canal: falta',
    ]);
    const preview = screen.getByRole('region', { name: 'Como os membros vão ver' });
    expect(within(preview).getByText('Seu nome aqui')).toBeInTheDocument();

    await fillCreator(user);
    expect(within(preview).getByText('Canal da Ana')).toBeInTheDocument();
    expect(within(preview).getByText('Vídeos de cultivo orgânico.')).toBeInTheDocument();
    expect(within(needs).getByText('Nome')).toHaveTextContent('Nome: pronto');

    const suggestion = within(screen.getByRole('group', { name: 'Sugestões' })).getByRole('button', { name: 'Orgânico' });
    await user.click(suggestion);
    expect(suggestion).toHaveAttribute('aria-pressed', 'true');
    expect(field('Temas (opcional)')).toHaveValue('Orgânico');
    expect(within(within(preview).getByRole('list', { name: 'Etiquetas e links' })).getByText('Orgânico')).toBeInTheDocument();
    await user.click(suggestion);
    expect(suggestion).toHaveAttribute('aria-pressed', 'false');
    expect(field('Temas (opcional)')).toHaveValue('');
  });

  it('goes one part at a time on a phone', async () => {
    const user = userEvent.setup();
    await newCreator();
    const parts = screen.getByRole('navigation', { name: 'Partes do formulário' });

    expect(within(parts).getByText('Parte 1 de 2: Sobre')).toBeInTheDocument();
    expect(within(parts).queryByRole('button', { name: 'Voltar' })).not.toBeInTheDocument();
    await user.click(within(parts).getByRole('button', { name: 'Continuar' }));
    expect(within(parts).getByText('Parte 2 de 2: Onde você publica')).toBeInTheDocument();
    expect(within(parts).queryByRole('button', { name: 'Continuar' })).not.toBeInTheDocument();
    await user.click(within(parts).getByRole('button', { name: 'Voltar' }));
    expect(within(parts).getByText('Parte 1 de 2: Sobre')).toBeInTheDocument();
  });

  it('saves a draft, which creates the space, and deletes it back to the entrance', async () => {
    const user = userEvent.setup();
    const { router } = await newCreator();

    await user.click(screen.getByRole('button', { name: 'Salvar rascunho' }));
    expect(await screen.findAllByText('Preencha este campo.')).toHaveLength(3);
    expect(field('Nome no Parceiros')).toHaveFocus();

    await fillCreator(user);
    await user.click(screen.getByRole('button', { name: 'Salvar rascunho' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Editando: espaço de Criador de conteúdo' })).toBeInTheDocument();
    expect(await screen.findByText('Rascunho salvo. Envie para revisão quando estiver pronto.')).toBeInTheDocument();
    expect(screen.getByText('Rascunho, ainda não publicado')).toBeInTheDocument();
    expect(router.state.location.pathname).toMatch(/^\/parceiros\/meu-espaco\//);

    await user.click(screen.getByRole('button', { name: 'Apagar espaço' }));
    const dialog = await screen.findByRole('dialog', { name: 'Apagar este espaço?' });
    await user.click(within(dialog).getByRole('button', { name: 'Apagar espaço' }));
    expect(await screen.findByText('Espaço apagado.')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(parceirosPaths.home);
  });

  it('asks for what a sending needs, then creates and sends the space at once', async () => {
    const user = userEvent.setup();
    const { router } = await newCreator();

    await fillCreator(user);
    await user.click(screen.getByRole('button', { name: 'Enviar para revisão' }));
    expect(await screen.findByText(needsMessage)).toBeInTheDocument();
    expect(errorToastText()).toBe('Falta para enviar: Um canal. Adicione pelo menos um canal em «Onde você publica».');
    expect(screen.getByRole('list', { name: 'O que um envio precisa' }).parentElement).toHaveFocus();

    await user.click(within(screen.getByRole('group', { name: 'Adicionar link' })).getByRole('button', { name: 'YouTube' }));
    expect(field('Endereço do link 1')).toHaveFocus();
    await user.type(field('Endereço do link 1'), 'https://youtube.example/canaldaana');
    await user.click(screen.getByRole('button', { name: 'Enviar para revisão' }));
    expect(await screen.findByText('Enviado para revisão. O espaço aparece para os membros quando a moderação aprovar.')).toBeInTheDocument();
    expect(router.state.location.pathname).toMatch(/^\/parceiros\/meu-espaco\//);
    expect(await screen.findByText('Aguardando revisão')).toBeInTheDocument();
  });

  it('says so when the section already has the reader’s space', async () => {
    const user = userEvent.setup();
    await newCreator();
    server.use(http.post(partnerPaths.mine, () => HttpResponse.json(spaceExists.body, { status: 409 })));

    await fillCreator(user);
    await user.click(screen.getByRole('button', { name: 'Salvar rascunho' }));
    expect(await screen.findByText('Você já tem um espaço nesta seção.')).toBeInTheDocument();
  });

  it('asks for the nickname first when the account has none', async () => {
    const user = userEvent.setup();
    await newCreator();
    server.use(http.post(partnerPaths.mine, () => HttpResponse.json(nicknameRequired.body, { status: 409 })));

    await fillCreator(user);
    await user.click(screen.getByRole('button', { name: 'Salvar rascunho' }));
    expect(await screen.findByText('Escolha seu @apelido no Início antes de criar um espaço.')).toBeInTheDocument();
  });

  it('offers to try again when the spaces cannot be read', async () => {
    setScenarios('error');
    const user = userEvent.setup();
    renderRoute(parceirosPaths.newSpace('empreendedores'));

    expect(await screen.findByText('Não foi possível carregar seus espaços.')).toBeInTheDocument();
    setScenarios('default');
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByText('Sua conta ainda não pode criar um espaço de empreendedor.')).toBeInTheDocument();
  });
});

describe('the sections’ own forms', () => {
  const input: PartnerContentInput = {
    name: 'Vidro',
    headline: 'Peças de vidro.',
    description: 'Feitas à mão.',
    location: '',
    delivery: '',
    tags: [],
    links: [],
    coupons: [],
    products: [],
  };

  it('ask each section for its own last need', () => {
    const last = (section: PartnerSectionId, value = input) => sendingNeeds(section, value).at(-1);

    // The community coupon is optional: an official partner's last need is its description.
    expect(last('oficiais')).toEqual({ label: 'Descrição', done: true, hint: 'Preencha «Conte mais sobre a marca».' });
    expect(sendingNeeds('oficiais', input).every((need) => need.done)).toBe(true);
    expect(last('empreendedores')).toEqual({
      label: 'Um jeito de te encontrar',
      done: false,
      hint: 'Adicione pelo menos um link em «Onde encontrar».',
    });
    expect(last('criadores')).toEqual({
      label: 'Um canal',
      done: false,
      hint: 'Adicione pelo menos um canal em «Onde você publica».',
    });
    expect(last('empreendedores', { ...input, links: [{ label: 'Site', url: 'https://vidro.example' }] })?.done).toBe(true);
    expect(sendingNeeds('empreendedores', input)[0]).toEqual({
      label: 'Nome da marca',
      done: true,
      hint: 'Preencha «Nome da marca», com pelo menos 2 caracteres.',
    });
  });

  it('name every missing item and what to do in the error toast', () => {
    const missing = (value: PartnerContentInput) => sendingNeeds('criadores', value).filter((need) => !need.done);

    expect(missingNeedsToast(missing(input))).toEqual({
      title: 'Falta para enviar: Um canal.',
      detail: 'Adicione pelo menos um canal em «Onde você publica».',
    });
    expect(missingNeedsToast(missing({ ...input, name: '' }))).toEqual({
      title: 'Faltam para enviar: Nome, Um canal.',
      detail: 'Preencha «Nome no Parceiros», com pelo menos 2 caracteres. Adicione pelo menos um canal em «Onde você publica».',
    });
  });

  it('name each section’s owner on the entrance', () => {
    expect(partnerSectionIds.map((id) => sectionProfiles[id].noun)).toEqual(['parceiro', 'empreendedor', 'criador']);
  });
});
