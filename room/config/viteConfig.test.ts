import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it, vi } from 'vitest';

import { roomViteConfig } from '../vite.config';
import { robotsDirective } from './crawlers';
import { roomCsp } from './roomCsp';
import { roomSecurityHeaders } from './roomHeaders';

const roomDir = dirname(dirname(fileURLToPath(import.meta.url)));

function cspOf(config: ReturnType<typeof roomViteConfig>): string {
  const header = config.server?.headers?.['Content-Security-Policy'];
  return typeof header === 'string' ? header : '';
}

describe('the room Vite config', () => {
  it('serves the room on 127.0.0.1:5174 with strictPort, so a taken port fails', () => {
    const { server } = roomViteConfig({ command: 'serve', mode: 'test' });

    expect(server?.host).toBe('127.0.0.1');
    expect(server?.port).toBe(5174);
    expect(server?.strictPort).toBe(true);
  });

  it('frames the room only for the app dev server when no origin is set', () => {
    const csp = cspOf(roomViteConfig({ command: 'serve', mode: 'test' }));

    expect(csp).toContain('frame-ancestors http://127.0.0.1:5173');
    expect(csp).toContain("connect-src 'self' ws://127.0.0.1:5174");
  });

  it('builds the header from the checked VITE_APP_ORIGIN', () => {
    vi.stubEnv('VITE_APP_ORIGIN', 'http://[::1]:5173');

    expect(cspOf(roomViteConfig({ command: 'serve', mode: 'test' }))).toContain('frame-ancestors http://[::1]:5173');
  });

  it('fails before any header exists on an origin that breaks the rule', () => {
    vi.stubEnv('VITE_APP_ORIGIN', 'https://app.oglab.example');

    expect(() => roomViteConfig({ command: 'serve', mode: 'test' })).toThrow(
      'VITE_APP_ORIGIN must point at 127.0.0.1 or [::1]',
    );
  });

  it('previews on 127.0.0.1:5174 with strictPort and the policy without the dev socket (N4)', () => {
    const { preview } = roomViteConfig({ command: 'serve', mode: 'production' });

    expect(preview?.host).toBe('127.0.0.1');
    expect(preview?.port).toBe(5174);
    expect(preview?.strictPort).toBe(true);
    expect(preview?.headers).toEqual(roomSecurityHeaders('http://127.0.0.1:5173'));
    expect(preview?.headers?.['Content-Security-Policy']).toBe(roomCsp({ appOrigin: 'http://127.0.0.1:5173' }));
    expect(preview?.headers?.['X-Robots-Tag']).toBe(robotsDirective);
    expect(JSON.stringify(preview?.headers)).not.toContain('ws://');
  });

  it("allows only E4's documented exceptions, which Zoom's SDK needs", () => {
    const policy = roomCsp({ appOrigin: 'http://127.0.0.1:5173' });
    const exceptions = policy.split('; ').flatMap((directive) => {
      const [name = '', ...sources] = directive.split(' ');
      return sources
        .filter((source) => source.startsWith("'unsafe-") || source.includes('*') || source === 'https:')
        .map((source) => `${name} ${source}`);
    });

    expect(exceptions.sort()).toEqual(
      [
        "style-src 'unsafe-inline'",
        'style-src https://*.zoom.us',
        "script-src 'unsafe-inline'",
        "script-src 'unsafe-eval'",
        'script-src https://*.zoom.us',
        'connect-src https://*.zoom.us',
        'connect-src wss://*.zoom.us',
        'connect-src https://*.zoom.com',
        'connect-src wss://*.zoom.com',
        'connect-src https://*.zoom.com.cn',
        'connect-src wss://*.zoom.com.cn',
        'img-src https:',
        'media-src https:',
        'font-src https:',
      ].sort(),
    );
  });

  it('builds both pages and runs the guard', () => {
    const config = roomViteConfig({ command: 'build', mode: 'production' });
    const pluginNames = (config.plugins ?? []).flatMap((plugin) =>
      plugin !== null && typeof plugin === 'object' && 'name' in plugin ? [plugin.name] : [],
    );

    expect(config.build?.rolldownOptions?.input).toEqual({
      index: join(roomDir, 'index.html'),
      left: join(roomDir, 'left.html'),
    });
    expect(pluginNames).toContain('oglab-room-env-guard');
    expect(pluginNames).toContain('oglab-room-hosting-headers');
  });
});
