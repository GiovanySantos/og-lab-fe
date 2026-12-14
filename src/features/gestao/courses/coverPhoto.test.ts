import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { photoError, photoMaxBytes, photoMessages, prepareCover } from './coverPhoto';

/** jsdom draws nothing: these stand in for the browser, and record what was asked of it. */
const drawImage = vi.fn();
const fillRect = vi.fn();
const close = vi.fn();
let photo: { readonly width: number; readonly height: number };
/** The encoded size, by the canvas's width and the quality asked. */
let sizeOf: (width: number, quality: number) => number;
let attempts: { readonly width: number; readonly height: number; readonly type: string; readonly quality: number }[];

const realGetContext = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, 'getContext') ?? {};

function giveContext(context: { readonly drawImage: typeof drawImage; readonly fillRect: typeof fillRect } | null) {
  Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', { configurable: true, value: () => context });
}

beforeEach(() => {
  photo = { width: 600, height: 800 };
  sizeOf = () => 3;
  attempts = [];
  vi.stubGlobal(
    'createImageBitmap',
    vi.fn(() => Promise.resolve({ ...photo, close })),
  );
  giveContext({ drawImage, fillRect });
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function toBlob(
    this: HTMLCanvasElement,
    done,
    type = '',
    quality = 1,
  ) {
    attempts.push({ width: this.width, height: this.height, type, quality });
    done(new Blob([new Uint8Array(sizeOf(this.width, quality)).fill(255)], { type }));
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', realGetContext);
  vi.unstubAllGlobals();
  drawImage.mockClear();
  fillRect.mockClear();
  close.mockClear();
});

const file = new File(['x'], 'capa.png', { type: 'image/png' });

describe('photoError', () => {
  it('takes JPG, PNG and WebP up to 5 MB', () => {
    const big = new File([new Uint8Array(photoMaxBytes + 1)], 'capa.jpg', { type: 'image/jpeg' });

    expect(photoError(file)).toBeUndefined();
    expect(photoError(new File(['x'], 'capa.gif', { type: 'image/gif' }))).toBe(photoMessages.type);
    expect(photoError(big)).toBe(photoMessages.size);
  });
});

describe('prepareCover', () => {
  it('draws the photo upright as a JPEG, in Base64, never larger than it is', async () => {
    await expect(prepareCover(file)).resolves.toBe('////');

    expect(createImageBitmap).toHaveBeenCalledWith(file, { imageOrientation: 'from-image' });
    expect(attempts).toEqual([{ width: 600, height: 800, type: 'image/jpeg', quality: 0.85 }]);
    expect(close).toHaveBeenCalledOnce();
  });

  it('fills what a transparent photo leaves empty, which a JPEG would turn black', async () => {
    await prepareCover(file);

    expect(fillRect).toHaveBeenCalledWith(0, 0, 600, 800);
    expect(fillRect).toHaveBeenCalledBefore(drawImage);
  });

  it.each([
    [{ width: 4000, height: 3000 },{ width: 1200, height: 900 }],
    [{ width: 3000, height: 4000 }, { width: 1200, height: 1600 }],
    [{ width: 1000, height: 4000 }, { width: 400, height: 1600 }],
  ])('fits %o into %o', async (source, fitted) => {
    photo = source;
    await prepareCover(file);

    expect(attempts[0]).toMatchObject(fitted);
  });

  it('lowers the quality, then the size, until it fits in 400 KB', async () => {
    sizeOf = (width, quality) => (width < 600 && quality < 0.8 ? 100 : 400 * 1024 + 1);
    await prepareCover(file);

    expect(attempts.map(({ width, quality }) => [width, quality])).toEqual([
      [600, 0.85],
      [600, 0.75],
      [600, 0.6],
      [600, 0.45],
      [420, 0.85],
      [420, 0.75],
    ]);
  });

  it('gives up on a photo that never fits, and lets its memory go', async () => {
    sizeOf = () => 400 * 1024 + 1;

    await expect(prepareCover(file)).rejects.toThrow('The cover does not fit');
    expect(close).toHaveBeenCalledOnce();
  });

  it('fails when the browser cannot draw or encode it', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((done) => {
      done(null);
    });
    await expect(prepareCover(file)).rejects.toThrow('did not encode');

    giveContext(null);
    await expect(prepareCover(file)).rejects.toThrow('No canvas');
  });
});
