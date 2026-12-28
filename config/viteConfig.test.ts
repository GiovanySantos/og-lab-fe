import { afterEach, describe, expect, it, vi } from 'vitest';

import { apiProxyKey, appViteConfig, devApiTarget, inlineLimit } from '../vite.config';
import { devServerHeaders, securityHeaders } from './securityHeaders';

function cspOf(headers: Readonly<Record<string, unknown>> | undefined): string {
  const header = headers?.['Content-Security-Policy'];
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

  it('previews on the same origin with strictPort, sending the whole CSP of E4 (N4, criterion 37)', () => {
    const { preview } = appViteConfig({ command: 'serve', mode: 'production' });

    expect(preview?.host).toBe('127.0.0.1');
    expect(preview?.port).toBe(5173);
    expect(preview?.strictPort).toBe(true);
    expect(preview?.headers).toEqual(securityHeaders('http://127.0.0.1:5174'));
    // Unset, so preview inherits the dev server's proxy.
    expect(preview?.proxy).toBeUndefined();
  });

  it('keeps only the two CSP directives on the dev server, where React Refresh runs inline, and frames Turnstile', () => {
    const { server } = appViteConfig({ command: 'serve', mode: 'test' });

    expect(server?.headers).toEqual(devServerHeaders('http://127.0.0.1:5174'));
    expect(cspOf(server?.headers)).toBe(
      "frame-src http://127.0.0.1:5174 https://challenges.cloudflare.com; frame-ancestors 'none'",
    );
  });

  it('builds the headers from the checked VITE_LIVE_ROOM_ORIGIN', () => {
    vi.stubEnv('VITE_LIVE_ROOM_ORIGIN', 'http://[::1]:5174');
    const config = appViteConfig({ command: 'serve', mode: 'test' });

    expect(cspOf(config.server?.headers)).toContain('frame-src http://[::1]:5174 https://challenges.cloudflare.com;');
    expect(cspOf(config.preview?.headers)).toContain('frame-src http://[::1]:5174;');
  });

  it('fails before any header exists on an origin that breaks the rule', () => {
    vi.stubEnv('VITE_LIVE_ROOM_ORIGIN', 'https://room.oglab.example');

    expect(() => appViteConfig({ command: 'serve', mode: 'test' })).toThrow(
      'VITE_LIVE_ROOM_ORIGIN must point at 127.0.0.1 or [::1]',
    );
  });

  it('sends /session, /admin, /academy, /profile, /home, /diaries, /discussions, /community and /partners to og-lab-be by one key, as sent, with no X-Forwarded-*', () => {
    expect(appViteConfig({ command: 'serve', mode: 'be' }).server?.proxy).toEqual({
      [apiProxyKey]: { target: devApiTarget, changeOrigin: false, xfwd: false, ws: true },
    });
    expect(devApiTarget).toBe('http://127.0.0.1:3000');
  });

  it.each(['/session', '/session/refresh', '/session?x=1', '/admin/roles?x=1', '/admin', '/academy/live-classes', '/profile', '/profile/identity', '/home/notices', '/home/rules?x=1', '/diaries', '/diaries/pinned', '/diaries?scope=mine', '/discussions', '/discussions/forums', '/discussions?forum=x', '/community', '/community/tabs/boteco/messages?before=p50', '/partners', '/partners/overview', '/partners/reviews/1?x=1', '/voice/channels', '/voice/socket?channel=boteco&ticket=x', '/library', '/library/texts', '/library/texts/1/chapters?x=1'])(
    'proxies %s',
    (path) => {
      expect(new RegExp(apiProxyKey).test(path)).toBe(true);
    },
  );

  it.each(['/sessions', '/gestao', '/gestao/pessoas', '/administracao', '/academia', '/entrar', '/trocar-senha', '/perfil', '/homes', '/profiles', '/diarios', '/diarios/1', '/diariesx', '/discussoes', '/discussoes/1', '/discussionsx', '/comunidade', '/comunidade/boteco', '/communityx', '/parceiros', '/parceiros/meu-espaco/1', '/partnersx', '/canais', '/canais/boteco', '/voicex', '/biblioteca', '/biblioteca/1/ler', '/libraryx', '/'])(
    'leaves %s to the app',
    (path) => {
      expect(new RegExp(apiProxyKey).test(path)).toBe(false);
    },
  );

  it('never inlines a font as a data: URL, and leaves other assets to the default', () => {
    expect(appViteConfig({ command: 'build', mode: 'production' }).build?.assetsInlineLimit).toBe(inlineLimit);
    expect(inlineLimit('/x/inter-latin-wght-normal.woff2')).toBe(false);
    expect(inlineLimit('/x/font.ttf')).toBe(false);
    expect(inlineLimit('/x/logo.svg')).toBeUndefined();
  });

  it('runs the public environment guard', () => {
    const config = appViteConfig({ command: 'build', mode: 'production' });
    const pluginNames = (config.plugins ?? []).flatMap((plugin) =>
      plugin !== null && typeof plugin === 'object' && 'name' in plugin ? [plugin.name] : [],
    );

    expect(pluginNames).toContain('oglab-public-env-guard');
    expect(pluginNames).toContain('oglab-hosting-headers');
  });
});
