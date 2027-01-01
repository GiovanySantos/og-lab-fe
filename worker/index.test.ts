import { describe, expect, it } from 'vitest';

import { fixedSecurityHeaders, strictTransportSecurity } from '../config/baseHeaders.ts';
import { hostingHeadersFile, immutableAssetsCacheControl, securityHeaders } from '../config/securityHeaders.ts';
import worker, {
  type Env,
  type FetchBinding,
  apiResponseCsp,
  droppedAddressHeaders,
  droppedPublicRequestHeaders,
  handleRequest,
  isApiPath,
  isPublicDiariesPath,
} from './index.ts';
import { legalConfigPath } from '../src/lib/legalConfig.ts';
import { betaConfigPath } from '../src/lib/betaConfig.ts';
import { captchaConfigPath } from '../src/lib/turnstile.ts';

const origin = 'https://beta.oglab.app.br';

/** A binding that records what it received and answers with `answer`. */
function recordingBinding(answer: () => Response | Promise<Response> = () => new Response('{}', { status: 200 })) {
  const received: Request[] = [];
  const binding: FetchBinding = {
    fetch: async (request) => {
      received.push(request);
      return answer();
    },
  };
  return { binding, received };
}

function betaEnv(api: FetchBinding, extra: Partial<Env> = {}): Env {
  return { API: api, ENV_ID: 'beta', ...extra };
}

function onlyRequest(received: readonly Request[]): Request {
  expect(received).toHaveLength(1);
  const [request] = received;
  if (request === undefined) {
    throw new Error('No request reached the binding');
  }
  return request;
}

function expectSecurityHeaders(response: Response) {
  for (const [name, value] of Object.entries(fixedSecurityHeaders)) {
    expect(response.headers.get(name)).toBe(value);
  }
  expect(response.headers.get('Strict-Transport-Security')).toBe(strictTransportSecurity);
  expect(response.headers.get('Content-Security-Policy')).toBe(apiResponseCsp);
}

describe('isApiPath', () => {
  it.each(['/session', '/session/refresh', '/admin', '/admin/accounts/1', '/academy', '/academy/courses', '/profile', '/home/notices', '/diaries/pinned', '/diaries/public', '/diaries/public/1/messages', '/discussions', '/discussions/forums', '/discussions/abc/messages?before=p20', '/community/tabs', '/community/tabs/boteco/read', '/admin/reports', '/partners/overview', '/partners/abc/report', '/access/me', '/telemetry/client-errors', '/media/images/9b2f1c4e-3d5a-4e8b-a1c7-0f6d2e8b4a90'])(
    'counts %s as og-lab-be’s',
    (path) => {
      expect(isApiPath(path)).toBe(true);
    },
  );

  it.each(['/', '/entrar', '/gestao', '/sessions', '/administracao', '/academia', '/assets/index.js', '/x/session', '/public/diaries', '/public/diaries/1', '/diarios', '/acesso', '/accessories', '/telemetria', '/parceiros', '/parceiros/1', '/partnersx'])(
    'leaves %s to the app',
    (path) => {
      expect(isApiPath(path)).toBe(false);
    },
  );
});

describe('isPublicDiariesPath', () => {
  it.each(['/diaries/public', '/diaries/public/', '/diaries/public/1', '/diaries/public/1/messages'])(
    'counts %s as the public diaries API',
    (path) => {
      expect(isPublicDiariesPath(path)).toBe(true);
    },
  );

  it.each(['/diaries', '/diaries/1', '/diaries/publicity', '/diaries/1/public', '/public/diaries', '/admin/reports'])(
    'leaves %s to the member routes',
    (path) => {
      expect(isPublicDiariesPath(path)).toBe(false);
    },
  );
});

describe('the hosting Worker', () => {
  it('forwards the public diaries API without the reader’s cookies or token', async () => {
    const { binding, received } = recordingBinding();

    await handleRequest(
      new Request(`${origin}/diaries/public/1/messages?before=x`, {
        headers: { Cookie: 'oglab_refresh=secret', Authorization: 'Bearer token', 'CF-Connecting-IP': '203.0.113.9' },
      }),
      betaEnv(binding),
    );

    const forwarded = onlyRequest(received);
    for (const name of droppedPublicRequestHeaders) {
      expect(forwarded.headers.has(name)).toBe(false);
    }
    expect(forwarded.url).toBe(`${origin}/diaries/public/1/messages?before=x`);
    expect(forwarded.headers.get('x-env-id')).toBe('beta');
    expect(forwarded.headers.get('X-Forwarded-For')).toBe('203.0.113.9');
  });

  it('keeps the cookies and token on the member diary routes', async () => {
    const { binding, received } = recordingBinding();

    await handleRequest(
      new Request(`${origin}/diaries/1`, { headers: { Cookie: 'a=b', Authorization: 'Bearer token' } }),
      betaEnv(binding),
    );

    const forwarded = onlyRequest(received);
    expect(forwarded.headers.get('Cookie')).toBe('a=b');
    expect(forwarded.headers.get('Authorization')).toBe('Bearer token');
  });

  it('strips any cookie, CORS grant and cache directive og-lab-be sets on a public diaries answer', async () => {
    const { binding } = recordingBinding(() => {
      const headers = new Headers({
        'Content-Type': 'application/json',
        'Cache-Control': 'public, max-age=600',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Credentials': 'true',
        'Access-Control-Expose-Headers': 'Retry-After',
      });
      headers.append('Set-Cookie', 'a=1; Path=/');
      headers.append('Set-Cookie', 'b=2; Path=/');
      return new Response('{"diaries":[],"nextCursor":null}', { status: 200, headers });
    });
    const response = await handleRequest(new Request(`${origin}/diaries/public`), betaEnv(binding));

    expectSecurityHeaders(response);
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(response.headers.getSetCookie()).toEqual([]);
    expect([...response.headers.keys()].filter((name) => name.startsWith('access-control-'))).toEqual([]);
    expect(response.headers.get('Content-Type')).toBe('application/json');
    await expect(response.text()).resolves.toBe('{"diaries":[],"nextCursor":null}');
  });

  it('keeps og-lab-be’s Set-Cookie and Cache-Control on the member diary routes', async () => {
    const { binding } = recordingBinding(
      () => new Response('{}', { status: 200, headers: { 'Set-Cookie': 'a=1', 'Cache-Control': 'private, max-age=5' } }),
    );
    const response = await handleRequest(new Request(`${origin}/diaries`), betaEnv(binding));

    expect(response.headers.getSetCookie()).toEqual(['a=1']);
    expect(response.headers.get('Cache-Control')).toBe('private, max-age=5');
  });

  it('sends the public diaries’ API answers with the crawler directive and no cache, whatever og-lab-be set', async () => {
    const { binding } = recordingBinding(() => new Response('{"diaries":[],"nextCursor":null}', { status: 200 }));
    const response = await worker.fetch(new Request(`${origin}/diaries/public?q=a`), betaEnv(binding));

    expectSecurityHeaders(response);
    expect(response.headers.get('X-Robots-Tag')).toBe('noindex, nofollow, noarchive, nosnippet, noimageindex');
    expect(response.headers.get('Cache-Control')).toBe('no-store');
  });

  it('drops the browser’s x-env-id and sets the environment’s own', async () => {
    const { binding, received } = recordingBinding();

    await handleRequest(new Request(`${origin}/session`, { headers: { 'x-env-id': 'prod' } }), betaEnv(binding));

    expect(onlyRequest(received).headers.get('x-env-id')).toBe('beta');
  });

  it('sets x-env-id to prod in the production environment', async () => {
    const { binding, received } = recordingBinding();

    await handleRequest(new Request(`${origin}/academy/courses`), { API: binding, ENV_ID: 'prod' });

    expect(onlyRequest(received).headers.get('x-env-id')).toBe('prod');
  });

  it('overwrites X-Forwarded-For with CF-Connecting-IP, never appending the client’s value', async () => {
    const { binding, received } = recordingBinding();
    const request = new Request(`${origin}/session`, {
      headers: { 'CF-Connecting-IP': '203.0.113.7', 'X-Forwarded-For': '10.0.0.1, 198.51.100.2' },
    });

    await handleRequest(request, betaEnv(binding));

    expect(onlyRequest(received).headers.get('X-Forwarded-For')).toBe('203.0.113.7');
  });

  it('drops every other address header the client sent, and keeps CF-Connecting-IP', async () => {
    const { binding, received } = recordingBinding();
    const request = new Request(`${origin}/session`, {
      headers: {
        'CF-Connecting-IP': '203.0.113.7',
        Forwarded: 'for=10.0.0.1',
        'X-Real-IP': '10.0.0.2',
        'True-Client-IP': '10.0.0.3',
        'X-Client-IP': '10.0.0.4',
      },
    });

    await handleRequest(request, betaEnv(binding));

    const forwarded = onlyRequest(received);
    expect(droppedAddressHeaders).toEqual(['Forwarded', 'X-Real-IP', 'True-Client-IP', 'X-Client-IP']);
    for (const name of droppedAddressHeaders) {
      expect(forwarded.headers.has(name)).toBe(false);
    }
    expect(forwarded.headers.get('CF-Connecting-IP')).toBe('203.0.113.7');
    expect(forwarded.headers.get('X-Forwarded-For')).toBe('203.0.113.7');
  });

  it('drops a client X-Forwarded-For when Cloudflare gave no address', async () => {
    const { binding, received } = recordingBinding();

    await handleRequest(new Request(`${origin}/session`, { headers: { 'X-Forwarded-For': '10.0.0.1' } }), betaEnv(binding));

    expect(onlyRequest(received).headers.has('X-Forwarded-For')).toBe(false);
  });

  it('keeps the method, path, query, body, Origin and cookies, and passes redirects back', async () => {
    const { binding, received } = recordingBinding();
    const body = JSON.stringify({ email: 'ana.souza@example.com', password: 'senha', remember: true });
    const request = new Request(`${origin}/session?x=1&y=2`, {
      method: 'POST',
      body,
      headers: {
        'Content-Type': 'application/json',
        Origin: origin,
        Cookie: 'oglab_refresh=abc; other=1',
        'Sec-Fetch-Site': 'same-origin',
      },
    });

    await handleRequest(request, betaEnv(binding));

    const forwarded = onlyRequest(received);
    expect(forwarded.method).toBe('POST');
    expect(forwarded.url).toBe(`${origin}/session?x=1&y=2`);
    expect(await forwarded.text()).toBe(body);
    expect(forwarded.headers.get('Origin')).toBe(origin);
    expect(forwarded.headers.get('Cookie')).toBe('oglab_refresh=abc; other=1');
    expect(forwarded.headers.get('Content-Type')).toBe('application/json');
    expect(forwarded.headers.get('Sec-Fetch-Site')).toBe('same-origin');
    expect(forwarded.redirect).toBe('manual');
  });

  it('returns og-lab-be’s status, body and every Set-Cookie, with the security headers', async () => {
    const { binding } = recordingBinding(
      () =>
        new Response('{"ok":true}', {
          status: 201,
          headers: [
            ['Content-Type', 'application/json'],
            ['Set-Cookie', 'oglab_refresh=abc; Path=/session; HttpOnly; Secure; SameSite=Strict'],
            ['Set-Cookie', 'oglab_csrf=def; Path=/; Secure; SameSite=Strict'],
            ['X-Frame-Options', 'SAMEORIGIN'],
          ],
        }),
    );

    const response = await handleRequest(new Request(`${origin}/session`, { method: 'POST', body: '{}' }), betaEnv(binding));

    expect(response.status).toBe(201);
    expect(await response.text()).toBe('{"ok":true}');
    expect(response.headers.get('Content-Type')).toBe('application/json');
    expect(response.headers.getSetCookie()).toEqual([
      'oglab_refresh=abc; Path=/session; HttpOnly; Secure; SameSite=Strict',
      'oglab_csrf=def; Path=/; Secure; SameSite=Strict',
    ]);
    expectSecurityHeaders(response);
  });

  it('sends the isolation headers and the Permissions-Policy on og-lab-be’s answers', async () => {
    const response = await handleRequest(new Request(`${origin}/admin/roles`), betaEnv(recordingBinding().binding));

    expect(response.headers.get('Cross-Origin-Opener-Policy')).toBe('same-origin');
    expect(response.headers.get('Cross-Origin-Resource-Policy')).toBe('same-origin');
    expect(response.headers.get('Permissions-Policy')).toBe(
      'camera=(self), microphone=(self), geolocation=(), display-capture=(self), payment=(), usb=()',
    );
    expect(response.headers.has('Cross-Origin-Embedder-Policy')).toBe(false);
  });

  it('hands the voice room’s 101 back untouched, so the socket reaches the browser', async () => {
    const upgrade = new Response(null, { status: 200 });

    // Node's Response refuses a 101; the Workers runtime makes one for a WebSocket.
    Object.defineProperty(upgrade, 'status', { value: 101 });

    const { binding, received } = recordingBinding(() => upgrade);
    const request = new Request(`${origin}/voice/socket?channel=boteco&ticket=x`, { headers: { Upgrade: 'websocket' } });
    const response = await handleRequest(request, betaEnv(binding));

    expect(response).toBe(upgrade);
    expect(onlyRequest(received).headers.get('Upgrade')).toBe('websocket');
    expect(onlyRequest(received).headers.get('x-env-id')).toBe('beta');
  });

  it('adds Cache-Control: no-store when og-lab-be sets none', async () => {
    const response = await handleRequest(new Request(`${origin}/admin/roles`), betaEnv(recordingBinding().binding));

    expect(response.headers.get('Cache-Control')).toBe('no-store');
  });

  it('keeps og-lab-be’s Cache-Control outside /session', async () => {
    const { binding } = recordingBinding(
      () => new Response('{}', { headers: { 'Cache-Control': 'private, max-age=60' } }),
    );

    const response = await handleRequest(new Request(`${origin}/academy/courses`), betaEnv(binding));

    expect(response.headers.get('Cache-Control')).toBe('private, max-age=60');
  });

  it.each(['/session', '/session/refresh'])('always sends Cache-Control: no-store on %s', async (path) => {
    const { binding } = recordingBinding(
      () => new Response('{}', { headers: { 'Cache-Control': 'public, max-age=600' } }),
    );

    const response = await handleRequest(new Request(`${origin}${path}`, { method: 'POST' }), betaEnv(binding));

    expect(response.headers.get('Cache-Control')).toBe('no-store');
  });

  it.each<[string, Env]>([
    ['the API binding is missing', { ENV_ID: 'beta' }],
    ['ENV_ID is missing', { API: recordingBinding().binding }],
    ['ENV_ID is not an environment og-lab-be knows', { API: recordingBinding().binding, ENV_ID: 'staging' }],
  ])('fails closed with a bare 502 when %s', async (_case, env) => {
    const response = await handleRequest(new Request(`${origin}/session`), env);

    expect(response.status).toBe(502);
    expect(await response.text()).toBe('');
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expectSecurityHeaders(response);
  });

  it('fails closed with a bare 502 when the binding throws', async () => {
    const { binding } = recordingBinding(() => Promise.reject(new Error('oglab-api internal detail')));

    const response = await handleRequest(new Request(`${origin}/admin/accounts`), betaEnv(binding));

    expect(response.status).toBe(502);
    expect(await response.text()).toBe('');
  });

  it('hands any other path to the static assets, never to og-lab-be', async () => {
    const api = recordingBinding();
    const assets = recordingBinding(() => new Response('<!doctype html>', { status: 200 }));

    const response = await handleRequest(new Request(`${origin}/sessions`), betaEnv(api.binding, { ASSETS: assets.binding }));

    expect(api.received).toHaveLength(0);
    expect(onlyRequest(assets.received).url).toBe(`${origin}/sessions`);
    expect(await response.text()).toBe('<!doctype html>');
  });

  it('gives a static answer the headers of dist/_headers, with the full app CSP', async () => {
    const assets = recordingBinding(
      () => new Response('<!doctype html>', { headers: { 'Content-Security-Policy': "default-src *" } }),
    );

    const response = await handleRequest(
      new Request(`${origin}/entrar`),
      betaEnv(recordingBinding().binding, { ASSETS: assets.binding }),
    );

    for (const [name, value] of Object.entries(securityHeaders(null))) {
      expect(response.headers.get(name)).toBe(value);
    }
    expect(response.headers.get('Content-Security-Policy')).toContain("require-trusted-types-for 'script'");
    expect(response.headers.get('Content-Security-Policy')).not.toBe(apiResponseCsp);
    expect(response.headers.get('Strict-Transport-Security')).toBe(strictTransportSecurity);
    expect(response.headers.has('Cache-Control')).toBe(false);
    // Every header of the file's `/*` block, by name.
    const fileNames = [...hostingHeadersFile(null).matchAll(/^ {2}([\w-]+):/gm)].map(([, name]) => name);
    for (const name of fileNames.filter((name) => name !== 'Cache-Control')) {
      expect(response.headers.has(name ?? '')).toBe(true);
    }
  });

  it('caches a static file under /assets/ for good, as dist/_headers does', async () => {
    const assets = recordingBinding(() => new Response('console.log(1)'));

    const response = await handleRequest(
      new Request(`${origin}/assets/index-abc.js`),
      betaEnv(recordingBinding().binding, { ASSETS: assets.binding }),
    );

    expect(response.headers.get('Cache-Control')).toBe(immutableAssetsCacheControl);
  });

  it('passes an existing hashed file through without the browser’s conditional headers', async () => {
    const assets = recordingBinding(() => new Response('console.log(1)', { headers: { 'Content-Type': 'text/javascript' } }));
    const request = new Request(`${origin}/assets/index-abc.js`, {
      headers: { 'If-None-Match': '"index-html-etag"', 'If-Modified-Since': 'Wed, 01 Dec 2026 00:00:00 GMT' },
    });

    const response = await handleRequest(request, betaEnv(recordingBinding().binding, { ASSETS: assets.binding }));

    const forwarded = onlyRequest(assets.received);
    expect(forwarded.headers.has('If-None-Match')).toBe(false);
    expect(forwarded.headers.has('If-Modified-Since')).toBe(false);
    expect(response.status).toBe(200);
    expect(await response.text()).toBe('console.log(1)');
    expect(response.headers.get('Cache-Control')).toBe(immutableAssetsCacheControl);
  });

  it.each([
    ['the SPA’s index.html', () => new Response('<!doctype html>', { headers: { 'Content-Type': 'text/html; charset=utf-8' } })],
    ['the SPA’s index.html, typed in capitals', () => new Response('<!doctype html>', { headers: { 'Content-Type': 'Text/HTML' } })],
    ['a 404', () => new Response(null, { status: 404 })],
  ])('answers a missing hashed file with a bare 404 that no cache keeps, when the assets give %s', async (_case, answer) => {
    const api = recordingBinding();
    const assets = recordingBinding(answer);

    const response = await handleRequest(
      new Request(`${origin}/assets/does-not-exist.js`),
      betaEnv(api.binding, { ASSETS: assets.binding }),
    );

    expect(response.status).toBe(404);
    expect(await response.text()).toBe('');
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(response.headers.get('Content-Type')).toBeNull();
    expectSecurityHeaders(response);
    expect(api.received).toHaveLength(0);
  });

  it('answers 404 under /assets/ when there is no assets binding', async () => {
    const response = await handleRequest(new Request(`${origin}/assets/index-abc.js`), betaEnv(recordingBinding().binding));

    expect(response.status).toBe(404);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
  });

  it('serves the environment’s Turnstile site key, never cached, and never asks og-lab-be', async () => {
    const api = recordingBinding();

    const response = await handleRequest(
      new Request(`${origin}${captchaConfigPath}`),
      betaEnv(api.binding, { TURNSTILE_SITE_KEY: ' 0x4AAAAAAAexample_Key-1 ' }),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ siteKey: '0x4AAAAAAAexample_Key-1' });
    expect(response.headers.get('Content-Type')).toBe('application/json');
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expectSecurityHeaders(response);
    expect(api.received).toHaveLength(0);
  });

  it.each<[string, string | undefined]>([
    ['no key is set', undefined],
    ['the key is empty', ''],
    ['the key could break out of the JSON or a header', '0x4AAA"; script'],
  ])('answers a bare 503 for the site key when %s', async (_case, key) => {
    const env = key === undefined ? betaEnv(recordingBinding().binding) : betaEnv(recordingBinding().binding, { TURNSTILE_SITE_KEY: key });

    const response = await handleRequest(new Request(`${origin}${captchaConfigPath}`), env);

    expect(response.status).toBe(503);
    expect(await response.text()).toBe('');
    expect(response.headers.get('Cache-Control')).toBe('no-store');
  });

  it('refuses anything but GET and HEAD for the site key', async () => {
    const response = await handleRequest(
      new Request(`${origin}${captchaConfigPath}`, { method: 'POST', body: '{}' }),
      betaEnv(recordingBinding().binding, { TURNSTILE_SITE_KEY: '1x00000000000000000000AA' }),
    );

    expect(response.status).toBe(405);
  });

  it('serves who operates the installation, never cached, and never asks og-lab-be', async () => {
    const api = recordingBinding();

    const response = await handleRequest(
      new Request(`${origin}${legalConfigPath}`),
      betaEnv(api.binding, {
        LEGAL_CONTROLLER_NAME: ' OG Lab Ltda. ',
        LEGAL_CONTROLLER_DOCUMENT: '00.000.000/0001-00',
        LEGAL_PRIVACY_EMAIL: 'privacidade@example.com',
        LEGAL_DPO_NAME: '',
      }),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      controller: {
        name: 'OG Lab Ltda.',
        document: '00.000.000/0001-00',
        address: null,
        dpoName: null,
        privacyEmail: 'privacidade@example.com',
      },
    });
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expectSecurityHeaders(response);
    expect(api.received).toHaveLength(0);
  });

  it('refuses anything but GET and HEAD for the operator', async () => {
    const response = await handleRequest(
      new Request(`${origin}${legalConfigPath}`, { method: 'POST', body: '{}' }),
      betaEnv(recordingBinding().binding),
    );

    expect(response.status).toBe(405);
  });

  it('says the closed beta is on unless CLOSED_BETA reads off, never cached, and never asks og-lab-be', async () => {
    const api = recordingBinding();
    const read = async (value: string | undefined) => {
      const response = await handleRequest(
        new Request(`${origin}${betaConfigPath}`),
        betaEnv(api.binding, value === undefined ? {} : { CLOSED_BETA: value }),
      );
      expect(response.status).toBe(200);
      expect(response.headers.get('Cache-Control')).toBe('no-store');
      expectSecurityHeaders(response);
      const data: unknown = await response.json();
      return data;
    };

    await expect(read(undefined)).resolves.toEqual({ closedBeta: true });
    await expect(read('on')).resolves.toEqual({ closedBeta: true });
    await expect(read(' OFF ')).resolves.toEqual({ closedBeta: false });
    expect(api.received).toHaveLength(0);
  });

  it('refuses anything but GET and HEAD for the closed beta', async () => {
    const response = await handleRequest(
      new Request(`${origin}${betaConfigPath}`, { method: 'POST', body: '{}' }),
      betaEnv(recordingBinding().binding),
    );

    expect(response.status).toBe(405);
  });

  it('answers 404 for any other path when there is no assets binding', async () => {
    const api = recordingBinding();

    const response = await worker.fetch(new Request(`${origin}/entrar`), betaEnv(api.binding));

    expect(response.status).toBe(404);
    expect(api.received).toHaveLength(0);
  });
});
