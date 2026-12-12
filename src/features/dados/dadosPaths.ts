/**
 * «Dados», the staff screen of the app's data (owner, 2026-12-12), for admins only. Never a path
 * under `/admin` or any other prefix that goes to og-lab-be (`apiPathPattern`).
 */
export const dadosPath = '/dados';

/** The screen's two tabs, each a page of its own, so Back and a shared link keep the tab. */
export const dadosPaths = {
  health: '/dados/saude',
  insights: '/dados/insights',
} as const;
