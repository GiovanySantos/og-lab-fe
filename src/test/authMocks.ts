import { HttpResponse, http } from 'msw';

import { sessionPaths } from '../features/auth/authClient';
import { type ContractFixture, fixtureResponse, sessionHandlers } from '../mocks/sessionHandlers';
import { server } from './server';

/** Test helpers over the session mock; each one prepends handlers for the current test only. */

export function bearerOf(request: Request): string | null {
  return request.headers.get('Authorization')?.replace(/^Bearer /, '') ?? null;
}

/** Records the requests to a path, then lets the next handler answer them. */
export function recordRequests(path: string): Request[] {
  const requests: Request[] = [];
  server.use(
    http.all(path, ({ request }) => {
      requests.push(request.clone());
    }),
  );
  return requests;
}

/** The session mock with access tokens that live `expiresIn` seconds. */
export function issueShortLivedTokens(expiresIn: number): void {
  server.use(...sessionHandlers('default', { expiresIn }));
}

/** Answers every refresh with `fixture`, or with what `answer` returns. */
export function answerRefreshes(answer: ContractFixture | (() => Response)): void {
  server.use(
    http.post(sessionPaths.refresh, () => (typeof answer === 'function' ? answer() : fixtureResponse(answer))),
  );
}

/** Answers the route with a network failure: no response at all. */
export function failRoute(path: string): void {
  server.use(http.post(path, () => HttpResponse.error()));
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
