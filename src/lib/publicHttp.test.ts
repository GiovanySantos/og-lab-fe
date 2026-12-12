import { HttpResponse, http } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { server } from '../test/server';
import { HttpError, NetworkError, TimeoutError } from './httpErrors';
import { getPublicJson, isPublicApiPath } from './publicHttp';

const signal = () => new AbortController().signal;
const passThrough = (data: unknown) => data;

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('the public pages’ client', () => {
  it('knows the public routes and nothing else', () => {
    expect(isPublicApiPath('/diaries/public')).toBe(true);
    expect(isPublicApiPath('/diaries/public?q=a&cursor=p20')).toBe(true);
    expect(isPublicApiPath('/diaries/public/abc')).toBe(true);
    expect(isPublicApiPath('/diaries/public/abc/messages?before=p30')).toBe(true);
    expect(isPublicApiPath('/diaries/public/abc/changes?since=42')).toBe(true);
    for (const path of ['/diaries', '/diaries/pinned', '/diaries/public/abc/read', '/access/me', '/profile', '/session/refresh', '/diaries/publicx', '/admin/reports']) {
      expect(isPublicApiPath(path), path).toBe(false);
    }
  });

  it('refuses before sending anything but a public route of its own origin', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    for (const path of ['/access/me', '/diaries', 'https://example.com/diaries/public', '/diaries/public/../../access/me']) {
      await expect(getPublicJson(path, passThrough, signal())).rejects.toThrow('not a public route');
    }
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('sends a GET with no token, no cookie and no redirect', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const seen: Request[] = [];
    server.use(
      http.get('/diaries/public', ({ request }) => {
        seen.push(request);
        return HttpResponse.json({ ok: true });
      }),
    );

    await expect(getPublicJson('/diaries/public', passThrough, signal())).resolves.toEqual({ ok: true });
    const init = fetchSpy.mock.calls[0]?.[1];
    expect(init?.method).toBe('GET');
    expect(init?.credentials).toBe('omit');
    expect(init?.redirect).toBe('error');
    expect(init?.cache).toBe('no-store');
    expect(seen[0]?.headers.get('Authorization')).toBeNull();
    expect(seen[0]?.headers.get('Accept')).toBe('application/json');
  });

  it('throws the contract’s refusal, a network failure and a timeout apart', async () => {
    server.use(http.get('/diaries/public/x', () => HttpResponse.json({ error: 'Not found.' }, { status: 404 })));
    await expect(getPublicJson('/diaries/public/x', passThrough, signal())).rejects.toEqual(new HttpError(404, 'Not found.'));

    server.use(http.get('/diaries/public/y', () => new HttpResponse('nope', { status: 503 })));
    await expect(getPublicJson('/diaries/public/y', passThrough, signal())).rejects.toEqual(new HttpError(503, 'HTTP 503'));

    server.use(http.get('/diaries/public/z', () => HttpResponse.error()));
    await expect(getPublicJson('/diaries/public/z', passThrough, signal())).rejects.toBeInstanceOf(NetworkError);

    server.use(http.get('/diaries/public/w', () => new Promise<Response>(() => undefined)));
    await expect(getPublicJson('/diaries/public/w', passThrough, signal(), 20)).rejects.toBeInstanceOf(TimeoutError);
  });

  it('stops when the caller aborts, before or during the request', async () => {
    const before = new AbortController();
    before.abort(new Error('gone'));
    await expect(getPublicJson('/diaries/public', passThrough, before.signal)).rejects.toThrow('gone');

    server.use(http.get('/diaries/public/v', () => new Promise<Response>(() => undefined)));
    const during = new AbortController();
    const pending = getPublicJson('/diaries/public/v', passThrough, during.signal);
    during.abort(new Error('left'));
    await expect(pending).rejects.toThrow('left');
  });
});
