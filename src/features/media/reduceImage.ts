/** The file could not be read as an image here, such as a HEIC on a browser that cannot open it. */
export class UnreadableImageError extends Error {
  override readonly name = 'UnreadableImageError';
}

/** Even at the lowest quality the image stays over the size allowed. */
export class ImageTooLargeError extends Error {
  override readonly name = 'ImageTooLargeError';
}

const qualities = [0.86, 0.72, 0.55] as const;

/** The part of a canvas the reduction uses, so a test can stand in for it. */
export interface CanvasLike {
  width: number;
  height: number;
  getContext(kind: '2d'): { drawImage(image: ImageBitmap, x: number, y: number, width: number, height: number): void } | null;
  toBlob(callback: (blob: Blob | null) => void, type?: string, quality?: number): void;
}

function newCanvas(): CanvasLike {
  return document.createElement('canvas');
}

/**
 * Reduces a chosen photo before it is sent (media v1, reading 5): drawn on a canvas at most
 * `maxSide` pixels on its long side, upright as the camera saw it, and encoded as WebP (JPEG
 * where the browser cannot write WebP), lowering the quality until it fits `maxBytes`. Drawing
 * it anew also leaves the file's metadata behind; og-lab-be removes it anyway, without relying
 * on this. A HEIC photo is read wherever the browser can open it, as Safari does.
 */
export async function reduceImage(
  file: Blob,
  maxSide: number,
  maxBytes: number,
  makeCanvas: () => CanvasLike = newCanvas,
): Promise<Blob> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new UnreadableImageError('The file is not an image this browser can read');
  }

  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = makeCanvas();
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext('2d');
  if (context === null) {
    bitmap.close();
    throw new UnreadableImageError('No 2D canvas to draw the image on');
  }
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  for (const quality of qualities) {
    const webp = await encode(canvas, 'image/webp', quality);
    const blob = webp?.type === 'image/webp' ? webp : await encode(canvas, 'image/jpeg', quality);
    if (blob !== null && blob.size <= maxBytes) {
      return blob;
    }
  }
  throw new ImageTooLargeError('The reduced image is still over the size allowed');
}

function encode(canvas: CanvasLike, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob(resolve, type, quality);
  });
}
