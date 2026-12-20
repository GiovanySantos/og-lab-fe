import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import partnerDefault from '../../../contracts/partners/v1/partner.default.json';
import { anaId } from '../../mocks/mockDirectory';
import {
  type PartnerWriteScenario,
  type PartnersScenario,
  mockPartnerReport,
  partnersHandlers,
  resetMockPartners,
} from '../../mocks/partnersHandlers';
import { renderRoute } from '../../test/renderRoute';
import { server } from '../../test/server';
import { partnerFailureTexts, partnerTextMessages } from './api/partnersContract';
import { searchWords } from './api/partnersApi';
import { PartnerImage, ProductPhoto } from './partnerParts';
import { carouselEdges, couponCount, couponValidity, partnerInitials, reportText, sectionCount } from './partnerText';
import { parceirosPaths } from './parceirosPaths';

const growbox = partnerDefault.body.partner;
const unknownPartner = '7a1c0e2f-3b4d-4e5f-8a6b-0c1d2e3f4aff';

function useScenarios(partners: PartnersScenario, writes: PartnerWriteScenario = 'default') {
  resetMockPartners(partners);
  server.use(...partnersHandlers({ partners, writes }));
}

/** Records the observers, so a test can bring their targets into view. */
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

/** Gives the showcase's region the sizes a browser would, and a `scrollBy` to watch. */
function sizeRegion(region: HTMLElement, sizes: { readonly clientWidth: number; readonly scrollWidth: number; readonly scrollLeft: number }) {
  for (const [key, value] of Object.entries(sizes)) {
    Object.defineProperty(region, key, { configurable: true, value });
  }
  const scrollBy = vi.fn();
  Object.defineProperty(region, 'scrollBy', { configurable: true, value: scrollBy });
  return scrollBy;
}

afterEach(() => {
  vi.unstubAllGlobals();
  FakeIntersectionObserver.instances = [];
});

describe('the Parceiros paths and texts', () => {
  it('encode each part', () => {
    expect(parceirosPaths.partner('a b')).toBe('/parceiros/a%20b');
    expect(parceirosPaths.mySpace('x')).toBe('/parceiros/meu-espaco/x');
    expect(parceirosPaths.review('x')).toBe('/parceiros/moderacao/x');
    expect(parceirosPaths.section('criadores')).toBe('/parceiros/secao/criadores');
    expect(parceirosPaths.search('')).toBe('/parceiros/busca');
    expect(parceirosPaths.search('luz forte')).toBe('/parceiros/busca?q=luz%20forte');
  });

  it('writes initials, validity, counts and a report as the screens show them', () => {
    expect(partnerInitials('Growbox Sul')).toBe('GS');
    expect(partnerInitials('@canal.do.cultivo')).toBe('CC');
    expect(partnerInitials('Lâmpada')).toBe('LÂ');
    expect(partnerInitials('@')).toBe('');
    expect(couponValidity(null)).toBe('Sem prazo');
    expect(couponValidity('2026-12-31')).toBe('Válido até 31/12/2026');
    expect(sectionCount('empreendedores', 14)).toBe('14 lojas');
    expect(sectionCount('oficiais', 1)).toBe('1 parceiro');
    expect(sectionCount('criadores', 8)).toBe('8 criadores');
    expect(couponCount(1)).toBe('1 cupom');
    expect(couponCount(11)).toBe('11 cupons');
    expect(reportText('  Cupom\r\n  vencido \n')).toBe('Cupom vencido');
    expect(searchWords(`  ${'a'.repeat(90)} `)).toHaveLength(80);
    expect(carouselEdges({ clientWidth: 300, scrollWidth: 900, scrollLeft: 0 })).toEqual({ atStart: true, atEnd: false });
    expect(carouselEdges({ clientWidth: 300, scrollWidth: 900, scrollLeft: 600 })).toEqual({ atStart: false, atEnd: true });
  });

  it('draws an image or a photo once the contract sends its address', () => {
    render(
      <>
        <PartnerImage name="Growbox Sul" imageUrl="https://example.com/a.webp" />
        <ProductPhoto name="Tenda" photoUrl="https://example.com/b.webp" />
      </>,
    );

    expect(screen.getByRole('img', { name: 'Tenda' })).toHaveAttribute('src', 'https://example.com/b.webp');
    expect(document.querySelector('img[alt=""]')).toHaveAttribute('src', 'https://example.com/a.webp');
  });
});

describe('Parceiros, the entrance', () => {
  it('shows the three sections and the coupons, each leading on', async () => {
    renderRoute(parceirosPaths.home);

    await screen.findByRole('link', { name: 'Ver todas ›' });
    const official = screen.getByRole('region', { name: 'Parceiros OG Lab' });
    expect(within(official).getByRole('link', { name: /Growbox Sul/ })).toHaveAttribute('href', parceirosPaths.partner(growbox.id));
    expect(within(official).getByRole('link', { name: /Ver todos · 6 parceiros/ })).toHaveAttribute('href', '/parceiros/secao/oficiais');

    const shops = screen.getByRole('region', { name: 'Empreendedores' });
    // Vidro Fino is paused, so members see 13 of the 14.
    expect(within(shops).getByText('13 lojas')).toBeInTheDocument();
    expect(within(shops).getByRole('link', { name: /Lâmpada Certa/ })).toHaveTextContent('8% · LUZOG8');
    expect(within(shops).getByRole('link', { name: 'Ver todas ›' })).toHaveAttribute('href', '/parceiros/secao/empreendedores');

    const creators = screen.getByRole('region', { name: 'Criadores de conteúdo' });
    expect(within(creators).getAllByRole('listitem')).toHaveLength(4);
    // A creator's room shows its newest message and when it came, in place of the headline.
    expect(within(creators).getByRole('link', { name: /^@canal\.do\.cultivo/ })).toHaveTextContent(
      '@canal.do.cultivoUso um punhado para 5 litros, 24 horas com bomba de ar. Mostro no minuto 6 do episódio.Última mensagem em 15/12/2026 16:55',
    );
    expect(within(creators).getByRole('link', { name: /^@flor\.de\.resina/ })).not.toHaveTextContent('Última mensagem');

    const coupons = screen.getByRole('region', { name: 'Cupons' });
    expect(within(coupons).getAllByRole('button', { name: /^Copiar cupom / })).toHaveLength(4);
    expect(within(coupons).getByRole('link', { name: /^Ver \d+ cupons ›$/ })).toHaveAttribute('href', parceirosPaths.coupons);
  });

  it('copies a coupon and says so, or says to copy it by hand', async () => {
    const user = userEvent.setup();
    renderRoute(parceirosPaths.home);

    await screen.findByRole('link', { name: 'Ver todas ›' });
    const coupons = screen.getByRole('region', { name: 'Cupons' });
    const first = within(coupons).getAllByRole('button', { name: /^Copiar cupom / })[0];
    const code = first?.getAttribute('aria-label')?.replace('Copiar cupom ', '') ?? '';
    const writeText = vi.spyOn(navigator.clipboard, 'writeText');
    await user.click(first ?? coupons);
    expect(writeText).toHaveBeenCalledWith(code);
    expect(await screen.findByText(`Cupom ${code} copiado.`)).toBeInTheDocument();

    writeText.mockRejectedValueOnce(new Error('denied'));
    await user.click(first ?? coupons);
    expect(await screen.findByText('Não foi possível copiar. Selecione o código e copie.')).toBeInTheDocument();
  });

  it('searches every section from the gold tile', async () => {
    const user = userEvent.setup();
    renderRoute(parceirosPaths.home);

    const search = await screen.findByRole('searchbox', { name: 'Buscar parceiros' });
    await user.type(search, '   {Enter}');
    expect(screen.getByRole('heading', { level: 1, name: 'Parceiros' })).toBeInTheDocument();
    await user.type(search, 'lampada{Enter}');

    expect(await screen.findByRole('heading', { level: 1, name: 'Buscar parceiros' })).toBeInTheDocument();
    expect(screen.getByRole('searchbox', { name: 'Buscar parceiros' })).toHaveValue('lampada');
    const results = await screen.findByRole('list', { name: 'Resultados da busca' });
    expect(within(results).getByRole('link', { name: /Lâmpada Certa/ })).toBeInTheDocument();
  });

  it('says so when no partner and no coupon is published', async () => {
    useScenarios('empty');
    renderRoute(parceirosPaths.home);

    expect(await screen.findAllByText('Nenhum parceiro nesta seção ainda.')).toHaveLength(3);
    expect(screen.getByText('Nenhum cupom ativo agora.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /cupons ›/ })).not.toBeInTheDocument();
  });

  it('shows a member with no space and no moderation only the mosaic', async () => {
    renderRoute(parceirosPaths.home);

    await screen.findByRole('link', { name: 'Ver todas ›' });
    expect(screen.queryByRole('link', { name: /^Criar meu espaço/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /^Meu espaço: / })).not.toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Moderação' })).not.toBeInTheDocument();
  });

  it('leads an owner to «Meu espaço» from the tile of its section only', async () => {
    useScenarios('owner');
    renderRoute(parceirosPaths.home);

    await screen.findByRole('link', { name: 'Ver todas ›' });
    const official = screen.getByRole('region', { name: 'Parceiros OG Lab' });
    expect(within(official).getByRole('link', { name: 'Meu espaço: Growbox Sul' })).toHaveAttribute('href', parceirosPaths.mySpace(growbox.id));
    expect(within(screen.getByRole('region', { name: 'Empreendedores' })).queryByRole('link', { name: /espaço/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /^Criar meu espaço/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Moderação' })).not.toBeInTheDocument();
  });

  it('offers «Criar meu espaço» on each tile whose function the reader holds, and «Moderação» to a moderator', async () => {
    const user = userEvent.setup();
    renderRoute(parceirosPaths.home, { session: 'admin' });

    await screen.findByRole('link', { name: 'Ver todas ›' });
    const offers = [
      ['Parceiros OG Lab', 'Criar meu espaço de parceiro', 'oficiais'],
      ['Empreendedores', 'Criar meu espaço de empreendedor', 'empreendedores'],
      ['Criadores de conteúdo', 'Criar meu espaço de criador', 'criadores'],
    ] as const;
    for (const [tile, name, section] of offers) {
      expect(within(screen.getByRole('region', { name: tile })).getByRole('link', { name })).toHaveAttribute('href', parceirosPaths.newSpace(section));
    }
    const moderation = within(screen.getByRole('navigation', { name: 'Moderação' })).getByRole('link', { name: 'Moderação' });
    expect(moderation).toHaveAttribute('href', parceirosPaths.moderation);

    await user.click(moderation);
    expect(await screen.findByRole('heading', { level: 1, name: 'Moderação de parceiros' })).toBeInTheDocument();
  });

  it('offers to try again when the overview fails', async () => {
    useScenarios('error');
    const user = userEvent.setup();
    renderRoute(parceirosPaths.home);

    expect(await screen.findByText('Não foi possível carregar os parceiros.')).toBeInTheDocument();
    useScenarios('default');
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByRole('region', { name: 'Empreendedores' })).toBeInTheDocument();
  });
});

describe('Parceiros, a section, the search and the coupons', () => {
  it('lists a section by name, with the other sections beside it', async () => {
    renderRoute(parceirosPaths.section('empreendedores'));

    expect(await screen.findByRole('heading', { level: 1, name: 'Empreendedores' })).toBeInTheDocument();
    const list = await screen.findByRole('list', { name: 'Parceiros de Empreendedores' });
    expect(within(list).getAllByRole('link')).toHaveLength(13);
    const sections = screen.getByRole('navigation', { name: 'Seções' });
    expect(within(sections).getByRole('link', { name: /Empreendedores/ })).toHaveAttribute('aria-current', 'page');
    expect(within(sections).getByRole('link', { name: 'Cupons' })).toHaveAttribute('href', parceirosPaths.coupons);
  });

  it('searches inside the section and says when nothing matches', async () => {
    const user = userEvent.setup();
    renderRoute(parceirosPaths.section('criadores'));

    await screen.findByRole('list', { name: 'Parceiros de Criadores de conteúdo' });
    await user.type(screen.getByRole('searchbox', { name: 'Buscar parceiros' }), 'nada disso');
    expect(await screen.findByText('Nenhum parceiro encontrado para «nada disso».')).toBeInTheDocument();
  });

  it('pages the search across every section as the end comes into view', async () => {
    vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver);
    renderRoute(parceirosPaths.search(''));

    const list = await screen.findByRole('list', { name: 'Resultados da busca' });
    expect(within(list).getAllByRole('link')).toHaveLength(20);
    FakeIntersectionObserver.reach();
    await waitFor(() => {
      expect(within(list).getAllByRole('link')).toHaveLength(27);
    });
  });

  it('refuses a section that does not exist', async () => {
    renderRoute('/parceiros/secao/lojas');

    expect(await screen.findByText('Esta seção não existe ou você não tem acesso a ela.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ir para Parceiros' })).toHaveAttribute('href', parceirosPaths.home);
  });

  it('says when a section has no partner yet', async () => {
    useScenarios('empty');
    renderRoute(parceirosPaths.section('oficiais'));

    expect(await screen.findByText('Nenhum parceiro aqui ainda.')).toBeInTheDocument();
  });

  it('offers to try again when a section or its list fails', async () => {
    useScenarios('error');
    const user = userEvent.setup();
    renderRoute(parceirosPaths.section('oficiais'));

    expect(await screen.findByText('Não foi possível carregar os parceiros.')).toBeInTheDocument();
    useScenarios('default');
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByRole('list', { name: 'Parceiros de Parceiros OG Lab' })).toBeInTheDocument();
  });

  it('offers to try again when the search fails', async () => {
    useScenarios('error');
    const user = userEvent.setup();
    renderRoute(parceirosPaths.search('lampada'));

    expect(await screen.findByText('Não foi possível carregar os parceiros.')).toBeInTheDocument();
    useScenarios('default');
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByRole('list', { name: 'Resultados da busca' })).toBeInTheDocument();
  });

  it('lists every coupon and keeps one section', async () => {
    vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver);
    const user = userEvent.setup();
    renderRoute(parceirosPaths.coupons);

    expect(await screen.findByRole('heading', { level: 1, name: 'Cupons' })).toBeInTheDocument();
    const list = await screen.findByRole('list', { name: 'Cupons' });
    const all = within(list).getAllByRole('button', { name: /^Copiar cupom / }).length;
    expect(all).toBeGreaterThan(0);
    FakeIntersectionObserver.reach();

    const filters = await screen.findByRole('group', { name: 'Seção' });
    expect(within(filters).getByRole('button', { name: 'Todas' })).toHaveAttribute('aria-pressed', 'true');
    await user.click(within(filters).getByRole('button', { name: 'Parceiros OG Lab' }));
    expect(within(filters).getByRole('button', { name: 'Parceiros OG Lab' })).toHaveAttribute('aria-pressed', 'true');
    const official = await screen.findByRole('list', { name: 'Cupons' });
    await waitFor(() => {
      expect(within(official).queryByRole('link', { name: 'Lâmpada Certa' })).not.toBeInTheDocument();
    });
    expect(within(official).getAllByRole('link', { name: 'Growbox Sul' }).length).toBeGreaterThan(0);
  });

  it('says when there is no coupon, and offers to try again when they fail', async () => {
    useScenarios('empty');
    renderRoute(parceirosPaths.coupons);
    expect(await screen.findByText('Nenhum cupom ativo agora.')).toBeInTheDocument();
  });

  it('offers to try again when the coupons fail', async () => {
    useScenarios('error');
    const user = userEvent.setup();
    renderRoute(parceirosPaths.coupons);

    expect(await screen.findByText('Não foi possível carregar os cupons.')).toBeInTheDocument();
    useScenarios('default');
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByRole('list', { name: 'Cupons' })).toBeInTheDocument();
  });
});

describe('Parceiros, a partner', () => {
  it('shows the profile, the links in a new tab, the coupons and every product of the showcase', async () => {
    renderRoute(parceirosPaths.partner(growbox.id));

    expect(await screen.findByRole('heading', { level: 1, name: 'Growbox Sul' })).toBeInTheDocument();
    const profile = screen.getByRole('region', { name: 'Growbox Sul' });
    expect(within(profile).getByText(/^Parceiros OG Lab/)).toBeInTheDocument();
    const links = within(profile).getByRole('list', { name: 'Links' });
    for (const link of within(links).getAllByRole('link')) {
      expect(link).toHaveAttribute('target', '_blank');
      expect(link).toHaveAttribute('rel', 'noopener noreferrer');
      expect(link).toHaveAccessibleName(/, abre em nova aba$/);
    }
    expect(within(profile).queryByRole('link', { name: 'Editar meu espaço' })).not.toBeInTheDocument();
    expect(within(profile).queryByRole('link', { name: 'Ver na moderação' })).not.toBeInTheDocument();

    const coupons = screen.getByRole('region', { name: 'Cupons' });
    expect(within(coupons).getAllByRole('button', { name: /^Copiar cupom / }).length).toBeGreaterThan(0);

    const showcase = screen.getByRole('region', { name: 'Vitrine' });
    const products = within(showcase).getByRole('list', { name: 'Produtos da vitrine' });
    expect(products).toHaveAttribute('tabindex', '0');
    const items = within(products).getAllByRole('listitem');
    expect(items.length).toBeGreaterThan(0);
    expect(within(items[0] ?? products).getByRole('img', { name: /^Foto de .+ \(provisória\)$/ })).toBeInTheDocument();
    expect(within(showcase).queryByText(/R\$|Ver todos/)).not.toBeInTheDocument();
  });

  it('says when a partner has no coupon and no product', async () => {
    // A space the mocks add to fill «Empreendedores», with no coupon and no product.
    renderRoute(parceirosPaths.partner('00000000-0000-4000-8000-00000000710a'));

    expect(await screen.findByRole('heading', { level: 1, name: 'Empreendedores 5' })).toBeInTheDocument();
    expect(screen.getByText('Nenhum cupom ativo agora.')).toBeInTheDocument();
    expect(screen.getByText('Nenhum produto na vitrine ainda.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Próximos produtos' })).not.toBeInTheDocument();
  });

  it('moves the showcase with its buttons, which say when an end is reached', async () => {
    const user = userEvent.setup();
    renderRoute(parceirosPaths.partner(growbox.id));

    const showcase = await screen.findByRole('region', { name: 'Vitrine' });
    const region = within(showcase).getByRole('list', { name: 'Produtos da vitrine' });
    const back = within(showcase).getByRole('button', { name: 'Produtos anteriores' });
    const next = within(showcase).getByRole('button', { name: 'Próximos produtos' });
    expect(back).toHaveAttribute('aria-controls', region.id);
    expect(next).toHaveAttribute('aria-disabled', 'true');

    const scrollBy = sizeRegion(region, { clientWidth: 400, scrollWidth: 1000, scrollLeft: 0 });
    fireEvent.scroll(region);
    expect(back).toHaveAttribute('aria-disabled', 'true');
    expect(next).toHaveAttribute('aria-disabled', 'false');
    await user.click(back);
    expect(scrollBy).not.toHaveBeenCalled();
    await user.click(next);
    expect(scrollBy).toHaveBeenCalledWith({ left: 360, behavior: 'smooth' });

    sizeRegion(region, { clientWidth: 400, scrollWidth: 1000, scrollLeft: 600 });
    fireEvent(window, new Event('resize'));
    expect(next).toHaveAttribute('aria-disabled', 'true');
    expect(back).toHaveAttribute('aria-disabled', 'false');
  });

  it('moves the showcase at once under reduced motion', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('reduce'),
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
    const user = userEvent.setup();
    renderRoute(parceirosPaths.partner(growbox.id));

    const region = await screen.findByRole('list', { name: 'Produtos da vitrine' });
    const scrollBy = sizeRegion(region, { clientWidth: 400, scrollWidth: 1000, scrollLeft: 0 });
    fireEvent.scroll(region);
    await user.click(screen.getByRole('button', { name: 'Próximos produtos' }));
    expect(scrollBy).toHaveBeenCalledWith({ left: 360, behavior: 'instant' });
  });

  it('reports a problem: refuses an empty text, then sends it', async () => {
    const user = userEvent.setup();
    renderRoute(parceirosPaths.partner(growbox.id));

    const report = await screen.findByRole('button', { name: 'Reportar um problema com o parceiro' });
    await user.click(report);
    const dialog = await screen.findByRole('dialog', { name: 'Reportar um problema com o parceiro' });
    expect(dialog).toHaveAccessibleDescription(/um cupom que não funciona/);
    const field = within(dialog).getByRole('textbox', { name: 'O que aconteceu?' });
    expect(field).toHaveFocus();

    await user.click(within(dialog).getByRole('button', { name: 'Enviar' }));
    expect(await within(dialog).findByText(partnerTextMessages.empty)).toBeInTheDocument();

    await user.type(field, 'O cupom OGLAB10{Enter}não funciona.');
    await user.click(within(dialog).getByRole('button', { name: 'Enviar' }));
    expect(await screen.findByText('Problema reportado. Obrigado por avisar.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(mockPartnerReport(anaId, growbox.id)?.text).toBe('O cupom OGLAB10 não funciona.');
    await waitFor(() => {
      expect(report).toHaveFocus();
    });
  });

  it('keeps the dialog open with the failure when the report fails', async () => {
    useScenarios('default', 'error');
    const user = userEvent.setup();
    renderRoute(parceirosPaths.partner(growbox.id));

    await user.click(await screen.findByRole('button', { name: 'Reportar um problema com o parceiro' }));
    const dialog = await screen.findByRole('dialog', { name: 'Reportar um problema com o parceiro' });
    await user.type(within(dialog).getByRole('textbox', { name: 'O que aconteceu?' }), 'Link quebrado.');
    await user.click(within(dialog).getByRole('button', { name: 'Enviar' }));
    expect(await within(dialog).findByText(partnerFailureTexts.unavailable)).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('offers the owner «Editar meu espaço» and no report', async () => {
    useScenarios('owner');
    renderRoute(parceirosPaths.partner(growbox.id));

    expect(await screen.findByRole('link', { name: 'Editar meu espaço' })).toHaveAttribute('href', parceirosPaths.mySpace(growbox.id));
    expect(screen.queryByRole('button', { name: 'Reportar um problema com o parceiro' })).not.toBeInTheDocument();
  });

  it('leads the moderation to the space in its queue', async () => {
    renderRoute(parceirosPaths.partner(growbox.id), { session: 'admin' });

    expect(await screen.findByRole('link', { name: 'Ver na moderação' })).toHaveAttribute('href', parceirosPaths.review(growbox.id));
  });

  it('says so for a partner that does not exist, or a path that is not one', async () => {
    renderRoute(parceirosPaths.partner(unknownPartner));
    expect(await screen.findByText(partnerFailureTexts.notFound)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ir para Parceiros' })).toHaveAttribute('href', parceirosPaths.home);
  });

  it('says so for an id that is not one', async () => {
    renderRoute('/parceiros/nao-e-um-id');
    expect(await screen.findByText(partnerFailureTexts.notFound)).toBeInTheDocument();
  });

  it('offers to try again when the partner fails', async () => {
    useScenarios('error');
    const user = userEvent.setup();
    renderRoute(parceirosPaths.partner(growbox.id));

    expect(await screen.findByText('Não foi possível carregar o parceiro.')).toBeInTheDocument();
    useScenarios('default');
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByRole('region', { name: 'Vitrine' })).toBeInTheDocument();
  });
});
