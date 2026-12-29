import { bibliotecaPath } from '../../features/biblioteca/bibliotecaPaths';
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

/** The area map approved by the owner, in menu order (decisions, 2026-12-06, 2026-12-09, 2026-12-14, 2026-12-18 and 2026-12-23, and docs/decisions/2026-12-27-politics-in-community.md, 2026-12-28-voice-channels.md and 2026-12-29-open-library.md). */
export const navigationAreas: readonly NavigationArea[] = [
  { label: 'Início', to: homePath, icon: 'home' },
  { label: 'Academia OG', to: '/academia', icon: 'academy' },
  { label: 'Discussões', to: discussoesPath, icon: 'discussions' },
  { label: 'Diários', to: diariesPath, icon: 'diaries' },
  { label: 'Comunidade', to: comunidadePath, icon: 'community' },
  { label: 'Parceiros', to: parceirosPaths.home, icon: 'partners' },
  { label: 'Canais', to: canaisPath, icon: 'channels' },
  { label: 'Biblioteca', to: bibliotecaPath, icon: 'library' },
];

/** The areas the published app links to: the home page, Discussões, Diários, Comunidade, Parceiros, Canais and Biblioteca. */
const publishedPaths: readonly string[] = [homePath, discussoesPath, diariesPath, comunidadePath, parceirosPaths.home, canaisPath, bibliotecaPath];

/**
 * The published menu (decisions, 2026-12-07, 2026-12-08, 2026-12-10, 2026-12-11, 2026-12-14
 * and 2026-12-18, and docs/decisions/2026-12-23-community.md): the same areas in the same order,
 * every one "Em breve" except «Início», which links to the home page, «Discussões», «Diários»,
 * «Comunidade», «Parceiros», «Canais» (docs/decisions/2026-12-28-voice-channels.md) and «Biblioteca»
 * (docs/decisions/2026-12-29-open-library.md).
 */
export const comingSoonNavigationAreas: readonly NavigationArea[] = navigationAreas.map((area) => ({
  ...area,
  to: area.to !== null && publishedPaths.includes(area.to) ? area.to : null,
}));

/** The pages outside the areas that the phone's top bar names. */
const namedPages: readonly { readonly path: string; readonly title: string }[] = [
  { path: '/perfil', title: 'Perfil' },
  { path: '/gestao', title: 'Gestão' },
  { path: '/dados', title: 'Dados' },
];

/**
 * What the phone's top bar shows on `pathname` (owner, 2026-12-28): the name of the area or page
 * it belongs to, or `null` for the logo, on the home page and any page outside them.
 */
export function phoneTitleFor(pathname: string, areas: readonly NavigationArea[]): string | null {
  const under = (path: string) => pathname === path || pathname.startsWith(`${path}/`);
  const area = areas.find((candidate) => candidate.to !== null && candidate.to !== homePath && under(candidate.to));
  return area?.label ?? namedPages.find((page) => under(page.path))?.title ?? null;
}

/** The areas that keep a tab of their own on the phone's bar, in order (owner, 2026-12-28). */
export const phoneTabLabels: readonly string[] = ['Início', 'Diários', 'Discussões', 'Comunidade'];
