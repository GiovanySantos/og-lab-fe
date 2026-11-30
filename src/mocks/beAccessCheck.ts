import { bypass } from 'msw';

import { academyPaths } from '../features/academia/api/academyQueries';
import { passwordChangeRequiredError } from '../lib/http';
import { isRecord } from '../lib/json';
import type { AccessCheck } from './accessCheck';

/** A check still unanswered after this long refuses the request. */
export const beCheckTimeoutMs = 5_000;

/**
 * `npm run dev:be`: og-lab-be has no courses route yet, so the courses mock asks the backend
 * whether the Bearer may read the academy, through `GET /academy/live-classes` past MSW (the dev
 * proxy sends it to the backend). It fails closed: 200 lets the request through, the backend's
 * 401 and 403 `password-change-required` are passed on, and anything else, a timeout or a
 * network failure included, refuses it with a 503. It never decodes the token and keeps no cache.
 */
export function beAccessCheck(origin: string = window.location.origin): AccessCheck {
  return async (token) => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      controller.abort();
    }, beCheckTimeoutMs);

    try {
      const response = await fetch(
        bypass(new URL(academyPaths.liveClasses, origin), {
          headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
          signal: controller.signal,
        }),
      );

      if (response.status === 200) {
        return 'allowed';
      }
      if (response.status === 401) {
        return 'unauthorized';
      }

      const body: unknown = await response.json().catch(() => null);
      const passwordChange =
        response.status === 403 && isRecord(body) && body['error'] === passwordChangeRequiredError;

      return passwordChange ? 'passwordChangeRequired' : 'unavailable';
    } catch {
      return 'unavailable';
    } finally {
      clearTimeout(timer);
    }
  };
}
