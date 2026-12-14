import { diariesPath } from '../../features/diarios/diaryPaths';
import { discussoesPath } from '../../features/discussoes/discussoesPaths';
import type { MenuIconName } from './MenuIcon';

export interface NavigationArea {
  readonly label: string;
  /** Route of a built area; `null` while the area does not exist in this app (NAV-02). */
  readonly to: string | null;
  /** The area's icon in the side menu. */
  readonly icon: MenuIconName;
}

/** The home page, the shell's index route; «Início» in the menu. */
export const homePath = '/';

/**
 * The area map approved by the owner, in menu order (decisions, 2026-12-06, 2026-12-09,
 * 2026-12-12 and 2026-12-14): the built areas are links, every other one "Em breve", as the
 * Academia OG where it is not released (`academiaReleased`).
 */
export function navigationAreas(academia: boolean): readonly NavigationArea[] {
  return [
    { label: 'Início', to: homePath, icon: 'home' },
    { label: 'Academia OG', to: academia ? '/academia' : null, icon: 'academy' },
    { label: 'Discussões', to: discussoesPath, icon: 'discussions' },
    { label: 'Diários', to: diariesPath, icon: 'diaries' },
    { label: 'Comunidade', to: null, icon: 'community' },
    { label: 'Parceiros', to: null, icon: 'partners' },
    { label: 'Canais', to: null, icon: 'channels' },
    { label: 'Política', to: null, icon: 'politics' },
    { label: 'Biblioteca', to: null, icon: 'library' },
  ];
}
