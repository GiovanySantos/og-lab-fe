import { bypass } from 'msw';

import type { AuthConfig } from '../features/auth/authConfig';
import { isRecord } from '../lib/json';
import type { LiveTokenCheck } from './academyHandlers';

/** A check still unanswered after this long refuses the token. */
export const goTrueUserTimeoutMs = 5_000;

/**
 * Against the local Supabase, a token is live only while its GoTrue still accepts it on
 * `GET /auth/v1/user`. The request goes past MSW to the configured URL, which DEV limits to
 * loopback, so the Bearer never leaves the machine. It never decodes the JWT and keeps no
 * cache, so a token whose session «Sair» ended is refused at once. Anything but a 200 whose
 * JSON body has a non-empty string `id` refuses it: a timeout, a network failure, a 403.
 */
export function goTrueUserCheck(config: AuthConfig): LiveTokenCheck {
  return async (token) => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      controller.abort();
    }, goTrueUserTimeoutMs);

    try {
      const response = await fetch(
        bypass(`${config.url}/auth/v1/user`, {
          headers: { apikey: config.publishableKey, Authorization: `Bearer ${token}` },
          signal: controller.signal,
        }),
      );

      if (response.status !== 200) {
        return false;
      }

      const body: unknown = await response.json();
      return isRecord(body) && typeof body['id'] === 'string' && body['id'] !== '';
    } catch {
      return false;
    } finally {
      clearTimeout(timer);
    }
  };
}
