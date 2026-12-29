import { getDocumentProxy } from 'unpdf';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { makePdf } from '../../../test/makePdf';
import { drawPage } from './readPdfPages';

const render = vi.hoisted(() => vi.fn<(document: unknown, page: number, options: { scale: number; format: string; quality: number }) => Promise<Uint8Array>>());

vi.mock('unpdf', async (importOriginal) => ({ ...(await importOriginal<typeof import('unpdf')>()), renderPageAsImage: render }));

describe('drawing a PDF page', () => {
  beforeEach(() => {
    render.mockReset();
  });

  it('draws it at the long side asked, as WebP, or as JPEG where the browser cannot write WebP', async () => {
    const document = await getDocumentProxy(makePdf({ pages: [{}] }), { isOffscreenCanvasSupported: false, disableFontFace: true, useWasm: false });
    render.mockResolvedValueOnce(Uint8Array.of(1, 2));

    const webp = await drawPage(document, 1, 2048);

    expect(webp.type).toBe('image/webp');
    expect(render).toHaveBeenLastCalledWith(document, 1, { scale: 2048 / 842, format: 'webp', quality: 0.9 });

    render.mockRejectedValueOnce(new Error('only png')).mockResolvedValueOnce(Uint8Array.of(3));
    const jpeg = await drawPage(document, 1, 1000);

    expect(jpeg.type).toBe('image/jpeg');
    expect(await jpeg.bytes()).toEqual(Uint8Array.of(3));
  });
});
