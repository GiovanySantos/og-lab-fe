import { HttpResponse, http } from 'msw';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import notFound from '../../../../contracts/media/v1/not-found.json';
import unavailable from '../../../../contracts/media/v1/unavailable.json';
import { HttpError } from '../../../lib/http';
import { connectSession } from '../../../lib/session';
import { fixtureResponse } from '../../../mocks/sessionHandlers';
import { server } from '../../../test/server';
import { exportFileName, exportedImageFiles, readExportImages } from './profileApi';
import type { AccountExport } from './profileContract';

const now = new Date('2026-12-22T15:00:00.000Z');
const later = '2026-12-23T15:00:00.000Z';
const earlier = '2026-12-21T15:00:00.000Z';

function exportWith(images: unknown): AccountExport {
  return { format: 'oglab-export/1', images };
}

describe('exportFileName', () => {
  it('names the archive by the local day', () => {
    expect(exportFileName(new Date(2026, 0, 5))).toBe('oglab-meus-dados-2026-01-05.zip');
  });
});

describe('exportedImageFiles', () => {
  it('keeps attached images and pending ones before they expire, with their extension', () => {
    const files = exportedImageFiles(
      exportWith([
        { id: 'a', state: 'attached', contentType: 'image/jpeg', expiresAt: earlier },
        { id: 'b', state: 'pending', contentType: 'image/png', expiresAt: later },
        { id: 'c', state: 'pending', contentType: 'image/webp', expiresAt: earlier },
        { id: 'd', state: 'pending', contentType: 'image/webp', expiresAt: null },
        { id: 'e', state: 'deleted', contentType: 'image/webp', expiresAt: later },
        { id: 'f', state: 'attached', contentType: 'image/gif', expiresAt: later },
        { id: 7, state: 'attached', contentType: 'image/png' },
        'x',
        { id: 'g', state: 'attached', contentType: 'image/webp' },
      ]),
      now,
    );

    expect(files).toEqual([
      { id: 'a', extension: 'jpg' },
      { id: 'b', extension: 'png' },
      { id: 'g', extension: 'webp' },
    ]);
  });

  it('reads nothing from an export without a list of images', () => {
    expect(exportedImageFiles({ format: 'oglab-export/1' }, now)).toEqual([]);
  });
});

describe('readExportImages', () => {
  beforeEach(() => {
    connectSession({ getAccessToken: () => Promise.resolve('access-1'), reportUnauthorized: () => undefined, reportPasswordChangeRequired: () => undefined });
  });
  afterEach(() => {
    connectSession(null);
  });

  const images = exportWith([
    { id: 'gone', state: 'attached', contentType: 'image/png' },
    { id: 'kept', state: 'attached', contentType: 'image/png' },
  ]);

  it('reads each image and leaves out one that is gone', async () => {
    server.use(
      http.get('/media/images/gone', () => fixtureResponse(notFound)),
      http.get('/media/images/kept', () => new HttpResponse(new Uint8Array([1, 2, 3]), { headers: { 'Content-Type': 'image/png' } })),
    );

    const entries = await readExportImages(images, now, new AbortController().signal);

    expect(entries.map(({ name }) => name)).toEqual(['imagens/kept.png']);
    expect(Array.from(entries[0]?.data ?? [])).toEqual([1, 2, 3]);
  });

  it('fails on any other answer, so no archive misses a file silently', async () => {
    server.use(http.get('/media/images/gone', () => fixtureResponse(unavailable)));

    await expect(readExportImages(images, now, new AbortController().signal)).rejects.toBeInstanceOf(HttpError);
  });
});
