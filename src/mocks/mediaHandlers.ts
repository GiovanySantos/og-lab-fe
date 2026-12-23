import { HttpResponse, http } from 'msw';

import invalidImage from '../../contracts/media/v1/invalid-image.json';
import invalidInput from '../../contracts/media/v1/invalid-input.json';
import notFound from '../../contracts/media/v1/not-found.json';
import tooLarge from '../../contracts/media/v1/too-large.json';
import uploadAvatar from '../../contracts/media/v1/upload.avatar.json';
import uploadDefault from '../../contracts/media/v1/upload.default.json';
import { mediaLimits } from '../features/media/api/mediaContract';
import messagesDefault from '../../contracts/diaries/v1/messages.default.json';
import { mockPhotoLandscape, mockPhotoPortraitA, mockPhotoPortraitB } from './mockPhotos';
import { fixtureResponse } from './sessionHandlers';

function bytesOf(base64: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
}

/** A 1×1 transparent PNG, the bytes a mocked image answers with when nothing else is kept for it. */
const pixel = bytesOf('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGBgAAAABQABpfZFQAAAAABJRU5ErkJggg==');

interface KeptImage {
  readonly bytes: Uint8Array<ArrayBuffer>;
  readonly type: string;
}

/** The fixtures' message images answer a drawing of their shape, portrait or landscape. */
const seededPhotos = new Map<string, KeptImage>(
  messagesDefault.body.messages.flatMap((message, index) => {
    if (message.image === null) {
      return [];
    }
    const portrait = message.image.height > message.image.width;
    const drawing = portrait ? (index % 2 === 0 ? mockPhotoPortraitB : mockPhotoPortraitA) : mockPhotoLandscape;
    return [[message.image.id, { bytes: bytesOf(drawing), type: 'image/jpeg' }]];
  }),
);

const acceptedTypes: readonly string[] = ['image/jpeg', 'image/png', 'image/webp'];
const sent = new Set<string>([uploadDefault.body.image.id, uploadAvatar.body.image.id, ...seededPhotos.keys()]);
/** The avatars the mock handed out, which the profile mock accepts as a photo. */
const sentAvatars = new Set<string>([uploadAvatar.body.image.id]);
/** The `message` images the mock handed out and no message holds yet, with their size. */
const pendingMessageImages = new Map<string, { readonly width: number; readonly height: number }>([
  [uploadDefault.body.image.id, { width: uploadDefault.body.image.width, height: uploadDefault.body.image.height }],
]);
/** What was sent, answered back as it came, so a photo sent in development shows itself. */
const keptBytes = new Map<string, KeptImage>(seededPhotos);

/** Whether the mock handed out this id for an avatar (profile v1, reading 13). */
export function isMockAvatar(id: string): boolean {
  return sentAvatars.has(id);
}

/**
 * Attaches a pending `message` image to a message (diaries v1, readings chosen 19): its size, or
 * `null` for any id the mock did not hand out for a message or that a message already holds.
 */
export function mockAttachMessageImage(id: string): { readonly id: string; readonly width: number; readonly height: number } | null {
  const size = pendingMessageImages.get(id);

  if (size === undefined) {
    return null;
  }
  pendingMessageImages.delete(id);
  return { id, ...size };
}

/** The sent image's size: read from its bytes where the browser can, else the fixture's. */
async function sizeOf(body: ArrayBuffer, type: string): Promise<{ readonly width: number; readonly height: number }> {
  const fallback = { width: uploadDefault.body.image.width, height: uploadDefault.body.image.height };

  if (typeof createImageBitmap !== 'function') {
    return fallback;
  }
  try {
    const bitmap = await createImageBitmap(new Blob([body], { type }));
    const size = { width: bitmap.width, height: bitmap.height };
    bitmap.close();
    return size;
  } catch {
    return fallback;
  }
}

/**
 * `contracts/media/v1/` against the mocks: a sent image answers its fixture with a fresh id, a
 * file over the use's size `too-large.json`, any other type `invalid-image.json`; reading any
 * image the mock handed out answers its bytes (the fixtures' message images a drawing, the
 * fixtures' uploads a 1×1 PNG), and any other id `not-found.json`.
 */
export function mediaHandlers() {
  return [
    http.post('/media/images', async ({ request }) => {
      const use = new URL(request.url).searchParams.get('use');
      if (use !== 'avatar' && use !== 'message') {
        return fixtureResponse(invalidInput);
      }
      const body = await request.arrayBuffer();
      if (body.byteLength === 0) {
        return fixtureResponse(invalidInput);
      }
      if (body.byteLength > mediaLimits.maxBytes[use]) {
        return fixtureResponse(tooLarge);
      }
      const type = request.headers.get('Content-Type') ?? '';
      if (!acceptedTypes.includes(type)) {
        return fixtureResponse(invalidImage);
      }
      const fixture = use === 'avatar' ? uploadAvatar : uploadDefault;
      const id = crypto.randomUUID();
      sent.add(id);
      keptBytes.set(id, { bytes: new Uint8Array(body), type });
      const size = use === 'avatar' ? { width: fixture.body.image.width, height: fixture.body.image.height } : await sizeOf(body, type);
      if (use === 'avatar') {
        sentAvatars.add(id);
      } else {
        pendingMessageImages.set(id, size);
      }
      return HttpResponse.json(
        { image: { ...fixture.body.image, id, bytes: body.byteLength, contentType: type, ...size } },
        { status: 201, headers: fixture.headers },
      );
    }),
    http.get('/media/images/:id', ({ params }) => {
      const id = typeof params['id'] === 'string' ? params['id'] : '';
      if (!sent.has(id)) {
        return fixtureResponse(notFound);
      }
      const kept = keptBytes.get(id);
      return new HttpResponse(kept?.bytes ?? pixel, {
        headers: { 'Cache-Control': 'private, max-age=86400', 'Content-Type': kept?.type ?? 'image/png', 'Content-Disposition': 'inline', 'X-Content-Type-Options': 'nosniff' },
      });
    }),
  ];
}
