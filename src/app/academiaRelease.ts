/** Production's address, as `wrangler.jsonc` publishes it (`config/wrangler.test.ts`). */
export const productionHost = 'oglab.app.br';

/**
 * Whether the members' Academia OG is open in this environment: everywhere but production (owner,
 * 2026-12-12), where its videos are not approved and the live room is not published. Read from
 * the address, since beta and production run the same build. To release it, remove this module.
 */
export function academiaReleased(hostname: string): boolean {
  return hostname !== productionHost;
}
