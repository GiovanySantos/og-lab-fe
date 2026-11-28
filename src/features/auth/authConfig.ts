export interface AuthConfig {
  /** Supabase project URL, without a trailing slash. */
  readonly url: string;
  /** Publishable key (`sb_publishable_…`), public by design. */
  readonly publishableKey: string;
}

/** Where the MSW auth mocks answer in development and tests. */
export const mockAuthConfig: AuthConfig = {
  url: 'https://supabase.mock.invalid',
  publishableKey: 'sb_publishable_mock',
};

/** The part of `import.meta.env` the configuration needs. */
export interface AuthEnv {
  readonly VITE_SUPABASE_URL?: string | undefined;
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string | undefined;
}

/**
 * The auth a development server uses: the MSW auth mock when neither value is set, or the
 * backend's local Supabase when both are. Callers branch on `kind`, never on the object.
 */
export type DevAuthSource =
  | { readonly kind: 'mock'; readonly config: AuthConfig }
  | { readonly kind: 'local'; readonly config: AuthConfig };

const pairingProblem = 'Set both VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY, or neither.';
const loopbackProblem =
  'VITE_SUPABASE_URL must be the local Supabase in development: http or https on 127.0.0.1 or localhost, with a port at most and no path, query, fragment or credentials.';

/**
 * The only reader of the `VITE_` variables. In development and tests the values choose the
 * source (`readDevAuthSource`); Vitest never loads `.env.development.local`, so tests get the
 * mocks. A production build without both values gets `null`, and sign-in then answers
 * "unavailable". The build check (`config/publicEnv.ts`) has already validated any value present.
 */
export function readAuthConfig(env: AuthEnv): AuthConfig | null {
  // Read here, not from `env`, so a production build folds it and drops the mock address.
  if (import.meta.env.DEV) {
    return readDevAuthSource(env).config;
  }

  const url = presentValue(env.VITE_SUPABASE_URL);
  const publishableKey = presentValue(env.VITE_SUPABASE_PUBLISHABLE_KEY);

  if (url === null || publishableKey === null) {
    return null;
  }
  return { url: url.replace(/\/+$/, ''), publishableKey };
}

/**
 * Development only: call it inside an `import.meta.env.DEV` branch, so a build drops it. One
 * value alone, or a URL that is not loopback, throws; the message names the variable and never
 * shows its value. The dev server's own check already applies the key prefix and credentials rules.
 */
export function readDevAuthSource(env: AuthEnv): DevAuthSource {
  const url = presentValue(env.VITE_SUPABASE_URL);
  const publishableKey = presentValue(env.VITE_SUPABASE_PUBLISHABLE_KEY);

  if (url === null && publishableKey === null) {
    return { kind: 'mock', config: mockAuthConfig };
  }
  if (url === null || publishableKey === null) {
    throw new Error(pairingProblem);
  }
  return { kind: 'local', config: { url: loopbackOrigin(url), publishableKey } };
}

/** `[::1]` is refused on purpose: the rule names the two hosts it accepts and fails closed. */
function loopbackOrigin(value: string): string {
  if (!URL.canParse(value)) {
    throw new Error(loopbackProblem);
  }

  const url = new URL(value);
  const isLoopback =
    (url.protocol === 'http:' || url.protocol === 'https:') &&
    url.username === '' &&
    url.password === '' &&
    (url.hostname === '127.0.0.1' || url.hostname === 'localhost') &&
    url.pathname === '/' &&
    url.search === '' &&
    url.hash === '';

  if (!isLoopback) {
    throw new Error(loopbackProblem);
  }
  return url.origin;
}

function presentValue(value: string | undefined): string | null {
  const trimmed = value?.trim() ?? '';
  return trimmed === '' ? null : trimmed;
}
