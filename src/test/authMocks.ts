import { http } from 'msw';

import { mockAuthConfig } from '../features/auth/authConfig';
import { sessionResponse } from '../mocks/authHandlers';
import { issueMockSession } from '../mocks/mockSessions';
import { server } from './server';

/** Test helpers over the auth mock; each one prepends handlers for the current test only. */
export const authBase = `${mockAuthConfig.url}/auth/v1`;

export function grantType(request: Request): string | null {
  return new URL(request.url).searchParams.get('grant_type');
}

export function bearerOf(request: Request): string | null {
  return request.headers.get('Authorization')?.replace(/^Bearer /, '') ?? null;
}

/** Records the requests to an auth path, then lets the next handler answer them. */
export function recordRequests(path: string): Request[] {
  const requests: Request[] = [];
  server.use(
    http.all(`${authBase}${path}`, ({ request }) => {
      requests.push(request.clone());
    }),
  );
  return requests;
}

/** Password grants issue tracked tokens, with the given lifetimes in order (then 3600 s). */
export function trackSignIns(lifetimes: readonly number[] = []): string[] {
  const issued: string[] = [];
  server.use(
    http.post(`${authBase}/token`, ({ request }) => {
      if (grantType(request) !== 'password') {
        return undefined;
      }
      const tokens = issueMockSession();
      const lifetime = lifetimes[issued.length] ?? 3600;
      issued.push(tokens.accessToken);
      return sessionResponse(tokens, lifetime);
    }),
  );
  return issued;
}

/** Answers every refresh grant with `answer`; other grants go on to the next handler. */
export function failRefreshes(answer: () => Response): void {
  server.use(
    http.post(`${authBase}/token`, ({ request }) =>
      grantType(request) === 'refresh_token' ? answer() : undefined,
    ),
  );
}

/** A promise the test opens when it chooses, to hold a request in flight. */
export function gate() {
  let open: () => void = () => undefined;
  const opened = new Promise<void>((resolve) => {
    open = resolve;
  });
  return {
    opened,
    open: () => {
      open();
    },
  };
}
