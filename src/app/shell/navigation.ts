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

/** The area map approved by the owner, in menu order (decisions, 2026-12-06 and 2026-12-09). */
export const navigationAreas: readonly NavigationArea[] = [
  { label: 'Início', to: homePath, icon: 'home' },
  { label: 'Academia OG', to: '/academia', icon: 'academy' },
  { label: 'Discussões', to: null, icon: 'discussions' },
  { label: 'Diários', to: null, icon: 'diaries' },
  { label: 'Comunidade', to: null, icon: 'community' },
  { label: 'Canais', to: null, icon: 'channels' },
  { label: 'Política', to: null, icon: 'politics' },
  { label: 'Biblioteca', to: null, icon: 'library' },
  { label: 'Parceiros', to: null, icon: 'partners' },
];

/**
 * The published menu (decisions, 2026-12-07, 2026-12-08 and 2026-12-10): the same areas in the
 * same order, every one "Em breve" except «Início», which links to the home page, the index route
 * built with the mosaic Início.
 */
export const comingSoonNavigationAreas: readonly NavigationArea[] = navigationAreas.map((area) => ({
  ...area,
  to: area.to === homePath ? homePath : null,
}));
