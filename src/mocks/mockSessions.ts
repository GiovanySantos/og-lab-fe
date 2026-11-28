import loginDefault from '../../contracts/auth/v1/login.default.json';

/**
 * The live sessions of the auth mock. The academy mock accepts only these access tokens,
 * the way the backend accepts only tokens the auth server issued: not the publishable key,
 * not a token rotated by a refresh, not one revoked by a logout.
 */
export interface MockTokens {
  readonly accessToken: string;
  readonly refreshToken: string;
}

const byAccessToken = new Map<string, MockTokens>();
const byRefreshToken = new Map<string, MockTokens>();
let issuedCount = 0;

export function issueMockSession(): MockTokens {
  issuedCount += 1;
  const sessionId = `mock-session-${String(issuedCount)}`;
  const tokens: MockTokens = {
    accessToken: fakeJwt({
      iss: 'https://supabase.mock.invalid/auth/v1',
      sub: loginDefault.body.user.id,
      aud: 'authenticated',
      role: 'authenticated',
      email: loginDefault.body.user.email,
      session_id: sessionId,
      is_anonymous: false,
    }),
    refreshToken: `mock-refresh-${String(issuedCount)}`,
  };

  byAccessToken.set(tokens.accessToken, tokens);
  byRefreshToken.set(tokens.refreshToken, tokens);
  return tokens;
}

export function isLiveMockAccessToken(token: string): boolean {
  return byAccessToken.has(token);
}

/** The refresh grant: a live refresh token is spent and replaced; anything else gets `null`. */
export function rotateMockSession(refreshToken: string): MockTokens | null {
  const tokens = byRefreshToken.get(refreshToken);

  if (tokens === undefined) {
    return null;
  }
  revoke(tokens);
  return issueMockSession();
}

/** The logout: the session of that access token ends, refresh token included. */
export function revokeMockSession(accessToken: string): void {
  const tokens = byAccessToken.get(accessToken);

  if (tokens !== undefined) {
    revoke(tokens);
  }
}

export function resetMockSessions(): void {
  byAccessToken.clear();
  byRefreshToken.clear();
}

function revoke(tokens: MockTokens): void {
  byAccessToken.delete(tokens.accessToken);
  byRefreshToken.delete(tokens.refreshToken);
}

/** JWT-shaped, with a signature nothing can verify. */
function fakeJwt(payload: Readonly<Record<string, unknown>>): string {
  return [
    base64Url({ alg: 'HS256', typ: 'JWT' }),
    base64Url(payload),
    base64Url('invalid-signature'),
  ].join('.');
}

function base64Url(value: unknown): string {
  return btoa(JSON.stringify(value)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}
