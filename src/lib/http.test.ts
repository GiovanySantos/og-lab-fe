import { HttpResponse, delay, http } from 'msw';
import { describe, expect, it } from 'vitest';

import { server } from '../test/server';
import { HttpError, NetworkError, TimeoutError, getJson } from './http';

const path = '/test/resource';
const keepBody = (data: unknown) => data;

function openSignal(): AbortSignal {
  return new AbortController().signal;
}

function neverAnswer() {
  return http.get(path, async () => {
    await delay('infinite');
  });
}

describe('getJson', () => {
  it('returns the parsed body of a 2xx response', async () => {
    server.use(http.get(path, () => HttpResponse.json({ ok: true })));

    await expect(getJson(path, keepBody, openSignal())).resolves.toEqual({ ok: true });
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

  it('throws TimeoutError when the server does not answer in time', async () => {
    server.use(neverAnswer());

    await expect(getJson(path, keepBody, openSignal(), 20)).rejects.toBeInstanceOf(TimeoutError);
  });

  it("passes the caller's cancellation on unchanged", async () => {
    server.use(neverAnswer());
    const controller = new AbortController();
    const request = getJson(path, keepBody, controller.signal, 5_000);

    controller.abort(new DOMException('Cancelled', 'AbortError'));

    await expect(request).rejects.toMatchObject({ name: 'AbortError' });
  });
});
