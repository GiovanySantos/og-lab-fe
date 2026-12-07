export interface NavigationArea {
  readonly label: string;
  /** Route of a built area; `null` while the area does not exist in this app (NAV-02). */
  readonly to: string | null;
}

/** The area map approved by the owner, in menu order (decisions, 2026-12-06). */
export const navigationAreas: readonly NavigationArea[] = [
  { label: 'Início', to: null },
  { label: 'Academia OG', to: '/academia' },
  { label: 'Discussões', to: null },
  { label: 'Diários', to: null },
  { label: 'Comunidade', to: null },
  { label: 'Biblioteca', to: null },
  { label: 'Parceiros', to: null },
];

/**
 * The v0's menu (decisions, 2026-12-07): the same areas in the same order, every one "Em breve",
 * Início included, since the v0 has no area built and the home page is the index route itself.
 */
export const v0NavigationAreas: readonly NavigationArea[] = navigationAreas.map(({ label }) => ({
  label,
  to: null,
}));
