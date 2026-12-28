import { canaisPath } from '../../features/canais/canaisPaths';
import { comunidadePath } from '../../features/comunidade/comunidadePaths';
import { diariesPath } from '../../features/diarios/diaryPaths';
import { discussoesPath } from '../../features/discussoes/discussoesPaths';
import { parceirosPaths } from '../../features/parceiros/parceirosPaths';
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

/** The area map approved by the owner, in menu order (decisions, 2026-12-06, 2026-12-09, 2026-12-14, 2026-12-18 and 2026-12-23, and docs/decisions/2026-12-27-politics-in-community.md and 2026-12-28-voice-channels.md). */
export const navigationAreas: readonly NavigationArea[] = [
  { label: 'Início', to: homePath, icon: 'home' },
  { label: 'Academia OG', to: '/academia', icon: 'academy' },
  { label: 'Discussões', to: discussoesPath, icon: 'discussions' },
  { label: 'Diários', to: diariesPath, icon: 'diaries' },
  { label: 'Comunidade', to: comunidadePath, icon: 'community' },
  { label: 'Parceiros', to: parceirosPaths.home, icon: 'partners' },
  { label: 'Canais', to: canaisPath, icon: 'channels' },
  // Routed at `/biblioteca` but closed until the owner opens it (docs/decisions/2026-12-28-library-screens.md).
  { label: 'Biblioteca', to: null, icon: 'library' },
];

/** The areas the published app links to: the home page, Discussões, Diários, Comunidade, Parceiros and Canais. */
const publishedPaths: readonly string[] = [homePath, discussoesPath, diariesPath, comunidadePath, parceirosPaths.home, canaisPath];

/**
 * The published menu (decisions, 2026-12-07, 2026-12-08, 2026-12-10, 2026-12-11, 2026-12-14
 * and 2026-12-18, and docs/decisions/2026-12-23-community.md): the same areas in the same order,
 * every one "Em breve" except «Início», which links to the home page, «Discussões», «Diários»,
 * «Comunidade», «Parceiros» and «Canais» (docs/decisions/2026-12-28-voice-channels.md).
 */
export const comingSoonNavigationAreas: readonly NavigationArea[] = navigationAreas.map((area) => ({
  ...area,
  to: area.to !== null && publishedPaths.includes(area.to) ? area.to : null,
}));
