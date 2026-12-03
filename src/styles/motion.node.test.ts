// Reads the stylesheet's text; Node's types reach only the `*.node.test.ts` files.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

// From the string, so Vitest's jsdom URL never reaches node:url.
const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'index.css'), 'utf8');
const reducedMotion = /@media \(prefers-reduced-motion: reduce\) \{[^}]*\}/.exec(css)?.[0] ?? '';

describe('the reduced-motion rule', () => {
  it('cuts animations to a single frame', () => {
    expect(reducedMotion).toContain('animation-duration: 0.01ms !important;');
    expect(reducedMotion).toContain('animation-iteration-count: 1 !important;');
  });

  it('turns transitions off rather than giving every property a one-frame transition', () => {
    expect(reducedMotion).toContain('transition-duration: 0s !important;');
    expect(reducedMotion).not.toMatch(/transition-duration: 0\.01ms/);
  });
});
