/**
 * Comunidade (docs/specs/community.md, «Screens»): the tabs at `/comunidade`, each tab at
 * `/comunidade/:tabId`, the same screen with that tab open (as Diários, decisions 2026-12-11).
 */
export const comunidadePath = '/comunidade';

export function tabPath(tabId: string): string {
  return `${comunidadePath}/${encodeURIComponent(tabId)}`;
}
