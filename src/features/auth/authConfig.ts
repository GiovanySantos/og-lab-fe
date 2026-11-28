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
 * The only reader of the `VITE_` variables. Development and tests always use the mocks:
 * the academy mock accepts only tokens the auth mock issued. A production build without
 * both values gets `null`, and sign-in then answers "unavailable". The build check
 * (`config/publicEnv.ts`) has already validated any value present.
 */
export function readAuthConfig(env: AuthEnv): AuthConfig | null {
  // Read here, not from `env`, so a production build folds it and drops the mock address.
  if (import.meta.env.DEV) {
    return mockAuthConfig;
  }

  const url = presentValue(env.VITE_SUPABASE_URL);
  const publishableKey = presentValue(env.VITE_SUPABASE_PUBLISHABLE_KEY);

  if (url === null || publishableKey === null) {
    return null;
  }
  return { url: url.replace(/\/+$/, ''), publishableKey };
}

function presentValue(value: string | undefined): string | null {
  const trimmed = value?.trim() ?? '';
  return trimmed === '' ? null : trimmed;
}
