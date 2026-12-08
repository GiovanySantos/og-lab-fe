// Reads the contract README's text; Node's types reach only the `*.node.test.ts` files.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

// From the string, so Vitest's jsdom URL never reaches node:url.
const appDir = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
const readme = readFileSync(join(appDir, 'contracts/academy/v1/README.md'), 'utf8');

describe('contracts/academy/v1/README.md', () => {
  it('reuses the auth fixtures for the 401 and the pending password change', () => {
    expect(readme).toContain('| `contracts/auth/v1/unauthorized.json` | 401 |');
    expect(readme).toContain('| `contracts/auth/v1/password-change-required.json` | 403 |');
  });

  it('closes every academy route while a password change is pending, after the 401 checks', () => {
    expect(readme).toContain('every `/academy` route, current or future, answers `password-change-required.json`');
    expect(readme).toContain('The 401 checks run first');
  });
});
