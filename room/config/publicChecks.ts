/**
 * Dependency-free copies of the checks in the app's `config/publicEnv.ts`: that module
 * imports `vite` from the root package, which the room's install and typecheck cannot
 * resolve. Keep both in step until one shared module serves both packages: the app's
 * `config/duplicates.test.ts` fails when a copy drifts.
 */

export const publicEnvPrefix = 'VITE_';

/** `serve` is the dev server and Vitest; `build` is a production build. */
export type EnvCommand = 'build' | 'serve';

/** The only hosts a public origin may use in serve (`localhost` is not one of them). */
const serveHosts: readonly string[] = ['127.0.0.1', '[::1]'];

/**
 * The public origin rule (spec T7-M1), by name only: a value is never printed. The value is
 * exactly its own origin. A build needs https on a host that is not the machine itself;
 * serve needs a loopback address, with any port.
 */
export function checkPublicOrigin(name: string, value: string, command: EnvCommand): string[] {
  if (!URL.canParse(value)) {
    return [`${name} is not a valid URL.`];
  }

  const url = new URL(value);

  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    return [`${name} must be an http(s) origin.`];
  }

  const problems: string[] = [];

  if (url.username !== '' || url.password !== '') {
    problems.push(`${name} must not carry credentials.`);
  } else if (url.origin !== value) {
    problems.push(
      `${name} must be exactly an origin: no path, trailing slash, query or hash, in lowercase and without a default port.`,
    );
  }
  if (command === 'build') {
    if (url.protocol !== 'https:') {
      problems.push(`${name} must use https in a build.`);
    }
    if (isLocalHost(url.hostname)) {
      problems.push(`${name} must not point at a loopback host in a build.`);
    }
  } else if (!serveHosts.includes(url.hostname)) {
    problems.push(`${name} must point at 127.0.0.1 or [::1] on the dev server and in tests.`);
  }
  return problems;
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

// No Supabase key of any kind ships in a client (spec T11): the publishable key included.
const secretPatterns: readonly { readonly label: string; readonly pattern: RegExp }[] = [
  { label: 'a Supabase secret key (sb_secret_)', pattern: /sb_secret_/ },
  { label: 'a Supabase publishable key (sb_publishable_)', pattern: /sb_publishable_/ },
  { label: 'a JWT-shaped string', pattern: /eyJ[\w-]+\.eyJ[\w-]+\.[\w-]*/ },
];

/** What an emitted file must never hold; the text itself is never printed. */
export function findSecrets(text: string): string[] {
  return secretPatterns.filter(({ pattern }) => pattern.test(text)).map(({ label }) => label);
}
