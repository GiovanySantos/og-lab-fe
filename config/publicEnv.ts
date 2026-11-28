import { type Plugin, loadEnv } from 'vite';

/**
 * The only names that may reach the bundle (owner, 2026-11-28). Both are public by design:
 * the Supabase project URL and its publishable key.
 */
export const allowedPublicEnvNames: readonly string[] = [
  'VITE_SUPABASE_URL',
  'VITE_SUPABASE_PUBLISHABLE_KEY',
];

export const publicEnvPrefix = 'VITE_';

export type EnvCommand = 'build' | 'serve';

/**
 * The problems with the public variables, by name only: a value is never printed. An empty
 * value counts as not set. `serve` is the dev server and Vitest, where http is allowed.
 */
export function checkPublicEnv(
  env: Readonly<Record<string, string | undefined>>,
  command: EnvCommand,
): string[] {
  const problems: string[] = [];

  for (const name of Object.keys(env)) {
    if (name.startsWith(publicEnvPrefix) && !allowedPublicEnvNames.includes(name)) {
      problems.push(
        `${name} is not allowed: only VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY may use the VITE_ prefix.`,
      );
    }
  }

  const url = presentValue(env['VITE_SUPABASE_URL']);
  const publishableKey = presentValue(env['VITE_SUPABASE_PUBLISHABLE_KEY']);

  if ((url === null) !== (publishableKey === null)) {
    problems.push('Set both VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY, or neither.');
  }
  if (publishableKey !== null && !publishableKey.startsWith('sb_publishable_')) {
    problems.push(
      'VITE_SUPABASE_PUBLISHABLE_KEY must be a publishable key (sb_publishable_…); secret and legacy JWT keys never go in the bundle.',
    );
  }
  if (url !== null) {
    problems.push(...checkProjectUrl(url, command));
  }
  return problems;
}

/** A prefix other than `VITE_` would expose other variables, or none of the allowed ones. */
export function checkEnvPrefix(envPrefix: string | readonly string[] | undefined): string[] {
  const prefixes = envPrefix === undefined ? [publicEnvPrefix] : [envPrefix].flat();

  return prefixes.length === 1 && prefixes[0] === publicEnvPrefix
    ? []
    : [`envPrefix must stay "${publicEnvPrefix}".`];
}

const secretPatterns: readonly { readonly label: string; readonly pattern: RegExp }[] = [
  { label: 'a Supabase secret key (sb_secret_)', pattern: /sb_secret_/ },
  { label: 'a JWT-shaped string', pattern: /eyJ[\w-]+\.eyJ[\w-]+\.[\w-]*/ },
];

/** What an emitted file must never hold; the text itself is never printed. */
export function findSecrets(text: string): string[] {
  return secretPatterns.filter(({ pattern }) => pattern.test(text)).map(({ label }) => label);
}

const scannedExtensions = /\.(?:js|mjs|css|html|json|svg|txt|map|webmanifest)$/;

/**
 * Fails the dev server, Vitest and the build on a wrong public variable (criterion 18), and
 * the build on a secret-looking string in any emitted text file.
 */
export function publicEnvGuard(): Plugin {
  return {
    name: 'oglab-public-env-guard',
    configResolved(config) {
      const env = loadEnv(config.mode, config.envDir, publicEnvPrefix);
      const problems = [
        ...checkEnvPrefix(config.envPrefix),
        ...checkPublicEnv(env, config.command),
      ];

      if (problems.length > 0) {
        throw new Error(`Public environment check failed:\n- ${problems.join('\n- ')}`);
      }
    },
    generateBundle(_options, bundle) {
      for (const output of Object.values(bundle)) {
        if (!scannedExtensions.test(output.fileName)) {
          continue;
        }
        const text =
          output.type === 'chunk'
            ? output.code
            : typeof output.source === 'string'
              ? output.source
              : new TextDecoder().decode(output.source);
        const found = findSecrets(text);

        if (found.length > 0) {
          this.error(`${output.fileName} contains ${found.join(' and ')}.`);
        }
      }
    },
  };
}

function presentValue(value: string | undefined): string | null {
  const trimmed = value?.trim() ?? '';
  return trimmed === '' ? null : trimmed;
}

function checkProjectUrl(value: string, command: EnvCommand): string[] {
  if (!URL.canParse(value)) {
    return ['VITE_SUPABASE_URL is not a valid URL.'];
  }

  const url = new URL(value);
  const problems: string[] = [];

  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    problems.push('VITE_SUPABASE_URL must be an http(s) URL.');
  } else if (url.protocol === 'http:' && command === 'build') {
    problems.push('VITE_SUPABASE_URL must use https in a build.');
  }
  if (url.username !== '' || url.password !== '') {
    problems.push('VITE_SUPABASE_URL must not carry credentials.');
  }
  return problems;
}
