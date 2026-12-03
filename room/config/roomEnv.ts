import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, sep } from 'node:path';

import { type Plugin, loadEnv } from 'vite';

import { type EnvCommand, checkPublicOrigin, findSecrets, publicEnvPrefix } from './publicChecks.ts';

/** The room's only public name (owner, 2026-11-28, T7): the app's origin, public by design. */
export const appOriginName = 'VITE_APP_ORIGIN';

export const allowedRoomEnvNames: readonly string[] = [appOriginName];

/** The app's dev server, which frames the room when no origin is set. */
export const devAppOrigin = 'http://127.0.0.1:5173';

/**
 * The problems with the room's public variables, by name only. Every `VITE_` name other
 * than `VITE_APP_ORIGIN` fails, the app's own included, and an empty value counts as not set.
 */
export function checkRoomEnv(
  env: Readonly<Record<string, string | undefined>>,
  command: EnvCommand,
): string[] {
  const problems: string[] = [];

  for (const name of Object.keys(env)) {
    if (name.startsWith(publicEnvPrefix) && !allowedRoomEnvNames.includes(name)) {
      problems.push(`${name} is not allowed: only ${appOriginName} may use the VITE_ prefix in the room.`);
    }
  }

  const appOrigin = presentValue(env[appOriginName]);

  if (appOrigin !== null) {
    problems.push(...checkPublicOrigin(appOriginName, appOrigin, command));
  }
  return problems;
}

/** A prefix other than `VITE_` would expose other variables, or hide the allowed one. */
export function checkEnvPrefix(envPrefix: string | readonly string[] | undefined): string[] {
  const prefixes = envPrefix === undefined ? [publicEnvPrefix] : [envPrefix].flat();

  return prefixes.length === 1 && prefixes[0] === publicEnvPrefix
    ? []
    : [`envPrefix must stay "${publicEnvPrefix}".`];
}

/**
 * The origin the room's CSP names in `frame-ancestors`: the value once it passes the guard,
 * or the app's dev server when it is absent. Only a checked value reaches the header, so no
 * `;` can add a directive (T7-L2).
 */
export function checkedAppOrigin(
  env: Readonly<Record<string, string | undefined>>,
  command: EnvCommand,
): string {
  failOnProblems(checkRoomEnv(env, command));
  return presentValue(env[appOriginName]) ?? devAppOrigin;
}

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

const scannedExtensions = /\.(?:js|mjs|css|html|json|svg|txt|map|webmanifest)$/;

/**
 * The room's guard (T7-M3): fails the dev server, Vitest and the build on a wrong public
 * variable, and the build on a secret-looking string in any text file it writes to
 * `room/dist/`, the Zoom chunks and both HTML pages included.
 */
export function roomEnvGuard() {
  return {
    name: 'oglab-room-env-guard',
    configResolved(config: EnvGuardConfig) {
      const env = loadEnv(config.mode, config.envDir, publicEnvPrefix);

      failOnProblems([...checkEnvPrefix(config.envPrefix), ...checkRoomEnv(env, config.command)]);
    },
    // 'post' runs after vite:build-html, so both pages are in the bundle by then.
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

function failOnProblems(problems: readonly string[]): void {
  if (problems.length > 0) {
    throw new Error(`Room environment check failed:\n- ${problems.join('\n- ')}`);
  }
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
  return value === undefined || value.trim() === '' ? null : value;
}
