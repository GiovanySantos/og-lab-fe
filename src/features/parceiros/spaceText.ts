import type { PartnerChanges, PartnerContent, PartnerCoupon, PartnerProduct, PartnerSectionId, ReviewItem } from './api/partnersContract';

/** Who keeps a space in each section, as the moderation's rows name it. */
export const sectionRoles: Readonly<Record<PartnerSectionId, string>> = {
  oficiais: 'Parceiro OG Lab',
  empreendedores: 'Empreendedor',
  criadores: 'Criador de conteúdo',
};

/** The first two letters of a name (the space's placeholder image), decorative. */
export function initialsOf(name: string): string {
  const words = name
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/u)
    .filter((word) => word !== '');
  const letters = words.length > 1 ? [words[0], words[1]].map((word) => Array.from(word ?? '')[0] ?? '') : Array.from(words[0] ?? '?').slice(0, 2);

  return letters.join('').toLocaleUpperCase('pt-BR');
}

/** «31/12/2026» from a coupon's `YYYY-MM-DD`, with no time zone involved. */
export function formatDay(day: string): string {
  const [year, month, date] = day.split('-');
  return `${date ?? ''}/${month ?? ''}/${year ?? ''}`;
}

/** The day in São Paulo, as coupons' `validUntil` count it (contract, readings chosen 4). */
export function todayInSaoPaulo(now = Date.now()): string {
  return new Date(now - 3 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export const isExpired = (coupon: PartnerCoupon, today: string) => coupon.validUntil !== null && coupon.validUntil < today;

/** «Em todo o site · Até 31/12/2026», or «· Sem prazo», or «· Vencido em …». */
export function couponLine(coupon: PartnerCoupon, today: string): string {
  if (coupon.validUntil === null) {
    return `${coupon.scope} · Sem prazo`;
  }
  return `${coupon.scope} · ${isExpired(coupon, today) ? 'Vencido em' : 'Até'} ${formatDay(coupon.validUntil)}`;
}

/** «há 12 min», «há 3 h», «ontem», or the day. */
export function timeAgo(instant: string, now = Date.now()): string {
  const minutes = Math.max(0, Math.floor((now - Date.parse(instant)) / 60_000));

  if (minutes < 1) {
    return 'agora';
  }
  if (minutes < 60) {
    return `há ${String(minutes)} min`;
  }
  if (minutes < 24 * 60) {
    return `há ${String(Math.floor(minutes / 60))} h`;
  }
  if (minutes < 48 * 60) {
    return 'ontem';
  }

  const [year, month, day] = new Date(Date.parse(instant) - 3 * 60 * 60 * 1000).toISOString().slice(0, 10).split('-');
  return `em ${day ?? ''}/${month ?? ''}/${year ?? ''}`;
}

const plural = (count: number, one: string, many: string) => `${String(count)} ${count === 1 ? one : many}`;

function itemPhrases(counts: PartnerChanges['coupons'], one: string, many: string): string[] {
  return [
    counts.added > 0 ? `${plural(counts.added, one, many)} ${counts.added === 1 ? 'novo' : 'novos'}` : '',
    counts.changed > 0 ? `${plural(counts.changed, one, many)} ${counts.changed === 1 ? 'alterado' : 'alterados'}` : '',
    counts.removed > 0 ? `${plural(counts.removed, one, many)} ${counts.removed === 1 ? 'removido' : 'removidos'}` : '',
  ].filter((phrase) => phrase !== '');
}

/** What a sending changes, in one line: «Perfil, 1 cupom novo e 2 produtos novos». */
export function changesSummary(changes: PartnerChanges): string {
  if (changes.isNew) {
    return 'Espaço novo: primeira publicação';
  }

  const parts = [
    changes.profile ? 'Perfil' : '',
    changes.links ? 'Links' : '',
    ...itemPhrases(changes.coupons, 'cupom', 'cupons'),
    ...itemPhrases(changes.products, 'produto', 'produtos'),
  ].filter((part) => part !== '');

  return parts.length === 0 ? 'Nenhuma mudança' : joinList(parts);
}

/** «a, b e c». */
export function joinList(parts: readonly string[]): string {
  return parts.length <= 1 ? parts.join('') : `${parts.slice(0, -1).join(', ')} e ${parts.at(-1) ?? ''}`;
}

/** A queue row's second line: what is waiting, or where the space stands. */
export function reviewItemLine(item: ReviewItem): string {
  if (item.changes !== null) {
    return changesSummary(item.changes);
  }
  if (item.paused) {
    return 'Pausado';
  }
  return item.reviewState === 'refused' ? 'Recusado na última revisão' : item.reviewState === 'editing' ? 'Em edição pelo dono' : 'Publicado';
}

interface ItemDiff<T> {
  readonly added: readonly T[];
  readonly changed: readonly T[];
  readonly removed: readonly T[];
  readonly unchanged: readonly T[];
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function diffItems<T extends { readonly id: string }>(proposed: readonly T[], published: readonly T[]): ItemDiff<T> {
  const before = new Map(published.map((item) => [item.id, item]));
  const after = new Set(proposed.map((item) => item.id));

  return {
    added: proposed.filter((item) => !before.has(item.id)),
    changed: proposed.filter((item) => before.has(item.id) && !same(item, before.get(item.id))),
    removed: published.filter((item) => !after.has(item.id)),
    unchanged: proposed.filter((item) => same(item, before.get(item.id))),
  };
}

const profileFields = [
  ['name', 'nome'],
  ['headline', 'chamada'],
  ['description', 'descrição'],
  ['location', 'local'],
  ['delivery', 'entrega'],
  ['tags', 'etiquetas'],
] as const;

export interface ContentDiff {
  /** The names of the profile's fields that changed, in pt-BR («nome», «descrição»). */
  readonly profile: readonly string[];
  readonly links: boolean;
  readonly coupons: ItemDiff<PartnerCoupon>;
  readonly products: ItemDiff<PartnerProduct>;
  /** «Sem mudança: …», or `null` when everything changed. */
  readonly unchanged: string | null;
}

/** What the proposal changes against the published content, item by item, and what it keeps. */
export function diffContent(proposed: PartnerContent, published: PartnerContent): ContentDiff {
  const profile = profileFields.filter(([key]) => !same(proposed[key], published[key]));
  const keptProfile = profileFields.filter(([key]) => same(proposed[key], published[key])).map(([, label]) => label);
  const links = !same(proposed.links, published.links);
  const coupons = diffItems(proposed.coupons, published.coupons);
  const products = diffItems(proposed.products, published.products);
  const kept = [
    ...keptProfile,
    links ? '' : 'links',
    ...coupons.unchanged.map((coupon) => `cupom ${coupon.code}`),
    products.unchanged.length === 0
      ? ''
      : products.unchanged.length === proposed.products.length
        ? 'a vitrine'
        : plural(products.unchanged.length, 'produto', 'produtos'),
  ].filter((part) => part !== '');

  return {
    profile: profile.map(([, label]) => label),
    links,
    coupons,
    products,
    unchanged: kept.length === 0 ? null : `${joinList(kept)}.`,
  };
}
