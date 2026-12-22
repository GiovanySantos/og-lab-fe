import { HttpResponse, http } from 'msw';

import invalidImage from '../../contracts/media/v1/invalid-image.json';
import invalidInput from '../../contracts/media/v1/invalid-input.json';
import notFound from '../../contracts/media/v1/not-found.json';
import tooLarge from '../../contracts/media/v1/too-large.json';
import uploadAvatar from '../../contracts/media/v1/upload.avatar.json';
import uploadDefault from '../../contracts/media/v1/upload.default.json';
import { mediaLimits } from '../features/media/api/mediaContract';
import { fixtureResponse } from './sessionHandlers';

/** A 1×1 transparent PNG, the bytes every mocked image answers with. */
const pixel = Uint8Array.from(
  atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGBgAAAABQABpfZFQAAAAABJRU5ErkJggg=='),
  (character) => character.charCodeAt(0),
);

const acceptedTypes: readonly string[] = ['image/jpeg', 'image/png', 'image/webp'];
const sent = new Set<string>([uploadDefault.body.image.id, uploadAvatar.body.image.id]);
/** The avatars the mock handed out, which the profile mock accepts as a photo. */
const sentAvatars = new Set<string>([uploadAvatar.body.image.id]);

/** Whether the mock handed out this id for an avatar (profile v1, reading 13). */
export function isMockAvatar(id: string): boolean {
  return sentAvatars.has(id);
}

/**
 * `contracts/media/v1/` against the mocks: a sent image answers its fixture with a fresh id, a
 * file over the use's size `too-large.json`, any other type `invalid-image.json`; reading any
 * image the mock handed out answers a 1×1 PNG, and any other id `not-found.json`.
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
      if (!acceptedTypes.includes(request.headers.get('Content-Type') ?? '')) {
        return fixtureResponse(invalidImage);
      }
      const fixture = use === 'avatar' ? uploadAvatar : uploadDefault;
      const id = crypto.randomUUID();
      sent.add(id);
      if (use === 'avatar') {
        sentAvatars.add(id);
      }
      return HttpResponse.json({ image: { ...fixture.body.image, id, bytes: body.byteLength } }, { status: 201, headers: fixture.headers });
    }),
    http.get('/media/images/:id', ({ params }) => {
      const id = typeof params['id'] === 'string' ? params['id'] : '';
      if (!sent.has(id)) {
        return fixtureResponse(notFound);
      }
      return new HttpResponse(pixel, {
        headers: { 'Cache-Control': 'private, max-age=86400', 'Content-Type': 'image/png', 'Content-Disposition': 'inline', 'X-Content-Type-Options': 'nosniff' },
      });
    }),
  ];
}
