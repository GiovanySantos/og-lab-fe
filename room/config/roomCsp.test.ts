import { describe, expect, it } from 'vitest';

import { roomCsp } from './roomCsp';

function directives(policy: string): Map<string, string[]> {
  return new Map(
    policy.split('; ').map((directive) => {
      const [name = '', ...sources] = directive.split(' ');
      return [name, sources];
    }),
  );
}

function sources(policy: Map<string, string[]>, name: string): string[] {
  return policy.get(name) ?? [];
}

describe('roomCsp', () => {
  it('lets only the app origin frame the room', () => {
    const policy = directives(roomCsp({ appOrigin: 'https://app.oglab.example' }));

    expect(sources(policy, 'frame-ancestors')).toEqual(['https://app.oglab.example']);
    expect(sources(policy, 'default-src')).toEqual(["'self'"]);
  });

  it('closes plugins and form submissions (CR-L9)', () => {
    const policy = directives(roomCsp({ appOrigin: 'https://app.oglab.example' }));

    expect(sources(policy, 'object-src')).toEqual(["'none'"]);
    expect(sources(policy, 'form-action')).toEqual(["'none'"]);
  });

  it("keeps Zoom's sources and 'unsafe-eval' by default", () => {
    const policy = directives(roomCsp({ appOrigin: 'http://127.0.0.1:5173' }));

    for (const source of ["'self'", "'unsafe-inline'", "'unsafe-eval'", 'https://*.zoom.us', 'blob:']) {
      expect(sources(policy, 'script-src')).toContain(source);
    }
    for (const source of ['https://*.zoom.us', 'wss://*.zoom.us', 'wss://*.zoom.com']) {
      expect(sources(policy, 'connect-src')).toContain(source);
    }
    expect(sources(policy, 'style-src')).toContain('https://*.zoom.us');
    expect(sources(policy, 'img-src')).toContain('data:');
    expect(sources(policy, 'worker-src')).toEqual(['blob:']);
    expect(sources(policy, 'frame-ancestors')).toEqual(['http://127.0.0.1:5173']);
  });

  it("swaps in 'wasm-unsafe-eval' when asked, and adds the dev socket to connect-src only", () => {
    const policy = directives(
      roomCsp({
        appOrigin: 'http://127.0.0.1:5173',
        devSocket: 'ws://127.0.0.1:5174',
        evalSource: "'wasm-unsafe-eval'",
      }),
    );

    expect(sources(policy, 'script-src')).toContain("'wasm-unsafe-eval'");
    expect(sources(policy, 'script-src')).not.toContain("'unsafe-eval'");
    expect(sources(policy, 'connect-src')).toContain('ws://127.0.0.1:5174');
    expect(sources(policy, 'script-src')).not.toContain('ws://127.0.0.1:5174');
  });

  it.each([
    ['a semicolon', 'http://127.0.0.1:5173;script-src'],
    ['a space', 'http://127.0.0.1:5173 https://evil.example'],
    ['a comma', 'http://127.0.0.1:5173,https://evil.example'],
    ['a wildcard', '*'],
    ['a quote', "'self'"],
    ['nothing', ''],
  ])('refuses a source holding %s, so no directive can be added', (_case, source) => {
    expect(() => roomCsp({ appOrigin: source })).toThrow('A CSP source must be one origin');
    expect(() => roomCsp({ appOrigin: 'http://127.0.0.1:5173', devSocket: source })).toThrow(
      'A CSP source must be one origin',
    );
  });
});
