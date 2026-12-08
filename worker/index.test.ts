import { describe, expect, it } from 'vitest';

import { fixedSecurityHeaders, strictTransportSecurity } from '../config/baseHeaders.ts';
import worker, { type Env, type FetchBinding, apiResponseCsp, handleRequest, isApiPath } from './index.ts';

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
  it.each(['/session', '/session/refresh', '/admin', '/admin/accounts/1', '/academy', '/academy/courses'])(
    'counts %s as og-lab-be’s',
    (path) => {
      expect(isApiPath(path)).toBe(true);
    },
  );

  it.each(['/', '/entrar', '/gestao', '/sessions', '/administracao', '/academia', '/assets/index.js', '/x/session'])(
    'leaves %s to the app',
    (path) => {
      expect(isApiPath(path)).toBe(false);
    },
  );
});

describe('the hosting Worker', () => {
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

  it('answers 404 for any other path when there is no assets binding', async () => {
    const api = recordingBinding();

    const response = await worker.fetch(new Request(`${origin}/entrar`), betaEnv(api.binding));

    expect(response.status).toBe(404);
    expect(api.received).toHaveLength(0);
  });
});
