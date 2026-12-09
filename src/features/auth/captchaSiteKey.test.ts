import { HttpResponse, http } from 'msw';
import { describe, expect, it } from 'vitest';

import { captchaConfigPath } from '../../lib/turnstile';
import { turnstileTestSiteKeys } from '../../mocks/captchaHandlers';
import { server } from '../../test/server';
import { fetchCaptchaSiteKey } from './captchaSiteKey';

describe('fetchCaptchaSiteKey', () => {
  it('reads the site key the hosting Worker serves', async () => {
    await expect(fetchCaptchaSiteKey(new AbortController().signal)).resolves.toBe(turnstileTestSiteKeys.pass);
  });

  it.each([
    ['a 503', () => new HttpResponse(null, { status: 503 })],
    ['an extra key', () => HttpResponse.json({ siteKey: turnstileTestSiteKeys.pass, secret: 'x' })],
    ['a key with a quote', () => HttpResponse.json({ siteKey: '0x4"AAA' })],
    ['the SPA’s index.html', () => new HttpResponse('<!doctype html>', { headers: { 'Content-Type': 'text/html' } })],
  ])('rejects %s', async (_case, answer) => {
    server.use(http.get(captchaConfigPath, answer));

    await expect(fetchCaptchaSiteKey(new AbortController().signal)).rejects.toThrow();
  });

  it('stops when the page is left', async () => {
    const controller = new AbortController();
    server.use(http.get(captchaConfigPath, () => new Promise<Response>(() => undefined)));

    const fetching = fetchCaptchaSiteKey(controller.signal);
    controller.abort(new Error('left'));

    await expect(fetching).rejects.toThrow('left');
  });

  it('gives up after its timeout', async () => {
    server.use(http.get(captchaConfigPath, () => new Promise<Response>(() => undefined)));

    await expect(fetchCaptchaSiteKey(new AbortController().signal, 10)).rejects.toThrow('no response after 10 ms');
  });
});
