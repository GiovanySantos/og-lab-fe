import type { CommunityTab } from './api/communityContract';

/**
 * A tab's name as the cards show it: its hyphens never break (U+2011, the non-breaking hyphen),
 * so «Apresente-se» stays whole on a narrow card.
 */
export function unbrokenName(name: string): string {
  return name.replaceAll('-', '\u2011');
}

/**
 * The line under a tab's name: «@apelido: texto», «@apelido: 📷 Foto» for a message that is only a
 * photo, «Mensagem removida pela moderação» or «Ainda sem mensagens».
 */
export function lastMessageLine(tab: CommunityTab): string {
  const last = tab.lastMessage;

  if (last === null) {
    return 'Ainda sem mensagens';
  }
  if (last.removed || last.text === null) {
    return 'Mensagem removida pela moderação';
  }
  return `@${last.author.nickname}: ${last.text === '' ? '📷 Foto' : last.text}`;
}

/** Plain text for the search: no accents, lower case. */
export function searchable(value: string): string {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('pt-BR');
}

/** The tabs whose name holds `search`, with or without accents; every tab for an empty search. */
export function matchingTabs(tabs: readonly CommunityTab[], search: string): readonly CommunityTab[] {
  const needle = searchable(search.trim());
  return needle === '' ? tabs : tabs.filter((tab) => searchable(tab.name).includes(needle));
}

/** The tabs in groups, each group once, in the order its first tab comes. */
export function groupTabs(tabs: readonly CommunityTab[]): readonly { readonly id: string; readonly name: string; readonly tabs: readonly CommunityTab[] }[] {
  const groups: { readonly id: string; readonly name: string; readonly tabs: CommunityTab[] }[] = [];

  for (const tab of tabs) {
    const group = groups.find((item) => item.id === tab.group.id);

    if (group === undefined) {
      groups.push({ id: tab.group.id, name: tab.group.name, tabs: [tab] });
    } else {
      group.tabs.push(tab);
    }
  }
  return groups;
}
