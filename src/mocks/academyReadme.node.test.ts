// Reads the contract README's text; Node's types reach only the `*.node.test.ts` files.
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

// From the string, so Vitest's jsdom URL never reaches node:url.
const appDir = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
const folder = join(appDir, 'contracts/academy/v1');
const readme = readFileSync(join(folder, 'README.md'), 'utf8');
const fixtures = readdirSync(folder).filter((name) => name.endsWith('.json'));
/** The fixtures from before the recorded courses, which carry no `headers`. */
const olderFixtures = new Set(['courses.default.json', 'courses.empty.json', 'courses.error.json', 'live-classes.default.json', 'live-classes.empty.json', 'live-classes.error.json']);

function fixture(name: string): unknown {
  return JSON.parse(readFileSync(join(folder, name), 'utf8'));
}

function field(value: unknown, key: string): unknown {
  return typeof value === 'object' && value !== null && key in value ? Object.getOwnPropertyDescriptor(value, key)?.value : undefined;
}

describe('contracts/academy/v1/README.md', () => {
  it('reuses the auth fixtures for the 401 and the pending password change', () => {
    expect(readme).toContain('| `contracts/auth/v1/unauthorized.json` | 401 |');
    expect(readme).toContain('| `contracts/auth/v1/password-change-required.json` | 403 |');
  });

  it('closes every academy route while a password change is pending, after the 401 checks', () => {
    expect(readme).toContain('every `/academy` route, current or future, answers `password-change-required.json`');
    expect(readme).toContain('The 401 checks run first');
  });

  it.each(fixtures)('names %s in its tables', (name) => {
    expect(readme).toContain(`\`${name}\``);
  });

  it.each(fixtures.filter((name) => !olderFixtures.has(name)))('gives %s an endpoint, a status and no-store', (name) => {
    const value = fixture(name);
    const status = field(value, 'status');
    const body = field(value, 'body');

    expect(field(value, 'endpoint')).toEqual(expect.any(String));
    expect(field(field(value, 'headers'), 'Cache-Control')).toMatch(/no-store$/);
    if (typeof status === 'number' && status >= 400) {
      expect(Object.keys(body ?? {})).toEqual(name === 'video-invalid.json' ? ['error', 'reason'] : ['error']);
    }
    if (status === 204 || name === 'video.stream.json') {
      expect(body).toBeUndefined();
    }
  });
});
