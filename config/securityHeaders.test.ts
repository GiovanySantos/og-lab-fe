import { describe, expect, it } from 'vitest';

import { builtAppCsp, devServerHeaders, securityHeaders } from './securityHeaders';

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
      ].join('; '),
    );
  });

  it.each([
    ['the built app', securityHeaders(room)],
    ['the dev server', devServerHeaders(room)],
  ])("sends nosniff, no framing, no referrer and no indexing for %s, and no 'unsafe-inline', 'unsafe-eval' or * (Q4 (a))", (_case, headers) => {
    expect(headers['X-Content-Type-Options']).toBe('nosniff');
    expect(headers['X-Frame-Options']).toBe('DENY');
    expect(headers['Referrer-Policy']).toBe('no-referrer');
    expect(headers['X-Robots-Tag']).toBe('noindex, nofollow, noarchive, nosnippet, noimageindex');
    for (const value of Object.values(headers)) {
      expect(value).not.toContain("'unsafe-inline'");
      expect(value).not.toContain("'unsafe-eval'");
      expect(value).not.toContain('*');
    }
  });

  it('refuses a room origin that could add a directive, as appCsp does', () => {
    expect(() => securityHeaders('https://room.oglab.example; script-src *')).toThrow('A CSP source must be one origin');
  });
});
