import { HttpResponse, delay, http } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { server } from '../test/server';
import { HttpError, NetworkError, NoSessionError, TimeoutError, getJson, postJson } from './http';
import { type SessionLink, connectSession } from './session';

const path = '/test/resource';
const token = 'current-access-token';
const keepBody = (data: unknown) => data;

function openSignal(): AbortSignal {
  return new AbortController().signal;
}

function neverAnswer() {
  return http.get(path, async () => {
    await delay('infinite');
  });
}

function connectLink(getAccessToken: SessionLink['getAccessToken'] = () => Promise.resolve(token)) {
  const link = { getAccessToken: vi.fn(getAccessToken), reportUnauthorized: vi.fn() };
  connectSession(link);
  return link;
}

beforeEach(() => {
  connectLink();
});

describe('getJson', () => {
  it('returns the parsed body of a 2xx response', async () => {
    server.use(http.get(path, () => HttpResponse.json({ ok: true })));

    await expect(getJson(path, keepBody, openSignal())).resolves.toEqual({ ok: true });
  });

  it('sends the current access token as a Bearer header', async () => {
    server.use(
      http.get(path, ({ request }) =>
        HttpResponse.json({ authorization: request.headers.get('Authorization') }),
      ),
    );

    await expect(getJson(path, keepBody, openSignal())).resolves.toEqual({
      authorization: `Bearer ${token}`,
    });
  });

  it.each([
    ['the session has no token', () => connectLink(() => Promise.resolve(null))],
    [
      'no session is connected',
      () => {
        connectSession(null);
      },
    ],
  ])('throws NoSessionError and sends nothing when %s', async (_case, arrange) => {
    let requests = 0;
    server.use(
      http.get(path, () => {
        requests += 1;
        return HttpResponse.json({ ok: true });
      }),
    );
    arrange();

    await expect(getJson(path, keepBody, openSignal())).rejects.toBeInstanceOf(NoSessionError);
    expect(requests).toBe(0);
  });

  it('reports a 401 with the token it carried and throws HttpError', async () => {
    const link = connectLink();
    server.use(
      http.get(path, () => HttpResponse.json({ error: 'Missing or invalid access token.' }, { status: 401 })),
    );

    const failure = getJson(path, keepBody, openSignal());

    await expect(failure).rejects.toBeInstanceOf(HttpError);
    await expect(failure).rejects.toMatchObject({ status: 401 });
    expect(link.reportUnauthorized).toHaveBeenCalledExactlyOnceWith(token);
  });

  it('throws before fetch, without asking for the token, for another origin', async () => {
    const link = connectLink();
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    await expect(getJson('https://evil.example/academy/courses', keepBody, openSignal())).rejects.toThrow(
      /not the API origin/,
    );
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(link.getAccessToken).not.toHaveBeenCalled();
  });

  it('throws HttpError with the status of a non-2xx response', async () => {
    server.use(http.get(path, () => HttpResponse.json({ error: 'Down' }, { status: 503 })));

    const failure = getJson(path, keepBody, openSignal());

    await expect(failure).rejects.toBeInstanceOf(HttpError);
    await expect(failure).rejects.toMatchObject({ status: 503 });
  });

  it('throws NetworkError when the request gets no response', async () => {
    server.use(http.get(path, () => HttpResponse.error()));

    await expect(getJson(path, keepBody, openSignal())).rejects.toBeInstanceOf(NetworkError);
  });

  it('passes on the NetworkError of a token that cannot be refreshed now', async () => {
    connectLink(() => Promise.reject(new NetworkError('refresh failed')));

    await expect(getJson(path, keepBody, openSignal())).rejects.toBeInstanceOf(NetworkError);
  });

  it('throws TimeoutError when the server does not answer in time', async () => {
    server.use(neverAnswer());

    await expect(getJson(path, keepBody, openSignal(), 20)).rejects.toBeInstanceOf(TimeoutError);
  });

  it('throws TimeoutError when the token never comes, as with a hanging refresh', async () => {
    connectLink(() => new Promise<string | null>(() => undefined));

    await expect(getJson(path, keepBody, openSignal(), 20)).rejects.toBeInstanceOf(TimeoutError);
  });

  it("passes the caller's cancellation on unchanged", async () => {
    server.use(neverAnswer());
    const controller = new AbortController();
    const request = getJson(path, keepBody, controller.signal, 5_000);

    controller.abort(new DOMException('Cancelled', 'AbortError'));

    await expect(request).rejects.toMatchObject({ name: 'AbortError' });
  });

  it("passes the caller's cancellation on unchanged while waiting for the token", async () => {
    connectLink(() => new Promise<string | null>(() => undefined));
    const controller = new AbortController();
    const request = getJson(path, keepBody, controller.signal, 5_000);

    controller.abort(new DOMException('Cancelled', 'AbortError'));

    await expect(request).rejects.toMatchObject({ name: 'AbortError' });
  });
});

describe('postJson', () => {
  it('POSTs with no body and the Bearer header, and returns the parsed body', async () => {
    const seen: { method: string; authorization: string | null; body: string }[] = [];
    server.use(
      http.post(path, async ({ request }) => {
        seen.push({
          method: request.method,
          authorization: request.headers.get('Authorization'),
          body: await request.text(),
        });
        return HttpResponse.json({ ok: true });
      }),
    );

    await expect(postJson(path, keepBody, openSignal())).resolves.toEqual({ ok: true });
    expect(seen).toEqual([{ method: 'POST', authorization: `Bearer ${token}`, body: '' }]);
  });

  it('validates the body with parse, so an off-contract body throws', async () => {
    server.use(http.post(path, () => HttpResponse.json({ unexpected: true })));
    const parse = () => {
      throw new Error('off contract');
    };

    await expect(postJson(path, parse, openSignal())).rejects.toThrow('off contract');
  });

  it('reports a 401 with the token it carried and throws HttpError', async () => {
    const link = connectLink();
    server.use(
      http.post(path, () => HttpResponse.json({ error: 'Missing or invalid access token.' }, { status: 401 })),
    );

    await expect(postJson(path, keepBody, openSignal())).rejects.toMatchObject({ name: 'HttpError', status: 401 });
    expect(link.reportUnauthorized).toHaveBeenCalledExactlyOnceWith(token);
  });

  it('throws HttpError with the status of a non-2xx response, once, with no retry', async () => {
    let requests = 0;
    server.use(
      http.post(path, () => {
        requests += 1;
        return HttpResponse.json({ error: 'Down' }, { status: 503 });
      }),
    );

    await expect(postJson(path, keepBody, openSignal())).rejects.toMatchObject({ name: 'HttpError', status: 503 });
    expect(requests).toBe(1);
  });

  it('throws before fetch, without asking for the token, for another origin', async () => {
    const link = connectLink();
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    await expect(postJson('https://evil.example/academy/live-classes/x/join', keepBody, openSignal())).rejects.toThrow(
      /not the API origin/,
    );
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(link.getAccessToken).not.toHaveBeenCalled();
  });

  it('throws NoSessionError and sends nothing without a token', async () => {
    connectLink(() => Promise.resolve(null));
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    await expect(postJson(path, keepBody, openSignal())).rejects.toBeInstanceOf(NoSessionError);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('throws NetworkError when the request gets no response', async () => {
    server.use(http.post(path, () => HttpResponse.error()));

    await expect(postJson(path, keepBody, openSignal())).rejects.toBeInstanceOf(NetworkError);
  });

  it('throws TimeoutError after its own timeout', async () => {
    server.use(
      http.post(path, async () => {
        await delay('infinite');
      }),
    );

    await expect(postJson(path, keepBody, openSignal(), 20)).rejects.toBeInstanceOf(TimeoutError);
  });

  it("passes the caller's cancellation on unchanged", async () => {
    server.use(
      http.post(path, async () => {
        await delay('infinite');
      }),
    );
    const controller = new AbortController();
    const request = postJson(path, keepBody, controller.signal, 5_000);

    controller.abort(new DOMException('Cancelled', 'AbortError'));

    await expect(request).rejects.toMatchObject({ name: 'AbortError' });
  });
});
