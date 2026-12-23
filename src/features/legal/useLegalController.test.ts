import { HttpResponse, http } from 'msw';
import { describe, expect, it } from 'vitest';

import { legalConfigPath } from '../../lib/legalConfig';
import { exampleLegalController, legalConfigHandlers } from '../../mocks/legalConfigHandlers';
import { server } from '../../test/server';
import { fetchLegalController } from './useLegalController';

describe('fetchLegalController', () => {
  it('reads the operator the hosting Worker serves, unset by default', async () => {
    await expect(fetchLegalController(new AbortController().signal)).resolves.toEqual({
      name: null,
      document: null,
      address: null,
      dpoName: null,
      privacyEmail: null,
    });

    server.use(...legalConfigHandlers('example'));
    await expect(fetchLegalController(new AbortController().signal)).resolves.toEqual(exampleLegalController);
  });

  it.each([
    ['a 503', () => new HttpResponse(null, { status: 503 })],
    ['an extra key', () => HttpResponse.json({ controller: exampleLegalController, x: 1 })],
    ['the SPA’s index.html', () => new HttpResponse('<!doctype html>', { headers: { 'Content-Type': 'text/html' } })],
  ])('rejects %s', async (_case, answer) => {
    server.use(http.get(legalConfigPath, answer));

    await expect(fetchLegalController(new AbortController().signal)).rejects.toThrow();
  });

  it('stops when the page is left', async () => {
    const controller = new AbortController();
    server.use(http.get(legalConfigPath, () => new Promise<Response>(() => undefined)));

    const fetching = fetchLegalController(controller.signal);
    controller.abort(new Error('left'));

    await expect(fetching).rejects.toThrow('left');
  });

  it('gives up after its timeout', async () => {
    server.use(http.get(legalConfigPath, () => new Promise<Response>(() => undefined)));

    await expect(fetchLegalController(new AbortController().signal, 10)).rejects.toThrow('no response after 10 ms');
  });
});
