import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

// From the string, so Vitest's jsdom URL never reaches node:url.
const appDir = dirname(dirname(fileURLToPath(import.meta.url)));

/** The page background (`plant-black`, docs/design-system.md), the splash and title bar of the installed app. */
const plantBlack = '#101510';

interface ManifestIcon {
  readonly src: string;
  readonly sizes: string;
  readonly type: string;
  readonly purpose: string;
}

interface Manifest {
  readonly id: string;
  readonly name: string;
  readonly short_name: string;
  readonly lang: string;
  readonly start_url: string;
  readonly scope: string;
  readonly display: string;
  readonly background_color: string;
  readonly theme_color: string;
  readonly icons: readonly ManifestIcon[];
}

function publicFile(path: string): Buffer {
  return readFileSync(join(appDir, 'public', path));
}

/** The parsed manifest, once it is an object whose icons are a list of objects. */
function isManifest(value: unknown): value is Manifest {
  return (
    typeof value === 'object' &&
    value !== null &&
    'icons' in value &&
    Array.isArray(value.icons) &&
    value.icons.every((icon: unknown) => typeof icon === 'object' && icon !== null)
  );
}

function readManifest(): Manifest {
  const parsed: unknown = JSON.parse(publicFile('manifest.webmanifest').toString('utf8'));

  if (!isManifest(parsed)) {
    throw new Error('public/manifest.webmanifest is not a manifest with a list of icons.');
  }
  return parsed;
}

/** A PNG's width and height, read from its IHDR chunk. */
function pngSize(bytes: Buffer): string {
  expect(bytes.subarray(1, 4).toString('latin1')).toBe('PNG');
  return `${String(bytes.readUInt32BE(16))}x${String(bytes.readUInt32BE(20))}`;
}

describe('the installable app (public/manifest.webmanifest, docs/decisions/2026-12-29-installable-app.md)', () => {
  const html = readFileSync(join(appDir, 'index.html'), 'utf8');
  const manifest = readManifest();

  it('is linked from the head of index.html, with the icon iOS puts on the Home Screen', () => {
    const head = html.slice(0, html.indexOf('</head>'));

    expect(head).toContain('<link rel="manifest" href="/manifest.webmanifest" />');
    expect(head).toContain('<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />');
    expect(head).toContain('<meta name="apple-mobile-web-app-title" content="OGLAB" />');
    expect(pngSize(publicFile('icons/apple-touch-icon.png'))).toBe('180x180');
  });

  it('opens the whole app, standalone, in Portuguese', () => {
    expect(manifest).toMatchObject({
      id: '/',
      name: 'OGLAB',
      short_name: 'OGLAB',
      lang: 'pt-BR',
      start_url: '/',
      scope: '/',
      display: 'standalone',
    });
  });

  it('paints the splash and the title bar with the page background, as the theme-color meta does', () => {
    expect(manifest.background_color).toBe(plantBlack);
    expect(manifest.theme_color).toBe(plantBlack);
    expect(html).toContain(`<meta name="theme-color" content="${plantBlack}" />`);
  });

  it('has the 192 and 512 pixel icons Chrome needs to offer the install, and a maskable one for Android', () => {
    const icon = (sizes: string, purpose: string) => manifest.icons.find((each) => each.sizes === sizes && each.purpose === purpose);

    expect(icon('192x192', 'any')).toBeDefined();
    expect(icon('512x512', 'any')).toBeDefined();
    expect(icon('512x512', 'maskable')).toBeDefined();
  });

  it.each(['icon-192.png', 'icon-512.png', 'icon-maskable-512.png'])('ships %s at the size the manifest declares', (file) => {
    const entry = manifest.icons.find(({ src }) => src === `/icons/${file}`);

    expect(entry?.type).toBe('image/png');
    expect(existsSync(join(appDir, 'public', 'icons', file))).toBe(true);
    expect(pngSize(publicFile(`icons/${file}`))).toBe(entry?.sizes);
  });

  it('declares every icon it lists', () => {
    expect(manifest.icons.map(({ src }) => src)).toEqual([
      '/icons/icon-192.png',
      '/icons/icon-512.png',
      '/icons/icon-maskable-512.png',
    ]);
  });
});
