import { HttpResponse, http } from 'msw';
import { describe, expect, it, vi } from 'vitest';

import request from '../../contracts/telemetry/v1/client-error.request.json';
import { recordRequests } from '../test/authMocks';
import { server } from '../test/server';
import {
  type ErrorListener,
  type ErrorWindow,
  maxReportsPerPage,
  ownFrames,
  pageTemplate,
  reportOf,
  sendClientError,
  startErrorReporting,
} from './clientErrors';
import { connectSession } from './session';
import { createFakeAuthClient } from '../test/testAuthClient';

const origin = 'https://oglab.app.br';

describe('the browser error reports', () => {
  it('keep only the bundle’s own frames, with no message, origin or query', () => {
    const chrome = [
      'TypeError: Cannot read ana@example.com',
      `    at renderFeed (${origin}/assets/index-B3k9x2.js?v=1:1:2048)`,
      `    at async DiaryFeed (${origin}/assets/index-B3k9x2.js:1:99)`,
      '    at chrome-extension://abc/content.js:3:4',
      `    at ${origin}/assets/vendor-x.js:7:1`,
    ].join('\n');
    expect(ownFrames(chrome, origin)).toBe('renderFeed@index-B3k9x2.js:1 < DiaryFeed@index-B3k9x2.js:1 < vendor-x.js:7');

    const gecko = [`renderFeed@${origin}/assets/index-B3k9x2.js:1:2048`, `@${origin}/assets/index-B3k9x2.js:2:1`].join('\n');
    expect(ownFrames(gecko, origin)).toBe('renderFeed@index-B3k9x2.js:1 < index-B3k9x2.js:2');

    const deep = Array.from({ length: 8 }, (_, index) => `    at f${String(index)} (${origin}/assets/a.js:${String(index)}:1)`).join('\n');
    expect(ownFrames(deep, origin).split(' < ')).toHaveLength(5);
    expect(ownFrames(undefined, origin)).toBe('');
  });

  it('turn a path into a route template', () => {
    expect(pageTemplate('/')).toBe('/');
    expect(pageTemplate('/dados/saude')).toBe('/dados/saude');
    expect(pageTemplate('/diarios/9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d')).toBe('/diarios/:id');
    expect(pageTemplate('/perfil/Ana%40x')).toBe('/perfil/:id');
  });

  it('name what was thrown by its class, or NonError', () => {
    class OddName extends Error {}
    Object.defineProperty(OddName, 'name', { value: 'odd name!' });

    expect(reportOf('error', new TypeError('x'), origin, '/').errorClass).toBe('TypeError');
    expect(reportOf('rejection', 'a string', origin, '/')).toEqual({ kind: 'rejection', errorClass: 'NonError', frames: '', page: '/' });
    expect(reportOf('error', new OddName('x'), origin, '/').errorClass).toBe('Error');
  });

  it('send each new report once, at most five per page, and drop a failed send', async () => {
    const listeners: Partial<Record<string, ErrorListener>> = {};
    const remove = vi.fn();
    const target: ErrorWindow = {
      location: { origin, pathname: '/diarios/1' },
      addEventListener: (type, listener) => {
        listeners[type] = listener;
      },
      removeEventListener: remove,
    };
    const send = vi.fn(() => Promise.reject(new Error('offline')));
    const stop = startErrorReporting(target, send);

    listeners['error']?.({ error: new TypeError('a') });
    listeners['error']?.({ error: new TypeError('a') });
    listeners['unhandledrejection']?.({ reason: 'x' });
    for (const name of ['A', 'B', 'C', 'D', 'E']) {
      const error = new Error(name);
      error.stack = `    at f${name} (${origin}/assets/a.js:1:1)`;
      listeners['error']?.({ error });
    }

    expect(send).toHaveBeenCalledTimes(maxReportsPerPage);
    expect(send.mock.calls[0]).toEqual([{ kind: 'error', errorClass: 'TypeError', frames: '', page: '/diarios/:id' }]);
    await Promise.resolve();
    stop();
    expect(remove).toHaveBeenCalledTimes(2);
  });

  it('posts the report to og-lab-be with the session’s token', async () => {
    connectSession(createFakeAuthClient('student'));
    server.use(http.post('/telemetry/client-errors', () => new HttpResponse(null, { status: 204 })));
    const requests = recordRequests('/telemetry/client-errors');

    await sendClientError({ kind: 'error', errorClass: 'TypeError', frames: request.body.frames, page: request.body.page });

    expect(requests).toHaveLength(1);
    expect(await requests[0]?.json()).toEqual(request.body);
    expect(requests[0]?.headers.get('Authorization')).toMatch(/^Bearer /);
  });
});
