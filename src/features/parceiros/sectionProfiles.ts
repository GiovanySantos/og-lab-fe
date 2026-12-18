import type { MySpaces, PartnerContentInput, PartnerSectionId } from './api/partnersContract';

/**
 * How each section's space is created and edited (docs/decisions.md, 2026-12-18, «A space per
 * section, by function»): the content is the same in all three, the words, the fields shown and
 * what a sending needs are the section's own.
 */
export interface SectionProfile {
  /** «Criar meu espaço de …» on the entrance's card, and the page's title. */
  readonly noun: string;
  readonly heading: string;
  readonly intro: string;
  readonly nameLabel: string;
  readonly nameHint: string;
  readonly headlineLabel: string;
  readonly headlineHint: string;
  readonly descriptionLabel: string;
  /** Location and delivery are a shop's: the creators' form leaves them out. */
  readonly showsPlace: boolean;
  readonly tagsLabel: string;
  readonly tagSuggestions: readonly string[];
  readonly linksTitle: string;
  readonly linkPresets: readonly string[];
  /** The coupons' tile: the creators see it only once they have one. */
  readonly showsCoupons: boolean;
  readonly couponsHint: string;
  readonly productsTitle: string;
  readonly productNoun: string;
  readonly productsNoun: string;
  readonly productsEmpty: string;
  readonly productsNote: string;
}

export const sectionProfiles: Readonly<Record<PartnerSectionId, SectionProfile>> = {
  oficiais: {
    noun: 'parceiro',
    heading: 'Seu espaço de Parceiro OG Lab',
    intro: 'A sua marca em destaque, com o cupom exclusivo da comunidade.',
    nameLabel: 'Nome da marca',
    nameHint: '',
    headlineLabel: 'O que a marca oferece',
    headlineHint: 'Uma frase. Aparece no cartão em destaque.',
    descriptionLabel: 'Conte mais sobre a marca',
    showsPlace: true,
    tagsLabel: 'Etiquetas (opcional)',
    tagSuggestions: ['Espaço de cultivo', 'Iluminação', 'Ventilação', 'Nutrientes', 'Sementes', 'Acessórios'],
    linksTitle: 'Links',
    linkPresets: ['Site', 'Instagram', 'WhatsApp'],
    showsCoupons: true,
    couponsHint: 'Todo Parceiro OG Lab tem um cupom para os membros: é o que aparece em destaque.',
    productsTitle: 'Vitrine',
    productNoun: 'produto',
    productsNoun: 'produtos',
    productsEmpty: 'A vitrine está vazia. Mostre aos membros o que você oferece.',
    productsNote: 'A vitrine mostra o produto sem preço: nada é vendido pelo app. A foto chega numa próxima versão.',
  },
  empreendedores: {
    noun: 'empreendedor',
    heading: 'Seu espaço de Empreendedor',
    intro: 'Divulgue a sua marca para a comunidade. A venda acontece fora do OG Lab.',
    nameLabel: 'Nome da marca',
    nameHint: '',
    headlineLabel: 'O que você vende',
    headlineHint: 'Uma frase. Aparece sob o nome na lista.',
    descriptionLabel: 'Conte mais sobre a marca',
    showsPlace: true,
    tagsLabel: 'Etiquetas (opcional)',
    tagSuggestions: ['Iluminação', 'Cura', 'Vidros', 'Tabacaria', 'Marcenaria', 'Acessórios'],
    linksTitle: 'Onde encontrar',
    linkPresets: ['Site', 'Instagram', 'WhatsApp'],
    showsCoupons: true,
    couponsHint: 'Opcional. Um cupom dá aos membros um desconto no seu site.',
    productsTitle: 'Vitrine',
    productNoun: 'produto',
    productsNoun: 'produtos',
    productsEmpty: 'A vitrine está vazia. Mostre aos membros o que você vende.',
    productsNote: 'A vitrine mostra o produto sem preço: nada é vendido pelo app. A foto chega numa próxima versão.',
  },
  criadores: {
    noun: 'criador',
    heading: 'Seu espaço de Criador de conteúdo',
    intro: 'Divulgue onde você publica e o que vale a pena assistir ou ouvir.',
    nameLabel: 'Nome no Parceiros',
    nameHint: 'Seu @ ou o nome do canal, como as pessoas te conhecem.',
    headlineLabel: 'Sobre o que você fala',
    headlineHint: 'Uma frase. Aparece sob o seu nome na lista.',
    descriptionLabel: 'Conte mais sobre o seu conteúdo',
    showsPlace: false,
    tagsLabel: 'Temas (opcional)',
    tagSuggestions: ['Cultivo indoor', 'Orgânico', 'Extração', 'Redução de danos', 'Política', 'Receitas'],
    linksTitle: 'Onde você publica',
    linkPresets: ['YouTube', 'Instagram', 'TikTok', 'Podcast', 'Site'],
    showsCoupons: false,
    couponsHint: 'Um cupom dá aos membros um desconto no seu site.',
    productsTitle: 'Em destaque',
    productNoun: 'destaque',
    productsNoun: 'destaques',
    productsEmpty: 'Nada em destaque ainda. Mostre aos membros um vídeo, um episódio ou uma série.',
    productsNote: 'Um vídeo, um episódio ou uma série que vale a pena ver, com o link.',
  },
};

/** What a sending still needs, beyond the fields' own rules, as short pt-BR items. */
export function sendingNeeds(section: PartnerSectionId, input: PartnerContentInput): readonly { readonly label: string; readonly done: boolean }[] {
  const base = [
    { label: section === 'criadores' ? 'Nome' : 'Nome da marca', done: input.name.length >= 2 },
    { label: sectionProfiles[section].headlineLabel, done: input.headline.length >= 2 },
    { label: 'Descrição', done: input.description.length >= 1 },
  ];

  switch (section) {
    case 'criadores':
      return [...base, { label: 'Um canal', done: input.links.length > 0 }];
    case 'oficiais':
      return [...base, { label: 'O cupom da comunidade', done: input.coupons.length > 0 }];
    default:
      return [...base, { label: 'Um jeito de te encontrar', done: input.links.length > 0 }];
  }
}

/** What the reader can do in a section: open the space they keep there, create one, or neither. */
export type SpaceOffer =
  | { readonly kind: 'open'; readonly id: string; readonly name: string }
  | { readonly kind: 'create' }
  | null;

export function spaceOfferIn(mine: MySpaces, section: PartnerSectionId): SpaceOffer {
  const own = mine.spaces.find((space) => space.section.id === section);

  if (own !== undefined) {
    return { kind: 'open', id: own.id, name: own.draft.name };
  }
  return mine.canCreateIn.some((item) => item.id === section) ? { kind: 'create' } : null;
}
