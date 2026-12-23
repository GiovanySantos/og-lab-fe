import { hasExactKeys } from '../../../lib/json';

/**
 * The image of a message, as diaries v1 (readings chosen 19) and discussions v1 (readings chosen
 * 15) carry it: media v1's id and its size in pixels, so the screen reserves its room before the
 * bytes arrive.
 */
export interface MessageImage {
  readonly id: string;
  readonly width: number;
  readonly height: number;
}

/** The largest side media v1 accepts (`contracts/media/v1/`, «Limits»). */
const maxImageSide = 4096;
const imageIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function isImageSide(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= maxImageSide;
}

/**
 * A message's `image`: `null`, or exactly `{ id, width, height }` with a lower-case UUID and
 * whole sides of 1 to 4096 pixels. `undefined` for anything else, so each contract's validator
 * throws its own error.
 */
export function readMessageImage(value: unknown): MessageImage | null | undefined {
  if (value === null) {
    return null;
  }
  if (!hasExactKeys(value, ['id', 'width', 'height'])) {
    return undefined;
  }

  const { id, width, height } = value;

  return typeof id === 'string' && imageIdPattern.test(id) && isImageSide(width) && isImageSide(height) ? { id, width, height } : undefined;
}
