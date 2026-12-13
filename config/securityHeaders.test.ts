import { describe, expect, it } from 'vitest';

import {
  builtAppCsp,
  devServerHeaders,
  hostingHeadersFile,
  hostingHeadersPlugin,
  noStorePagePaths,
  recoveryPageCsp,
  recoveryPagePaths,
  securityHeaders,
  trustedTypesDirectives,
} from './securityHeaders';
import { permissionsPolicyFor } from './baseHeaders';

const room = 'https://room.oglab.example';

describe('the app security headers (spec E4)', () => {
  it('builds the versioned CSP around the room origin', () => {
    expect(builtAppCsp(room)).toBe(
      [
        "default-src 'self'",
        "script-src 'self'",
        "style-src 'self'",
        "img-src 'self' data:",
        "font-src 'self'",
        "connect-src 'self'",
        `frame-src ${room}`,
        "frame-ancestors 'none'",
        "base-uri 'none'",
        "form-action 'self'",
        "object-src 'none'",
        "require-trusted-types-for 'script'",
        "trusted-types 'none'",
      ].join('; '),
    );
  });

  it('gives the recovery page the same policy, plus Turnstile’s script and frame and its one Trusted Types policy', () => {
    expect(recoveryPageCsp()).toBe(
      [
        "default-src 'self'",
        "script-src 'self' https://challenges.cloudflare.com",
        "style-src 'self'",
        "img-src 'self' data:",
        "font-src 'self'",
        "connect-src 'self'",
        'frame-src https://challenges.cloudflare.com',
        "frame-ancestors 'none'",
        "base-uri 'none'",
        "form-action 'self'",
        "object-src 'none'",
        "require-trusted-types-for 'script'",
        'trusted-types oglab-turnstile',
      ].join('; '),
    );
    expect(recoveryPageCsp()).not.toMatch(/'unsafe-inline'|'unsafe-eval'|\*|'allow-duplicates'/);
  });

  it('enforces Trusted Types with no policy in the built app only, never on the dev server', () => {
    expect(trustedTypesDirectives).toEqual(["require-trusted-types-for 'script'", "trusted-types 'none'"]);
    expect(devServerHeaders(room)['Content-Security-Policy']).not.toContain('trusted-types');
  });

  it.each([
    ['the built app', securityHeaders(room)],
    ['the dev server', devServerHeaders(room)],
  ])("sends nosniff, no framing, no referrer, the isolation headers, the Permissions-Policy and no indexing for %s, and no 'unsafe-inline', 'unsafe-eval' or * (Q4 (a))", (_case, headers) => {
    expect(headers['X-Content-Type-Options']).toBe('nosniff');
    expect(headers['X-Frame-Options']).toBe('DENY');
    expect(headers['Referrer-Policy']).toBe('no-referrer');
    expect(headers['Cross-Origin-Opener-Policy']).toBe('same-origin');
    expect(headers['Cross-Origin-Resource-Policy']).toBe('same-origin');
    expect(headers['Permissions-Policy']).toBe(
      `camera=(self "${room}"), microphone=(self "${room}"), geolocation=(), display-capture=(self "${room}"), payment=(), usb=()`,
    );
    expect(headers).not.toHaveProperty('Cross-Origin-Embedder-Policy');
    expect(headers['X-Robots-Tag']).toBe('noindex, nofollow, noarchive, nosnippet, noimageindex');
    for (const value of Object.values(headers)) {
      expect(value).not.toContain("'unsafe-inline'");
      expect(value).not.toContain("'unsafe-eval'");
      expect(value).not.toContain('*');
    }
  });

  it('refuses a room origin that could add a directive, as appCsp does', () => {
    expect(() => securityHeaders('https://room.oglab.example; script-src *')).toThrow('A CSP source must be one origin');
    expect(() => permissionsPolicyFor('https://room.oglab.example" *')).toThrow('must be one origin');
  });

  it('delegates no camera, microphone or screen without a room', () => {
    for (const headers of [securityHeaders(null), devServerHeaders(null)]) {
      expect(headers['Permissions-Policy']).toBe(
        'camera=(), microphone=(), geolocation=(), display-capture=(), payment=(), usb=()',
      );
    }
    expect(hostingHeadersFile(room)).toContain(`  Permissions-Policy: camera=(self "${room}"),`);
  });

  it("frames nothing with no room origin, and never falls back to the room's dev server", () => {
    expect(builtAppCsp(null)).toContain("frame-src 'none'; frame-ancestors 'none'");
    expect(builtAppCsp(null)).not.toContain('127.0.0.1');
  });
});

describe('the hosting headers file (dist/_headers)', () => {
  it('sends the built app headers, the crawler directive and HSTS on every path, caches /assets/ for good and never caches /definir-senha', () => {
    expect(hostingHeadersFile(null)).toBe(
      [
        '/*',
        `  Content-Security-Policy: ${builtAppCsp(null)}`,
        '  X-Content-Type-Options: nosniff',
        '  X-Frame-Options: DENY',
        '  Referrer-Policy: no-referrer',
        '  Cross-Origin-Opener-Policy: same-origin',
        '  Cross-Origin-Resource-Policy: same-origin',
        '  Permissions-Policy: camera=(), microphone=(), geolocation=(), display-capture=(), payment=(), usb=()',
        '  X-Robots-Tag: noindex, nofollow, noarchive, nosnippet, noimageindex',
        '  Strict-Transport-Security: max-age=31536000; includeSubDomains',
        '',
        '/assets/*',
        '  Cache-Control: public, max-age=31536000, immutable',
        '',
        '/definir-senha',
        '  Cache-Control: no-store',
        '',
        '/definir-senha/*',
        '  Cache-Control: no-store',
        '',
        '/esqueci-senha',
        '  ! Content-Security-Policy',
        `  Content-Security-Policy: ${recoveryPageCsp()}`,
        '',
        '/esqueci-senha/*',
        '  ! Content-Security-Policy',
        `  Content-Security-Policy: ${recoveryPageCsp()}`,
        '',
      ].join('\n'),
    );
  });

  it('names the checked room origin when there is one, with includeSubDomains and without preload', () => {
    const file = hostingHeadersFile(room);

    expect(file).toContain(`frame-src ${room};`);
    expect(file).toContain('Strict-Transport-Security: max-age=31536000; includeSubDomains\n');
    expect(file).not.toMatch(/preload/);
  });

  it('never caches /definir-senha under any spelling the app renders: with a trailing slash or a path after it', () => {
    expect(noStorePagePaths).toEqual(['/definir-senha', '/definir-senha/*']);
  });

  it('detaches the app CSP on the recovery page only after the /* rule set it, as Cloudflare applies rules in order', () => {
    const file = hostingHeadersFile(room);
    const everyPath = file.indexOf('/*\n');

    for (const path of recoveryPagePaths) {
      expect(file.indexOf(`\n${path}\n  ! Content-Security-Policy\n`)).toBeGreaterThan(everyPath);
    }
    expect(recoveryPagePaths).toEqual(['/esqueci-senha', '/esqueci-senha/*']);
  });

  it('gives the public diary pages the crawler directive: the /* rule covers them and no later rule touches them', () => {
    const file = hostingHeadersFile(room);
    const rules = file.split('\n\n').map((block) => block.split('\n')[0] ?? '');

    expect(rules[0]).toBe('/*');
    expect(file.split('\n\n')[0]).toContain('X-Robots-Tag: noindex, nofollow, noarchive, nosnippet, noimageindex');
    // Only /assets/*, the token page and the recovery page have rules of their own.
    expect(rules.filter((path) => path.startsWith('/public') || path.startsWith('/diaries'))).toEqual([]);
    expect(file).not.toMatch(/! X-Robots-Tag/);
  });

  it('is written by a build-only plugin as the _headers asset', () => {
    const emitted: { fileName: string; source: string }[] = [];
    const plugin = hostingHeadersPlugin(null);

    plugin.generateBundle.call({
      emitFile: (file) => {
        emitted.push({ fileName: file.fileName, source: file.source });
        return file.fileName;
      },
    });

    expect(plugin.apply).toBe('build');
    expect(emitted).toEqual([{ fileName: '_headers', source: hostingHeadersFile(null) }]);
  });
});
