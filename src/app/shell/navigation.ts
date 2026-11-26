export interface NavigationArea {
  readonly label: string;
  /** Route of a built area; `null` while the area does not exist in this app (NAV-02). */
  readonly to: string | null;
}

export const navigationAreas: readonly NavigationArea[] = [
  { label: 'Início', to: null },
  { label: 'Academia OG', to: '/academia' },
  { label: 'Curadoria', to: null },
  { label: 'Biblioteca', to: null },
  { label: 'Comunidade', to: null },
  { label: 'Eventos', to: null },
];
