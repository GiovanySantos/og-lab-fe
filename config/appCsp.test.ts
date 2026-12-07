import { describe, expect, it } from 'vitest';

import { appCsp } from './appCsp';

describe('appCsp', () => {
  it('lets the app frame only the room and lets nothing frame the app', () => {
    expect(appCsp('http://127.0.0.1:5174')).toBe("frame-src http://127.0.0.1:5174; frame-ancestors 'none'");
  });

  it('frames nothing when there is no room origin', () => {
    expect(appCsp(null)).toBe("frame-src 'none'; frame-ancestors 'none'");
  });

  it('names no Zoom origin', () => {
    expect(appCsp('https://room.oglab.example')).not.toMatch(/zoom/i);
  });

  it.each([
    ['a semicolon', 'http://127.0.0.1:5174;script-src'],
    ['a space', 'http://127.0.0.1:5174 https://evil.example'],
    ['a comma', 'http://127.0.0.1:5174,https://evil.example'],
    ['a wildcard', '*'],
    ['a quote', "'self'"],
    ['nothing', ''],
  ])('refuses a source holding %s, so no directive can be added', (_case, source) => {
    expect(() => appCsp(source)).toThrow('A CSP source must be one origin');
  });
});
