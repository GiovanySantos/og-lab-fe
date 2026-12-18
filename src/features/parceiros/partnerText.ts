import { cleanText } from '../diarios/api/diariesContract';
import type { PartnerSectionId } from './api/partnersContract';

/** The first letters of a partner's first and last words: «Growbox Sul» GS, «@canal.do.cultivo» CC. */
export function partnerInitials(name: string): string {
  const words = name
    .replace(/^@/, '')
    .split(/[\s._-]+/)
    .filter((word) => word !== '');
  const first = words[0] ?? '';
  const last = words.length > 1 ? (words[words.length - 1] ?? '') : first.slice(1);

  return `${Array.from(first)[0] ?? ''}${Array.from(last)[0] ?? ''}`.toLocaleUpperCase('pt-BR');
}

/** «Válido até 31/12/2026», or «Sem prazo». */
export function couponValidity(validUntil: string | null): string {
  if (validUntil === null) {
    return 'Sem prazo';
  }
  return `Válido até ${validUntil.split('-').reverse().join('/')}`;
}

const sectionNouns: Readonly<Record<PartnerSectionId, { readonly one: string; readonly many: string }>> = {
  oficiais: { one: 'parceiro', many: 'parceiros' },
  empreendedores: { one: 'loja', many: 'lojas' },
  criadores: { one: 'criador', many: 'criadores' },
};

/** How a section counts its partners: «6 parceiros», «14 lojas», «8 criadores». */
export function sectionCount(section: PartnerSectionId, count: number): string {
  const nouns = sectionNouns[section];
  return `${count.toLocaleString('pt-BR')} ${count === 1 ? nouns.one : nouns.many}`;
}

/** «11 cupons», «1 cupom». */
export function couponCount(count: number): string {
  return `${count.toLocaleString('pt-BR')} ${count === 1 ? 'cupom' : 'cupons'}`;
}

/** A report's text as the contract takes it: one line, so the line breaks a person types become spaces. */
export function reportText(value: string): string {
  return cleanText(value).replace(/\s*\n\s*/g, ' ');
}

/** The part of the showcase's scroll region the carousel reads; jsdom has no `scrollBy`. */
export interface CarouselRegion {
  readonly clientWidth: number;
  readonly scrollLeft: number;
  readonly scrollWidth: number;
  readonly scrollBy?: ((options: ScrollToOptions) => void) | undefined;
}

/** Whether the region shows its first and its last product. */
export function carouselEdges(region: CarouselRegion): { readonly atStart: boolean; readonly atEnd: boolean } {
  return { atStart: region.scrollLeft <= 1, atEnd: region.scrollLeft + region.clientWidth >= region.scrollWidth - 1 };
}
