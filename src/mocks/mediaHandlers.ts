import { HttpResponse, http } from 'msw';

import forbidden from '../../contracts/media/v1/forbidden.json';
import invalidImage from '../../contracts/media/v1/invalid-image.json';
import invalidInput from '../../contracts/media/v1/invalid-input.json';
import notFound from '../../contracts/media/v1/not-found.json';
import paused from '../../contracts/media/v1/paused.json';
import ceilingTooLow from '../../contracts/media/v1/space.ceiling-too-low.json';
import spaceDefault from '../../contracts/media/v1/space.default.json';
import spacePaused from '../../contracts/media/v1/space.paused.json';
import spaceWarning from '../../contracts/media/v1/space.warning.json';
import tooLarge from '../../contracts/media/v1/too-large.json';
import uploadAvatar from '../../contracts/media/v1/upload.avatar.json';
import uploadDefault from '../../contracts/media/v1/upload.default.json';
import uploadLibrary from '../../contracts/media/v1/upload.library.json';
import uploadsOpen from '../../contracts/media/v1/uploads.open.json';
import uploadsPaused from '../../contracts/media/v1/uploads.paused.json';
import { mediaPaths } from '../features/media/api/mediaApi';
import { type MediaSpace, type SpaceState, mediaLimits, parseMediaSpace, spaceCeilingLimits } from '../features/media/api/mediaContract';
import { hasExactKeys } from '../lib/json';
import { mockAccessCheck, refuseRequest } from './accessCheck';
import { decide } from './accessStore';
import { isMockAdmin } from './mockDirectory';
import messagesDefault from '../../contracts/diaries/v1/messages.default.json';
import discussionMessagesDefault from '../../contracts/discussions/v1/messages.default.json';
import communityMessagesDefault from '../../contracts/community/v1/messages.default.json';
import roomMessagesDefault from '../../contracts/creator-rooms/v1/messages.default.json';
import betaTriageReport from '../../contracts/beta/v1/triage-report.default.json';
import { mockPhotoLandscape, mockPhotoPortraitA, mockPhotoPortraitB } from './mockPhotos';
import { type SessionScenario, bearerToken, fixtureResponse, mockAccountOf } from './sessionHandlers';

/**
 * The image space at startup (reading 8): `open` (the default) uses 2,4 GB of 9 GB, `warning`
 * 7,5 GB, `paused` 8,2 GB, past 90 %, so every upload answers `paused.json`.
 */
export type MediaScenario = 'open' | 'warning' | 'paused';

const mediaScenarios: readonly MediaScenario[] = ['open', 'warning', 'paused'];

export function readMediaScenario(value: string | null): MediaScenario {
  return mediaScenarios.find((scenario) => scenario === value) ?? 'open';
}

const scenarioSpaces: Readonly<Record<MediaScenario, unknown>> = {
  open: spaceDefault.body,
  warning: spaceWarning.body,
  paused: spacePaused.body,
};

let space: MediaSpace = parseMediaSpace(spaceDefault.body);

/** Back to the scenario's space (after each test, and when the dev worker starts). */
export function resetMockMedia(scenario: MediaScenario = 'open'): void {
  space = parseMediaSpace(scenarioSpaces[scenario]);
}

/** The mock's space now. */
export function mockMediaSpace(): MediaSpace {
  return space;
}

/** `paused` from 90 % of the ceiling or while held, `warning` from 80 %, `open` below. */
function stateOf(usedBytes: number, ceilingBytes: number, held: boolean): SpaceState {
  if (held || usedBytes * 10 >= ceilingBytes * 9) {
    return 'paused';
  }
  return usedBytes * 10 >= ceilingBytes * 8 ? 'warning' : 'open';
}

const noStore = { 'Cache-Control': 'no-store' };

function bytesOf(base64: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
}

/** A 1×1 transparent PNG, the bytes a mocked image answers with when nothing else is kept for it. */
const pixel = bytesOf('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGBgAAAABQABpfZFQAAAAABJRU5ErkJggg==');

interface KeptImage {
  readonly bytes: Uint8Array<ArrayBuffer>;
  readonly type: string;
}

/**
 * The images of the fixtures' messages, the diaries', the discussions', Comunidade's and the
 * creators' rooms', and the beta report's (diaries v1, readings chosen 19; discussions v1, 15; community v1, 8; creator
 * rooms v1, 9).
 */
const fixtureImages: readonly ({ readonly id: string; readonly width: number; readonly height: number } | null)[] = [
  ...messagesDefault.body.messages.map((message) => message.image),
  ...discussionMessagesDefault.body.messages.map((message) => message.image),
  ...communityMessagesDefault.body.messages.map((message) => message.image),
  ...roomMessagesDefault.body.messages.map((message) => message.image),
  // The closed beta's report image, which «Bugs» shows the admins (beta v1, «Triage»).
  { id: betaTriageReport.body.report.imageId, width: 390, height: 844 },
];

/** The fixtures' message images answer a drawing of their shape, portrait or landscape. */
const seededPhotos = new Map<string, KeptImage>(
  fixtureImages.flatMap((image, index) => {
    if (image === null) {
      return [];
    }
    const portrait = image.height > image.width;
    const drawing = portrait ? (index % 2 === 0 ? mockPhotoPortraitB : mockPhotoPortraitA) : mockPhotoLandscape;
    return [[image.id, { bytes: bytesOf(drawing), type: 'image/jpeg' }]];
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
/** The `library` images the mock handed out and no block holds yet, with their size. */
const pendingLibraryImages = new Map<string, { readonly width: number; readonly height: number }>();
/** What was sent, answered back as it came, so a photo sent in development shows itself. */
const keptBytes = new Map<string, KeptImage>(seededPhotos);

/** Whether the mock handed out this id for an avatar (profile v1, reading 13). */
export function isMockAvatar(id: string): boolean {
  return sentAvatars.has(id);
}

/**
 * Attaches a pending `message` image to a message (diaries v1, readings chosen 19; discussions
 * v1, readings chosen 15; community v1, readings chosen 8): its size, or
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

/** Whether the mock handed out this id for the library and no block holds it yet. */
export function mockLibraryImagePending(id: string): boolean {
  return pendingLibraryImages.has(id);
}

/**
 * Attaches a pending `library` image to a block (library v1, reading 7): its size, or `null`
 * for any id the mock did not hand out for the library or that a block already holds.
 */
export function mockAttachLibraryImage(id: string): { readonly id: string; readonly width: number; readonly height: number } | null {
  const size = pendingLibraryImages.get(id);

  if (size === undefined) {
    return null;
  }
  pendingLibraryImages.delete(id);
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
 * file over the use's size `too-large.json`, any other type `invalid-image.json`, and
 * `paused.json` while the space is paused; reading any image the mock handed out answers its
 * bytes (the fixtures' message images a drawing, the fixtures' uploads a 1×1 PNG), and any other
 * id `not-found.json`. `GET /media/uploads` says whether sending is paused, to any live session;
 * the space's routes answer an admin only, anyone else `forbidden.json`.
 */
export function mediaHandlers(scenarios: { readonly session?: SessionScenario } = {}) {
  const expired = scenarios.session === 'expired';

  return [
    http.post('/media/images', async ({ request }) => {
      const use = new URL(request.url).searchParams.get('use');
      if (use !== 'avatar' && use !== 'message' && use !== 'library') {
        return fixtureResponse(invalidInput);
      }
      if (use === 'library') {
        // Reading 10: only who may create Biblioteca texts sends its images.
        const account = mockAccountOf(bearerToken(request));
        if (account === null || !decide(account.id, 'biblioteca', 'create-content').allowed) {
          return fixtureResponse(forbidden);
        }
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
      if (space.state === 'paused') {
        return fixtureResponse(paused);
      }
      const fixture = use === 'avatar' ? uploadAvatar : use === 'library' ? uploadLibrary : uploadDefault;
      const id = crypto.randomUUID();
      sent.add(id);
      keptBytes.set(id, { bytes: new Uint8Array(body), type });
      const size = use === 'avatar' ? { width: fixture.body.image.width, height: fixture.body.image.height } : await sizeOf(body, type);
      if (use === 'avatar') {
        sentAvatars.add(id);
      } else if (use === 'library') {
        pendingLibraryImages.set(id, size);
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
    http.get(mediaPaths.uploads, async ({ request }) => {
      const refused = await refuseRequest(request, expired, mockAccessCheck);
      if (refused !== null) {
        return refused;
      }
      return fixtureResponse(space.state === 'paused' ? uploadsPaused : uploadsOpen);
    }),
    http.get(mediaPaths.space, async ({ request }) => {
      const refused = await refuseAdmin(request, expired);
      return refused ?? HttpResponse.json({ space }, { headers: noStore });
    }),
    http.put(mediaPaths.space, async ({ request }) => {
      const refused = await refuseAdmin(request, expired);
      if (refused !== null) {
        return refused;
      }
      const data: unknown = await request.json().catch(() => null);
      if (!hasExactKeys(data, ['ceilingBytes', 'held'])) {
        return fixtureResponse(invalidInput);
      }
      const { ceilingBytes, held } = data;
      if (
        typeof ceilingBytes !== 'number' ||
        !Number.isInteger(ceilingBytes) ||
        ceilingBytes < spaceCeilingLimits.min ||
        ceilingBytes > spaceCeilingLimits.max ||
        typeof held !== 'boolean'
      ) {
        return fixtureResponse(invalidInput);
      }
      const state = stateOf(space.usedBytes, ceilingBytes, held);
      if (state === 'paused' && !held) {
        return fixtureResponse(ceilingTooLow);
      }
      const by = mockAccountOf(bearerToken(request))?.displayName ?? '';
      space = { ...space, ceilingBytes, held, state, lastDecision: { by, at: new Date().toISOString(), ceilingBytes, held } };
      return HttpResponse.json({ space }, { headers: noStore });
    }),
  ];
}

/** A live session of an admin passes (`null`); anyone else gets the access refusal or `forbidden.json`. */
async function refuseAdmin(request: Request, expired: boolean): Promise<Response | null> {
  const refused = await refuseRequest(request, expired, mockAccessCheck);
  if (refused !== null) {
    return refused;
  }
  const account = mockAccountOf(bearerToken(request));
  return account !== null && isMockAdmin(account) ? null : fixtureResponse(forbidden);
}
