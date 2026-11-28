import { type JsonBodyType, HttpResponse, http } from 'msw';

import loginDefault from '../../contracts/auth/v1/login.default.json';
import loginError from '../../contracts/auth/v1/login.error.json';
import loginInvalidCredentials from '../../contracts/auth/v1/login.invalid-credentials.json';
import loginInvalidInput from '../../contracts/auth/v1/login.invalid-input.json';
import loginNotFound from '../../contracts/auth/v1/login.not-found.json';
import loginRateLimited from '../../contracts/auth/v1/login.rate-limited.json';
import loginUnauthorized from '../../contracts/auth/v1/login.unauthorized.json';
import logoutDefault from '../../contracts/auth/v1/logout.default.json';
import refreshDefault from '../../contracts/auth/v1/refresh.default.json';
import refreshRejected from '../../contracts/auth/v1/refresh.rejected.json';
import type { AuthConfig } from '../features/auth/authConfig';
import { isRecord } from '../lib/json';
import {
  type MockTokens,
  issueMockSession,
  revokeMockSession,
  rotateMockSession,
} from './mockSessions';

export type LoginScenario =
  | 'default'
  | 'invalid-credentials'
  | 'invalid-input'
  | 'rate-limited'
  | 'unauthorized'
  | 'not-found'
  | 'error';

export interface AuthScenarios {
  readonly login: LoginScenario;
  /** Lifetime of signed-in access tokens, in seconds; 60 lands inside the 90 s refresh margin. */
  readonly expiresIn?: number;
}

export interface ContractFixture {
  readonly status: number;
  readonly body: JsonBodyType;
}

const loginScenarios: readonly LoginScenario[] = [
  'default',
  'invalid-credentials',
  'invalid-input',
  'rate-limited',
  'unauthorized',
  'not-found',
  'error',
];

export const loginFailureFixtures: Readonly<
  Record<Exclude<LoginScenario, 'default'>, ContractFixture>
> = {
  'invalid-credentials': loginInvalidCredentials,
  'invalid-input': loginInvalidInput,
  'rate-limited': loginRateLimited,
  unauthorized: loginUnauthorized,
  'not-found': loginNotFound,
  error: loginError,
};

/** API version 2024-01-01 makes auth-js read the body's `code`; the browser must be let read it. */
const gotrueHeaders = {
  'X-Supabase-Api-Version': '2024-01-01',
  'Access-Control-Expose-Headers': 'X-Supabase-Api-Version',
};

export function gotrueResponse(fixture: ContractFixture) {
  return HttpResponse.json(fixture.body, { status: fixture.status, headers: gotrueHeaders });
}

/** A session answer with fresh tokens; `expires_at` is computed now, since a fixed one would be past. */
export function sessionResponse(tokens: MockTokens, expiresIn: number, template = loginDefault.body) {
  return HttpResponse.json(
    {
      ...template,
      access_token: tokens.accessToken,
      refresh_token: tokens.refreshToken,
      expires_in: expiresIn,
      expires_at: Math.floor(Date.now() / 1000) + expiresIn,
    },
    { headers: gotrueHeaders },
  );
}

/**
 * Supabase Auth (GoTrue) at `<config url>/auth/v1/`, without `delay()` so tests can run it
 * under fake timers. `GET /user` is not mocked: this app never calls it.
 */
export function authHandlers(config: AuthConfig, scenarios: AuthScenarios) {
  const base = `${config.url}/auth/v1`;
  // Like the gateway: every GoTrue request needs the project's key.
  const lacksApiKey = (request: Request) => request.headers.get('apikey') !== config.publishableKey;

  return [
    http.post(`${base}/token`, async ({ request }) => {
      if (lacksApiKey(request)) {
        return gotrueResponse(loginUnauthorized);
      }

      const grantType = new URL(request.url).searchParams.get('grant_type');

      if (grantType === 'password') {
        return scenarios.login === 'default'
          ? sessionResponse(issueMockSession(), scenarios.expiresIn ?? loginDefault.body.expires_in)
          : gotrueResponse(loginFailureFixtures[scenarios.login]);
      }
      if (grantType === 'refresh_token') {
        const body: unknown = await request.json().catch(() => null);
        const refreshToken = isRecord(body) ? body['refresh_token'] : undefined;
        const tokens = typeof refreshToken === 'string' ? rotateMockSession(refreshToken) : null;

        return tokens === null
          ? gotrueResponse(refreshRejected)
          : sessionResponse(tokens, refreshDefault.body.expires_in, refreshDefault.body);
      }
      return gotrueResponse(loginInvalidInput);
    }),
    http.post(`${base}/logout`, ({ request }) => {
      if (lacksApiKey(request)) {
        return gotrueResponse(loginUnauthorized);
      }

      const token = bearerToken(request);

      if (token !== null) {
        revokeMockSession(token);
      }
      return new HttpResponse(null, { status: logoutDefault.status, headers: gotrueHeaders });
    }),
  ];
}

export function bearerToken(request: Request): string | null {
  const match = /^Bearer (\S+)$/.exec(request.headers.get('Authorization') ?? '');
  return match?.[1] ?? null;
}

export function readLoginScenario(value: string | null): LoginScenario {
  return loginScenarios.find((scenario) => scenario === value) ?? 'default';
}
