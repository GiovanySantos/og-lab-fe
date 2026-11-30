import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it, vi } from 'vitest';

import { roomViteConfig } from '../vite.config';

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
  });
});
