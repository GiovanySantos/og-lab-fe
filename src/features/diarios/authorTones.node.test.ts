// Reads the colour tokens from the stylesheet; Node's types reach only the `*.node.test.ts` files.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { authorTone, authorTones } from './authorTones';

type Rgb = readonly [number, number, number];

// From the string, so Vitest's jsdom URL never reaches node:url.
const appDir = dirname(dirname(dirname(dirname(fileURLToPath(import.meta.url)))));

/** The colour tokens as `src/styles/index.css` defines them. */
const tokens = new Map(
  [...readFileSync(join(appDir, 'src/styles/index.css'), 'utf8').matchAll(/--color-([a-z-]+):\s*(#[0-9a-f]{6});/gi)].map((match) => [
    match[1] ?? '',
    match[2] ?? '',
  ]),
);

function hex(value: string): Rgb {
  const channel = (start: number) => Number.parseInt(value.slice(start, start + 2), 16) / 255;
  return [channel(1), channel(3), channel(5)];
}

function token(name: string): Rgb {
  const value = tokens.get(name);
  if (value === undefined) {
    throw new Error(`No token ${name}`);
  }
  return hex(value);
}

/** Evaluates `color-mix(in_srgb,A_P%,B)` (A and B tokens or nested mixes), as the browser does in sRGB. */
function evaluate(expression: string): Rgb {
  const variable = /^var\(--color-([a-z-]+)\)$/.exec(expression);
  if (variable !== null) {
    return token(variable[1] ?? '');
  }
  const inner = /^color-mix\(in_srgb,(.+)\)$/.exec(expression)?.[1];
  if (inner === undefined) {
    throw new Error(`Cannot read ${expression}`);
  }
  // Split at the comma that closes the first operand, at depth zero.
  let depth = 0;
  let cut = -1;
  for (const [index, character] of Array.from(inner).entries()) {
    depth += character === '(' ? 1 : character === ')' ? -1 : 0;
    if (character === ',' && depth === 0) {
      cut = index;
      break;
    }
  }
  const first = inner.slice(0, cut);
  const second = inner.slice(cut + 1);
  const weighted = /^(.+)_(\d+)%$/.exec(first);
  const share = Number(weighted?.[2] ?? '50') / 100;
  const a = evaluate(weighted?.[1] ?? first);
  const b = evaluate(second);
  return [a[0] * share + b[0] * (1 - share), a[1] * share + b[1] * (1 - share), a[2] * share + b[2] * (1 - share)];
}

function luminance([r, g, b]: Rgb): number {
  const linear = (value: number) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

function contrast(a: Rgb, b: Rgb): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((light ?? 0) + 0.05) / ((dark ?? 0) + 0.05);
}

const tones = authorTones.map((className) => evaluate(/^bg-\[(.+)\]$/.exec(className)?.[1] ?? ''));

describe('the authors’ tones in a diary’s feed', () => {
  it('has at least eight tones, each keeping the bubble’s text and time at WCAG AA', () => {
    expect(tones.length).toBeGreaterThanOrEqual(8);
    for (const [index, tone] of tones.entries()) {
      expect(contrast(tone, token('off-white')), `text on tone ${String(index)}`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(tone, token('green-gray')), `time on tone ${String(index)}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('keeps the tones apart from one another', () => {
    for (const [i, a] of tones.entries()) {
      for (const b of tones.slice(i + 1)) {
        const distance = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * 255;
        expect(distance).toBeGreaterThan(12);
      }
    }
  });

  it('gives a nickname the same tone every time, whatever its case', () => {
    expect(authorTone('aninha')).toBe(authorTone('aninha'));
    expect(authorTone('Aninha')).toBe(authorTone('aninha'));
    expect(authorTones).toContain(authorTone('zion'));
  });

  it('gives the four authors of the mocks’ first diary four different tones', () => {
    const authors = ['aninha', 'cobalo', 'zion', 'clorofilhas'];
    expect(new Set(authors.map(authorTone)).size).toBe(4);
  });
});
