import { describe, expect, it } from 'vitest';

import { robotsDirective } from './crawlers';
import { roomCsp } from './roomCsp';
import { roomFixedHeaders, roomHeadersFile, roomHeadersPlugin, roomSecurityHeaders } from './roomHeaders';

const app = 'https://app.oglab.example';

describe('the room hosting headers (room/dist/_headers)', () => {
  it('sends the room CSP framed only by the app, the fixed headers, the crawler directive and HSTS', () => {
    expect(roomHeadersFile(app)).toBe(
      [
        '/*',
        `  Content-Security-Policy: ${roomCsp({ appOrigin: app })}`,
        '  X-Content-Type-Options: nosniff',
        '  Referrer-Policy: no-referrer',
        '  Cross-Origin-Opener-Policy: same-origin',
        '  Cross-Origin-Resource-Policy: same-origin',
        '  Permissions-Policy: camera=(self), microphone=(self), geolocation=(), display-capture=(self), payment=(), usb=()',
        `  X-Robots-Tag: ${robotsDirective}`,
        '  Strict-Transport-Security: max-age=31536000; includeSubDomains',
        '',
      ].join('\n'),
    );
    expect(roomHeadersFile(app)).toContain(`frame-ancestors ${app}`);
  });

  it('never sends X-Frame-Options, which would stop the app framing the room, nor COEP, nor HSTS preload', () => {
    expect(roomFixedHeaders).not.toHaveProperty('X-Frame-Options');
    expect(roomHeadersFile(app)).not.toMatch(/X-Frame-Options|Cross-Origin-Embedder-Policy|preload/);
  });

  it('refuses an app origin that could add a directive, as roomCsp does', () => {
    expect(() => roomSecurityHeaders(`${app}; script-src *`)).toThrow('A CSP source must be one origin');
  });

  it('is written by a build-only plugin as the _headers asset', () => {
    const emitted: { fileName: string; source: string }[] = [];
    const plugin = roomHeadersPlugin(app);

    plugin.generateBundle.call({
      emitFile: (file) => {
        emitted.push({ fileName: file.fileName, source: file.source });
        return file.fileName;
      },
    });

    expect(plugin.apply).toBe('build');
    expect(emitted).toEqual([{ fileName: '_headers', source: roomHeadersFile(app) }]);
  });
});
