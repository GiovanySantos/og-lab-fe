/** The way back of the not-found and error pages: a path of the app and its link text. */
export interface HomeLink {
  readonly to: string;
  readonly label: string;
}

/** The full app's way back: the Academia OG, its only built area. */
export const academiaHomeLink: HomeLink = { to: '/academia', label: 'Ir para a Academia OG' };

/** The v0's way back: its home page, the only page it has. */
export const v0HomeLink: HomeLink = { to: '/', label: 'Ir para o início' };
