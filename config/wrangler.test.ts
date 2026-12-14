import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { productionHost } from '../src/app/academiaRelease.ts';
import { apiPathPattern } from '../src/lib/apiPaths.ts';
import { captchaConfigPath } from '../src/lib/turnstile.ts';

// From the string, so Vitest's jsdom URL never reaches node:url.
const appDir = dirname(dirname(fileURLToPath(import.meta.url)));

/** wrangler.jsonc without its whole-line `//` comments, the only kind it has. */
function readWranglerConfig(): unknown {
  const text = readFileSync(join(appDir, 'wrangler.jsonc'), 'utf8');
  return JSON.parse(
    text
      .split('\n')
      .filter((line) => !line.trimStart().startsWith('//'))
      .join('\n'),
  );
}

interface WranglerEnv {
  readonly services?: readonly { readonly binding: string; readonly service: string }[];
  readonly vars?: Record<string, string>;
  readonly routes?: readonly { readonly pattern: string; readonly custom_domain: boolean }[];
}

interface WranglerConfig {
  readonly main: string;
  readonly no_bundle: boolean;
  readonly keep_vars?: boolean;
  readonly assets: { readonly run_worker_first: readonly string[]; readonly binding: string };
  readonly env: Record<string, WranglerEnv>;
}

function isWranglerConfig(value: unknown): value is WranglerConfig {
  return typeof value === 'object' && value !== null && 'assets' in value && 'env' in value && 'main' in value;
}

function config(): WranglerConfig {
  const value = readWranglerConfig();
  if (!isWranglerConfig(value)) {
    throw new Error('wrangler.jsonc has not the expected shape');
  }
  return value;
}

describe('wrangler.jsonc', () => {
  it('publishes production at the address where the Academia OG is not released', () => {
    expect(config().env['prod']?.routes).toEqual([{ pattern: productionHost, custom_domain: true }]);
  });

  it('runs the Worker first exactly for og-lab-be’s paths, the hashed files and the captcha key', () => {
    const prefixes = /^\^\/\(([a-z|]+)\)/.exec(apiPathPattern)?.[1]?.split('|') ?? [];
    const expected = [...prefixes.flatMap((prefix) => [`/${prefix}`, `/${prefix}/*`]), '/assets/*', captchaConfigPath];

    expect(prefixes).toEqual(['session', 'admin', 'academy', 'profile', 'home', 'diaries', 'discussions', 'access', 'telemetry']);
    expect([...config().assets.run_worker_first].sort()).toEqual(expected.sort());
  });

  it('runs the Worker on the public diaries’ API, and leaves the public pages to the static assets and their _headers', () => {
    const first = config().assets.run_worker_first;

    // `/diaries/public/…` is og-lab-be's, under `/diaries/*`: the Worker adds X-Robots-Tag to it.
    expect(first).toContain('/diaries/*');
    // `/public/…` is the app's own page, served as index.html with the `/*` headers.
    expect(first.some((path) => path === '/public' || path.startsWith('/public/'))).toBe(false);
  });

  it('uploads the script the build job made, without bundling it in the deploy job', () => {
    expect(config().main).toBe('./dist-worker/index.js');
    expect(config().no_bundle).toBe(true);
    expect(config().assets.binding).toBe('ASSETS');
  });

  it.each([
    ['prod', 'prod'],
    ['beta', 'beta'],
  ])('binds API to oglab-api and sets ENV_ID in env.%s', (name, envId) => {
    const env = config().env[name];

    expect(env?.services).toEqual([{ binding: 'API', service: 'oglab-api' }]);
    expect(env?.vars).toEqual({ ENV_ID: envId });
  });

  it.each(['prod', 'beta'])('keeps the dashboard’s variables on deploy and names no Turnstile key in env.%s', (name) => {
    // TURNSTILE_SITE_KEY is set in Cloudflare's dashboard, never here (AGENTS.md).
    expect(config().keep_vars).toBe(true);
    expect(config().env[name]?.vars).not.toHaveProperty('TURNSTILE_SITE_KEY');
  });

  it('names each environment its own ENV_ID and binds both to the same og-lab-be service', () => {
    const { beta, prod } = config().env;

    expect(beta?.vars?.['ENV_ID']).toBe('beta');
    expect(prod?.vars?.['ENV_ID']).toBe('prod');
    const apiService = (env: WranglerEnv | undefined) => env?.services?.find(({ binding }) => binding === 'API')?.service;
    expect(apiService(beta)).toBeDefined();
    expect(apiService(beta)).toBe(apiService(prod));
  });
});
