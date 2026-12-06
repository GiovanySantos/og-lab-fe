import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { robotsMeta } from './crawlers';

// From the string, so Vitest's jsdom URL never reaches node:url.
const roomDir = dirname(dirname(fileURLToPath(import.meta.url)));

function read(path: string): string {
  return readFileSync(join(roomDir, path), 'utf8');
}

/** The app's plant-black token, which the room's stylesheet mirrors without Tailwind. */
function plantBlack(): string {
  const token = /--color-plant-black:\s*(#[0-9a-f]{6});/i.exec(read('../src/styles/index.css'))?.[1];

  if (token === undefined) {
    throw new Error('The app no longer defines --color-plant-black');
  }
  return token.toLowerCase();
}

const css = read('src/room.css');

describe.each(['index.html', 'left.html'])('the room document %s', (page) => {
  const html = read(page);

  it('links the room stylesheet in its head, with no inline style (criterion 37)', () => {
    expect(html).toContain('<meta name="color-scheme" content="dark" />');
    expect(html).toMatch(/<head>[\s\S]*<link rel="stylesheet" href="\/src\/room\.css" \/>[\s\S]*<\/head>/);
    expect(html).not.toMatch(/<style\b/i);
    expect(html).not.toMatch(/\sstyle\s*=/i);
  });

  it('tells crawlers not to index, follow or archive it', () => {
    expect(html).toMatch(new RegExp(`<head>[\\s\\S]*${robotsMeta}[\\s\\S]*</head>`));
  });
});

describe('the room stylesheet', () => {
  it('paints the dark plant-black background before Zoom does (UX-H1)', () => {
    expect(css.toLowerCase()).toContain(`background: ${plantBlack()};`);
    expect(css).toContain('color-scheme: dark;');
  });

  it('cuts animations and transitions under reduced motion', () => {
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)[^}]*animation-duration: 0\.01ms !important/);
  });

  it('stacks the chat under the video in a narrow frame (A11Y-H2)', () => {
    expect(css).toMatch(
      /@media \(max-width: 47\.99rem\) \{\s*html\[data-view='component'\] body \{\s*flex-direction: column;/,
    );
  });
});
