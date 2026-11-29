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
 * With `readLiveRoomOrigin` below, this module is the only reader of the `VITE_` variables.
 * In development and tests the values choose the source (`readDevAuthSource`); Vitest never
 * loads `.env.development.local`, so tests get the mocks. A production build without both
 * values gets `null`, and sign-in then answers "unavailable". The build check
 * (`config/publicEnv.ts`) has already validated any value present.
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

/** The room's dev server, which the app frames in development and tests. */
export const devLiveRoomOrigin = 'http://127.0.0.1:5174';

/** The part of `import.meta.env` the live class room needs. */
export interface LiveRoomEnv {
  readonly VITE_LIVE_ROOM_ORIGIN?: string | undefined;
}

/**
 * The live class room's origin, the only peer of the room client, or `null`: then the page
 * sends no join, renders no frame and shows its room failure. The value follows the build
 * check's origin rule (spec T7-M1), repeated here because `config/publicEnv.ts` pulls in
 * `vite` and `node:fs`; the room's `readAppOrigin` mirrors it, and `config/duplicates.test.ts`
 * fails when either drifts. An absent value falls back to the room's dev server in DEV and
 * Vitest only, and the app's own origin is never accepted, since sharing it would undo the
 * isolation.
 */
export function readLiveRoomOrigin(env: LiveRoomEnv, appOrigin: string): string | null {
  // Read here, not from `env`, so a production build folds it and drops the dev address.
  const dev = import.meta.env.DEV;
  const value = env.VITE_LIVE_ROOM_ORIGIN ?? '';
  const origin = value.trim() === '' ? (dev ? devLiveRoomOrigin : null) : checkedOrigin(value, dev);

  return origin === appOrigin ? null : origin;
}

const devHosts: readonly string[] = ['127.0.0.1', '[::1]'];

function checkedOrigin(value: string, dev: boolean): string | null {
  if (!URL.canParse(value)) {
    return null;
  }

  const url = new URL(value);
  // Equal to its own origin: no path, trailing slash, query, hash or credentials.
  const exact = url.origin === value;
  const allowed = dev
    ? (url.protocol === 'http:' || url.protocol === 'https:') && devHosts.includes(url.hostname)
    : url.protocol === 'https:' && !isLocalHost(url.hostname);

  return exact && allowed ? value : null;
}

/** Loopback names and addresses, plus the unspecified ones, which also reach this machine. */
function isLocalHost(hostname: string): boolean {
  return (
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    /^127\.\d+\.\d+\.\d+$/.test(hostname) ||
    hostname === '0.0.0.0' ||
    hostname === '[::1]' ||
    hostname === '[::]' ||
    /^\[::ffff:7f[0-9a-f]{2}:[0-9a-f]{1,4}\]$/.test(hostname)
  );
}
