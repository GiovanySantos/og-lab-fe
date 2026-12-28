/**
 * Whether this installation is in its closed beta (owner, 2026-12-28, docs/specs/beta.md): the
 * «Beta fechado» strip and the «Relatar problema» tab show while it is. The hosting Worker reads
 * its `CLOSED_BETA` variable at runtime (worker/index.ts) and serves the answer here, so the
 * owner ends the beta in Cloudflare's dashboard, with no build. Plain text with no browser API,
 * so the Worker and the page read the same rules.
 */
export const betaConfigPath = '/app-config/beta';

/** The Worker's plain-text variable, set per environment outside the repository. */
export interface BetaVariables {
  readonly CLOSED_BETA?: string;
}

/** On unless the variable reads `off`: forgetting to set it never hides the report. */
export function closedBetaFrom(variables: BetaVariables): boolean {
  return variables.CLOSED_BETA?.trim().toLowerCase() !== 'off';
}

/**
 * The Worker's answer, `{ "closedBeta": boolean }`. Anything else, or no answer, reads as on:
 * a tester must always be able to report, above all when something fails.
 */
export function parseBetaConfig(data: unknown): boolean {
  return !(typeof data === 'object' && data !== null && 'closedBeta' in data && data.closedBeta === false);
}
