/**
 * Cloudflare Turnstile, the captcha of «Esqueci minha senha» and of nothing else (docs/decisions.md,
 * 2026-12-09). Plain text with no browser API, so the hosting headers (config/securityHeaders.ts)
 * and the hosting Worker (worker/index.ts) read the same values as the page.
 */

/** The only origin Turnstile loads its script and its challenge frame from. */
export const turnstileOrigin = 'https://challenges.cloudflare.com';

/** Turnstile's script, in explicit rendering: it draws nothing until the page asks it to. */
export const turnstileScriptUrl = `${turnstileOrigin}/turnstile/v0/api.js?render=explicit`;

/**
 * The one Trusted Types policy the recovery page may create, and only to turn
 * `turnstileScriptUrl` into a script URL; every other page allows no policy at all.
 */
export const turnstilePolicyName = 'oglab-turnstile';

/** The widget's action, which og-lab-be checks in `siteverify` (contracts/session/v1/README.md). */
export const turnstileAction = 'password-recovery';

/**
 * Where the hosting Worker serves the environment's site key, read from its `TURNSTILE_SITE_KEY`
 * variable at runtime: the key is public, but the repository holds no key (AGENTS.md).
 */
export const captchaConfigPath = '/app-config/captcha';

/** A site key as Cloudflare issues them (`0x4AAAA…`, or a test key such as `1x0000…AA`). */
export function isTurnstileSiteKey(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9A-Za-z_-]{1,128}$/.test(value);
}
