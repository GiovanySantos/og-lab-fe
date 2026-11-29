import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import { type Plugin, loadEnv } from 'vite';

// From the string, so Vitest's jsdom URL never reaches node:url.
const appDir = dirname(dirname(fileURLToPath(import.meta.url)));

/** The live class room's origin (owner, 2026-11-28, T7), public by design. */
export const liveRoomOriginName = 'VITE_LIVE_ROOM_ORIGIN';

/**
 * The only names that may reach the bundle (owner, 2026-11-28, amended by T7). All three are
 * public by design: the Supabase project URL, its publishable key and the live class room's
 * origin.
 */
export const allowedPublicEnvNames: readonly string[] = [
  'VITE_SUPABASE_URL',
  'VITE_SUPABASE_PUBLISHABLE_KEY',
  liveRoomOriginName,
];

export const publicEnvPrefix = 'VITE_';

/** The room's dev server, which the app frames when no origin is set. */
export const devLiveRoomOrigin = 'http://127.0.0.1:5174';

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
        `${name} is not allowed: only VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY and ${liveRoomOriginName} may use the VITE_ prefix.`,
      );
    }
  }

  const url = presentValue(env['VITE_SUPABASE_URL']);
  const publishableKey = presentValue(env['VITE_SUPABASE_PUBLISHABLE_KEY']);
  const roomOrigin = presentOrigin(env[liveRoomOriginName]);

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
  if (roomOrigin !== null) {
    problems.push(...checkPublicOrigin(liveRoomOriginName, roomOrigin, command));
  }
  return problems;
}

/**
 * The origin the app's dev CSP names in `frame-src`: the value once the whole check passes,
 * or the room's dev server when it is absent. Only a checked value reaches the header, so no
 * `;` can add a directive (T7-L2).
 */
export function checkedLiveRoomOrigin(
  env: Readonly<Record<string, string | undefined>>,
  command: EnvCommand,
): string {
  failOnProblems(checkPublicEnv(env, command));
  return presentOrigin(env[liveRoomOriginName]) ?? devLiveRoomOrigin;
}

/** The only hosts a public origin may use in serve (`localhost` is not one of them). */
const serveHosts: readonly string[] = ['127.0.0.1', '[::1]'];

/**
 * The public origin rule (spec T7-M1), by name only: a value is never printed. The value is
 * exactly its own origin. A build needs https on a host that is not the machine itself;
 * serve needs a loopback address, with any port. The room's `config/publicChecks.ts` holds a
 * dependency-free copy: keep both in step (`config/duplicates.test.ts` fails on drift).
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

function failOnProblems(problems: readonly string[]): void {
  if (problems.length > 0) {
    throw new Error(`Public environment check failed:\n- ${problems.join('\n- ')}`);
  }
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
  | {
      readonly type: 'chunk';
      readonly fileName: string;
      readonly code: string;
      readonly moduleIds?: readonly string[];
      readonly imports?: readonly string[];
      readonly dynamicImports?: readonly string[];
    }
  | { readonly type: 'asset'; readonly fileName: string; readonly source: string | Uint8Array };

/**
 * The modules of a chunk that must never reach the app's bundle (spec «Isolation», CR-M2):
 * anything under the room's package, and Zoom's SDK, whether bundled or left as an import.
 */
export function findRoomModules(chunk: Extract<EmittedFile, { type: 'chunk' }>, root = appDir): string[] {
  const roomPrefix = `${toSlashes(root)}/room/`;
  const ids = [...(chunk.moduleIds ?? []), ...(chunk.imports ?? []), ...(chunk.dynamicImports ?? [])];

  return ids.filter((id) => {
    const path = toSlashes(id).replace(/^\0/, '');

    return path.startsWith(roomPrefix) || path.startsWith('@zoom/') || path.includes('/@zoom/');
  });
}

function toSlashes(path: string): string {
  return path.split('\\').join('/');
}

export type EmittedBundle = Readonly<Record<string, EmittedFile>>;

/** The bundler's `this.error`: it reports the problem and fails the build. */
interface BuildContext {
  error(message: string): never;
}

/**
 * Fails the dev server, Vitest and the build on a wrong public variable (criterion 18), the
 * build on a chunk that holds a module of the room or of Zoom's SDK (CR-M2), and the build on
 * a secret-looking string in any text file it writes: the bundle, `index.html` and the files
 * copied from `public/`.
 */
export function publicEnvGuard() {
  return {
    name: 'oglab-public-env-guard',
    configResolved(config: EnvGuardConfig) {
      const env = loadEnv(config.mode, config.envDir, publicEnvPrefix);

      failOnProblems([...checkEnvPrefix(config.envPrefix), ...checkPublicEnv(env, config.command)]);
    },
    // 'post' runs after vite:build-html, so index.html is in the bundle by then.
    generateBundle: {
      order: 'post',
      handler(this: BuildContext, _options: unknown, bundle: EmittedBundle) {
        for (const output of Object.values(bundle)) {
          const roomModules = output.type === 'chunk' ? findRoomModules(output) : [];

          if (roomModules.length > 0) {
            this.error(
              `${output.fileName} holds ${String(roomModules.length)} module(s) of the room or of @zoom/, first ${roomModules[0] ?? ''}: Zoom's code runs only in the room.`,
            );
          }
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

/** An origin is checked as written, so surrounding spaces fail instead of being trimmed away. */
function presentOrigin(value: string | undefined): string | null {
  return value === undefined || value.trim() === '' ? null : value;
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
