import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

// From the string, so Vitest's jsdom URL never reaches node:url.
const roomDir = dirname(dirname(fileURLToPath(import.meta.url)));

function read(path: string): string {
  return readFileSync(join(roomDir, path), 'utf8');
}

/** The app's plant-black token, which the room documents mirror without Tailwind. */
function plantBlack(): string {
  const token = /--color-plant-black:\s*(#[0-9a-f]{6});/i.exec(read('../src/styles/index.css'))?.[1];

  if (token === undefined) {
    throw new Error('The app no longer defines --color-plant-black');
  }
  return token.toLowerCase();
}

describe.each(['index.html', 'left.html'])('the room document %s', (page) => {
  const html = read(page);

  it('paints the dark plant-black background before Zoom does (UX-H1)', () => {
    expect(html).toContain('<meta name="color-scheme" content="dark" />');
    expect(html.toLowerCase()).toContain(`background: ${plantBlack()};`);
    expect(html).toContain('color-scheme: dark;');
  });

  it('cuts animations and transitions under reduced motion', () => {
    expect(html).toMatch(/@media \(prefers-reduced-motion: reduce\)[^}]*animation-duration: 0\.01ms !important/);
  });
});

describe('the room document index.html', () => {
  it('stacks the chat under the video in a narrow frame (A11Y-H2)', () => {
    expect(read('index.html')).toMatch(
      /@media \(max-width: 47\.99rem\) \{\s*html\[data-view='component'\] body \{\s*flex-direction: column;/,
    );
  });
});
