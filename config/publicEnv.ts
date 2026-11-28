import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, sep } from 'node:path';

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

/** The part of the resolved Vite config the environment check reads. */
export interface EnvGuardConfig {
  readonly mode: string;
  readonly envDir: string | false;
  readonly envPrefix?: string | readonly string[] | undefined;
  readonly command: EnvCommand;
}

/** The part of an emitted chunk or asset the scan reads. */
export type EmittedFile =
  | { readonly type: 'chunk'; readonly fileName: string; readonly code: string }
  | { readonly type: 'asset'; readonly fileName: string; readonly source: string | Uint8Array };

export type EmittedBundle = Readonly<Record<string, EmittedFile>>;

/** The bundler's `this.error`: it reports the problem and fails the build. */
interface BuildContext {
  error(message: string): never;
}

/**
 * Fails the dev server, Vitest and the build on a wrong public variable (criterion 18), and
 * the build on a secret-looking string in any text file it writes: the bundle, `index.html`
 * and the files copied from `public/`.
 */
export function publicEnvGuard() {
  return {
    name: 'oglab-public-env-guard',
    configResolved(config: EnvGuardConfig) {
      const env = loadEnv(config.mode, config.envDir, publicEnvPrefix);
      const problems = [
        ...checkEnvPrefix(config.envPrefix),
        ...checkPublicEnv(env, config.command),
      ];

      if (problems.length > 0) {
        throw new Error(`Public environment check failed:\n- ${problems.join('\n- ')}`);
      }
    },
    // 'post' runs after vite:build-html, so index.html is in the bundle by then.
    generateBundle: {
      order: 'post',
      handler(this: BuildContext, _options: unknown, bundle: EmittedBundle) {
        for (const output of Object.values(bundle)) {
          if (scannedExtensions.test(output.fileName)) {
            reportSecrets(this, output.fileName, emittedText(output));
          }
        }
      },
    },
    // `public/` is copied to the output directory as is, outside the bundle.
    writeBundle: {
      order: 'post',
      handler(this: BuildContext, options: { readonly dir?: string | undefined }, bundle: EmittedBundle) {
        if (options.dir === undefined) {
          return;
        }
        for (const fileName of filesUnder(options.dir)) {
          if (!Object.hasOwn(bundle, fileName) && scannedExtensions.test(fileName)) {
            reportSecrets(this, fileName, readFileSync(join(options.dir, fileName), 'utf8'));
          }
        }
      },
    },
  } satisfies Plugin;
}

function reportSecrets(context: BuildContext, fileName: string, text: string): void {
  const found = findSecrets(text);

  if (found.length > 0) {
    context.error(`${fileName} contains ${found.join(' and ')}.`);
  }
}

function emittedText(output: EmittedFile): string {
  if (output.type === 'chunk') {
    return output.code;
  }
  return typeof output.source === 'string' ? output.source : new TextDecoder().decode(output.source);
}

/** Every file below `dir`, as a bundle-style path with forward slashes. */
function filesUnder(dir: string): string[] {
  return readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((path) => statSync(join(dir, path)).isFile())
    .map((path) => path.split(sep).join('/'));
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
