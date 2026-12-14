/** What the person may choose (docs/specs/courses.md, «Course dialog»). */
export const photoTypes: readonly string[] = ['image/jpeg', 'image/png', 'image/webp'];
export const photoMaxBytes = 5 * 1024 * 1024;

/** What the server takes (`contracts/academy/v1/`): a JPEG of at most this, at most this big. */
const coverMaxBytes = 400 * 1024;
const coverMaxWidth = 1200;
const coverMaxHeight = 1600;
const qualities: readonly number[] = [0.85, 0.75, 0.6, 0.45];

export const photoMessages = {
  type: 'Escolha uma foto em JPG, PNG ou WebP.',
  size: 'A foto passa de 5 MB. Escolha uma menor.',
  unreadable: 'Não foi possível abrir esta foto. Escolha outra.',
  preparing: 'A foto ainda está sendo preparada. Salve de novo em instantes.',
} as const;

/** Why this file cannot be a cover, before opening it. */
export function photoError(file: File): string | undefined {
  if (!photoTypes.includes(file.type)) {
    return photoMessages.type;
  }
  return file.size > photoMaxBytes ? photoMessages.size : undefined;
}

function drawn(image: ImageBitmap, scale: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext('2d');

  if (context === null) {
    throw new Error('No canvas to draw the cover on');
  }
  // A JPEG has no transparency: what a PNG or a WebP leaves empty would turn black.
  context.fillStyle = 'white';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}

function encoded(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob === null) {
          reject(new Error('The browser did not encode the cover'));
        } else {
          resolve(blob);
        }
      },
      'image/jpeg',
      quality,
    );
  });
}

async function base64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let text = '';

  for (const byte of bytes) {
    text += String.fromCharCode(byte);
  }
  return btoa(text);
}

/**
 * The photo as the server takes it: upright, at most 1200 × 1600, a JPEG of at most 400 KB, in
 * Base64. Drawing it again leaves its metadata behind, but that only keeps the upload small:
 * og-lab-be cleans every file it receives, whatever the browser did.
 */
export async function prepareCover(file: File): Promise<string> {
  const image = await createImageBitmap(file, { imageOrientation: 'from-image' });

  try {
    let scale = Math.min(1, coverMaxWidth / image.width, coverMaxHeight / image.height);

    // A photo full of detail may not fit at any quality: it gets smaller until it does.
    for (let round = 0; round < 4; round += 1) {
      const canvas = drawn(image, scale);

      for (const quality of qualities) {
        const blob = await encoded(canvas, quality);

        if (blob.size <= coverMaxBytes) {
          return await base64(blob);
        }
      }
      scale *= 0.7;
    }
    throw new Error('The cover does not fit');
  } finally {
    image.close();
  }
}
