import { afterEach, describe, expect, it, vi } from 'vitest';

import { type CanvasLike, ImageTooLargeError, UnreadableImageError, reduceImage } from './reduceImage';

const drawImage = vi.fn();

function stubBitmap(width: number, height: number) {
  const close = vi.fn();
  vi.stubGlobal('createImageBitmap', vi.fn(() => Promise.resolve({ width, height, close })));
  return close;
}

/** A canvas whose `toBlob` answers the next of `answers` each time: a type and a size, or `null`. */
function canvasAnswering(answers: readonly (readonly [string, number] | null)[], drawable = true) {
  const calls: [string, number][] = [];
  let next = 0;
  const canvas: CanvasLike = {
    width: 0,
    height: 0,
    getContext: () => (drawable ? { drawImage } : null),
    toBlob: (callback, type = '', quality = 0) => {
      calls.push([type, quality]);
      const answer = answers[next] ?? null;
      next += 1;
      callback(answer === null ? null : new Blob([new Uint8Array(answer[1])], { type: answer[0] }));
    },
  };
  return { calls, make: () => canvas };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  drawImage.mockClear();
});

describe('reduceImage', () => {
  it('draws a large photo at most maxSide on its long side, upright, and sends WebP', async () => {
    const close = stubBitmap(4032, 3024);
    const { calls, make } = canvasAnswering([['image/webp', 300]]);

    const blob = await reduceImage(new Blob(['x'], { type: 'image/heic' }), 512, 1000, make);

    expect(createImageBitmap).toHaveBeenCalledWith(expect.any(Blob), { imageOrientation: 'from-image' });
    expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 512, 384);
    expect(close).toHaveBeenCalled();
    expect(blob.type).toBe('image/webp');
    expect(calls).toEqual([['image/webp', 0.86]]);
  });

  it('keeps a small photo at its size, and writes JPEG where WebP is not written', async () => {
    stubBitmap(200, 300);
    const { calls, make } = canvasAnswering([['image/png', 900], ['image/jpeg', 400]]);

    const blob = await reduceImage(new Blob(['x']), 512, 1000, make);

    expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 200, 300);
    expect(blob.type).toBe('image/jpeg');
    expect(calls).toEqual([['image/webp', 0.86], ['image/jpeg', 0.86]]);
  });

  it('lowers the quality until the image fits, and gives up below the last one', async () => {
    stubBitmap(512, 512);
    const fits = canvasAnswering([['image/webp', 2000], ['image/webp', 1500], ['image/webp', 900]]);

    await expect(reduceImage(new Blob(['x']), 512, 1000, fits.make)).resolves.toHaveProperty('size', 900);
    expect(fits.calls.map(([, quality]) => quality)).toEqual([0.86, 0.72, 0.55]);

    const never = canvasAnswering([['image/webp', 2000], ['image/webp', 2000], null, null]);
    await expect(reduceImage(new Blob(['x']), 512, 1000, never.make)).rejects.toBeInstanceOf(ImageTooLargeError);
  });

  it('refuses a file the browser cannot open, or a page without a 2D canvas', async () => {
    vi.stubGlobal('createImageBitmap', vi.fn(() => Promise.reject(new DOMException('bad'))));
    await expect(reduceImage(new Blob(['x']), 512, 1000)).rejects.toBeInstanceOf(UnreadableImageError);

    const close = stubBitmap(10, 10);
    await expect(reduceImage(new Blob(['x']), 512, 1000, canvasAnswering([], false).make)).rejects.toBeInstanceOf(
      UnreadableImageError,
    );
    expect(close).toHaveBeenCalled();
  });

  it('draws on a page canvas by default', async () => {
    stubBitmap(10, 10);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    await expect(reduceImage(new Blob(['x']), 512, 1000)).rejects.toBeInstanceOf(UnreadableImageError);
  });
});
