import type { PartnerSectionId } from './api/partnersContract';

/**
 * Parceiros (docs/specs/partners.md, «Screens»): the app's own pages, under `/parceiros`, never
 * `/partners`, which goes to og-lab-be. The base object is shared with the owner's and the
 * moderation's screens; the member-only extras follow it.
 */
export const parceirosPaths = {
  home: '/parceiros',
  partner: (id: string) => `/parceiros/${encodeURIComponent(id)}`,
  mySpace: (id: string) => `/parceiros/meu-espaco/${encodeURIComponent(id)}`,
  /** «Criar meu espaço» in a section, from its card on the entrance. */
  newSpace: (section: PartnerSectionId) => `/parceiros/novo-espaco/${encodeURIComponent(section)}`,
  moderation: '/parceiros/moderacao',
  review: (id: string) => `/parceiros/moderacao/${encodeURIComponent(id)}`,
  /** A section's list: «Parceiros OG Lab», «Empreendedores» or «Criadores de conteúdo». */
  section: (id: PartnerSectionId) => `/parceiros/secao/${encodeURIComponent(id)}`,
  /** The search across every section the reader views, with the words in `q`. */
  search: (q: string) => (q === '' ? '/parceiros/busca' : `/parceiros/busca?q=${encodeURIComponent(q)}`),
  /** Every unexpired coupon, the highest first. */
  coupons: '/parceiros/cupons',
};
