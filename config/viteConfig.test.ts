import { afterEach, describe, expect, it, vi } from 'vitest';

import { appViteConfig } from '../vite.config';

function cspOf(config: ReturnType<typeof appViteConfig>): string {
  const header = config.server?.headers?.['Content-Security-Policy'];
  return typeof header === 'string' ? header : '';
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('the app Vite config', () => {
  it('serves the app on 127.0.0.1:5173 with strictPort, so a taken port fails', () => {
    const { server } = appViteConfig({ command: 'serve', mode: 'test' });

    expect(server?.host).toBe('127.0.0.1');
    expect(server?.port).toBe(5173);
    expect(server?.strictPort).toBe(true);
  });

  it('frames only the room dev server when no origin is set, and nothing frames the app', () => {
    expect(cspOf(appViteConfig({ command: 'serve', mode: 'test' }))).toBe(
      "frame-src http://127.0.0.1:5174; frame-ancestors 'none'",
    );
  });

  it('builds the header from the checked VITE_LIVE_ROOM_ORIGIN', () => {
    vi.stubEnv('VITE_LIVE_ROOM_ORIGIN', 'http://[::1]:5174');

    expect(cspOf(appViteConfig({ command: 'serve', mode: 'test' }))).toContain('frame-src http://[::1]:5174;');
  });

  it('fails before any header exists on an origin that breaks the rule', () => {
    vi.stubEnv('VITE_LIVE_ROOM_ORIGIN', 'https://room.oglab.example');

    expect(() => appViteConfig({ command: 'serve', mode: 'test' })).toThrow(
      'VITE_LIVE_ROOM_ORIGIN must point at 127.0.0.1 or [::1]',
    );
  });

  it('sends /academy to the backend dev server when MSW lets a request through', () => {
    expect(appViteConfig({ command: 'serve', mode: 'test' }).server?.proxy).toEqual({
      '/academy': 'http://127.0.0.1:3000',
    });
  });

  it('runs the public environment guard', () => {
    const config = appViteConfig({ command: 'build', mode: 'production' });
    const pluginNames = (config.plugins ?? []).flatMap((plugin) =>
      plugin !== null && typeof plugin === 'object' && 'name' in plugin ? [plugin.name] : [],
    );

    expect(pluginNames).toContain('oglab-public-env-guard');
  });
});
