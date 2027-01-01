import { HttpResponse, delay, http } from 'msw';

import forbidden from '../../contracts/academy/v1/forbidden.json';
import invalidInput from '../../contracts/academy/v1/invalid-input.json';
import noContent from '../../contracts/academy/v1/no-content.json';
import notFound from '../../contracts/academy/v1/not-found.json';
import partsMissing from '../../contracts/academy/v1/parts-missing.json';
import requestClosed from '../../contracts/academy/v1/request-closed.json';
import spaceFull from '../../contracts/academy/v1/space-full.json';
import teachingDefault from '../../contracts/academy/v1/teaching.default.json';
import teachingFirstTime from '../../contracts/academy/v1/teaching.first-time.json';
import teachingPaused from '../../contracts/academy/v1/teaching.paused.json';
import termRequired from '../../contracts/academy/v1/term-required.json';
import uploadReady from '../../contracts/academy/v1/upload.ready.json';
import uploadReserved from '../../contracts/academy/v1/upload.reserved.json';
import unavailable from '../../contracts/academy/v1/unavailable.json';
import videoInvalid from '../../contracts/academy/v1/video-invalid.json';
import {
  type TeachingResponse,
  type VideoRequest,
  parseTeachingResponse,
} from '../features/academia/api/recordedCoursesContract';
import { teachingPaths } from '../features/academia/cursos/enviar/teachingApi';
import { isRecord } from '../lib/json';
import { type AccessCheck, mockAccessCheck, refuseRequest } from './accessCheck';
import { fixtureResponse, noContentResponse } from './sessionHandlers';
import type { SessionScenario } from './sessionHandlers';

/** `GET /academy/teaching`'s fixture, or `forbidden` for an account that is not a Mestre. */
export type TeachingScenario = 'default' | 'first-time' | 'paused' | 'forbidden' | 'error';
/** How `complete` answers: `ready`, or `invalid` (`video-invalid.json`, `notFaststart`). */
export type TeachingUploadScenario = 'ready' | 'invalid';

const teachingScenarios: readonly TeachingScenario[] = ['default', 'first-time', 'paused', 'forbidden', 'error'];
const uploadScenarios: readonly TeachingUploadScenario[] = ['ready', 'invalid'];

export function readTeachingScenario(value: string | null): TeachingScenario {
  return teachingScenarios.find((scenario) => scenario === value) ?? 'default';
}

export function readTeachingUploadScenario(value: string | null): TeachingUploadScenario {
  return uploadScenarios.find((scenario) => scenario === value) ?? 'ready';
}

export interface TeachingScenarios {
  readonly teaching: TeachingScenario;
  readonly upload?: TeachingUploadScenario;
  readonly session?: SessionScenario;
}

const teachingFixtures = {
  default: teachingDefault,
  'first-time': teachingFirstTime,
  paused: teachingPaused,
} as const;

interface MockUpload {
  readonly requestId: string;
  readonly partSize: number;
  readonly partCount: number;
  readonly sizeBytes: number;
  readonly parts: Set<number>;
}

/** The mock's state: the teaching page, changed by the requests and uploads made against it. */
interface TeachingState {
  teaching: TeachingResponse;
  readonly uploads: Map<string, MockUpload>;
}

function initialState(scenario: TeachingScenario): TeachingState | null {
  if (scenario === 'forbidden' || scenario === 'error') {
    return null;
  }
  return { teaching: parseTeachingResponse(teachingFixtures[scenario].body), uploads: new Map() };
}

function withRequest(state: TeachingState, id: string, change: (request: VideoRequest) => VideoRequest): void {
  state.teaching = {
    ...state.teaching,
    requests: state.teaching.requests.map((request) => (request.id === id ? change(request) : request)),
  };
}

function isWhole(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

/**
 * The teachers' routes of academy v1 (`contracts/academy/v1/`), over the teaching fixtures: a
 * request is added as `pending`; a reservation answers `upload.reserved.json`'s part size with
 * the count for the size asked; each part must have exactly its size; `complete` answers
 * `upload.ready.json` (or `video-invalid.json`) once every part arrived. The state lives in the
 * handlers, so a page reload of the dev server starts from the fixture again.
 */
export function academyTeachingHandlers(scenarios: TeachingScenarios, check: AccessCheck = mockAccessCheck) {
  const expired = scenarios.session === 'expired';
  const uploadScenario = scenarios.upload ?? 'ready';
  const state = initialState(scenarios.teaching);

  /** The refusal of this request, or the state it may use. */
  const guard = async (request: Request): Promise<Response | TeachingState> => {
    await delay();
    const refused = await refuseRequest(request, expired, check);
    if (refused !== null) {
      return refused;
    }
    if (scenarios.teaching === 'error') {
      return fixtureResponse(unavailable);
    }
    return state ?? fixtureResponse(forbidden);
  };

  return [
    http.get(teachingPaths.teaching, async ({ request }) => {
      const live = await guard(request);
      return live instanceof Response ? live : HttpResponse.json(live.teaching, { headers: { 'Cache-Control': 'no-store' } });
    }),

    http.post(teachingPaths.videoRequests, async ({ request }) => {
      const state = await guard(request);
      if (state instanceof Response) {
        return state;
      }
      const body: unknown = await request.json().catch(() => null);
      if (!isRecord(body)) {
        return fixtureResponse(invalidInput);
      }
      if (state.teaching.space.paused) {
        return fixtureResponse(spaceFull);
      }
      if (!state.teaching.termAccepted && body['acceptTerm'] !== true) {
        return fixtureResponse(termRequired);
      }
      const course = state.teaching.courses.find((item) => item.id === body['courseId']);
      const module = course?.modules.find((item) => item.id === body['moduleId']);
      const { title, summary, durationSeconds, sizeBytes } = body;
      if (
        course === undefined ||
        module === undefined ||
        typeof title !== 'string' ||
        typeof summary !== 'string' ||
        !isWhole(durationSeconds) ||
        !isWhole(sizeBytes)
      ) {
        return fixtureResponse(invalidInput);
      }
      const created: VideoRequest = {
        id: crypto.randomUUID(),
        teacher: { id: '0e5c8a11-2b3d-4c4e-9f5a-6b7c8d9e0a01', nickname: 'prof_ana' },
        courseId: course.id,
        courseTitle: course.title,
        moduleId: module.id,
        moduleTitle: module.title,
        lessonNumber: `1.${String(module.lessons + 1)}`,
        title,
        summary,
        durationSeconds,
        sizeBytes,
        status: 'pending',
        reason: null,
        expiresAt: null,
        lessonId: null,
        videoId: null,
        videoState: null,
        createdAt: new Date().toISOString(),
        decidedAt: null,
      };
      state.teaching = { ...state.teaching, termAccepted: true, requests: [created, ...state.teaching.requests] };
      return HttpResponse.json({ request: created }, { status: 201, headers: { 'Cache-Control': 'no-store' } });
    }),

    http.delete(`${teachingPaths.videoRequests}/:id`, async ({ request, params }) => {
      const state = await guard(request);
      if (state instanceof Response) {
        return state;
      }
      const found = state.teaching.requests.find((item) => item.id === params['id']);
      if (found === undefined) {
        return fixtureResponse(notFound);
      }
      if (found.status !== 'pending' && found.status !== 'approved') {
        return fixtureResponse(requestClosed);
      }
      withRequest(state, found.id, (item) => ({ ...item, status: 'cancelled', expiresAt: null, videoId: null, videoState: null }));
      return noContentResponse(noContent);
    }),

    http.post(`${teachingPaths.videoRequests}/:id/upload`, async ({ request, params }) => {
      const state = await guard(request);
      if (state instanceof Response) {
        return state;
      }
      const found = state.teaching.requests.find((item) => item.id === params['id']);
      if (found === undefined) {
        return fixtureResponse(notFound);
      }
      if (found.status !== 'approved') {
        return fixtureResponse(requestClosed);
      }
      const body: unknown = await request.json().catch(() => null);
      const sizeBytes = isRecord(body) ? body['sizeBytes'] : null;
      if (!isWhole(sizeBytes)) {
        return fixtureResponse(invalidInput);
      }
      const partSize = uploadReserved.body.partSize;
      const partCount = Math.max(1, Math.ceil(sizeBytes / partSize));
      const videoId = crypto.randomUUID();
      state.uploads.set(videoId, { requestId: found.id, partSize, partCount, sizeBytes, parts: new Set() });
      withRequest(state, found.id, (item) => ({ ...item, videoId, videoState: 'uploading' }));
      return HttpResponse.json({ videoId, partSize, partCount }, { headers: { 'Cache-Control': 'no-store' } });
    }),

    http.put('/academy/uploads/:videoId/parts/:part', async ({ request, params }) => {
      const state = await guard(request);
      if (state instanceof Response) {
        return state;
      }
      const upload = state.uploads.get(String(params['videoId']));
      if (upload === undefined) {
        return fixtureResponse(notFound);
      }
      const part = Number(params['part']);
      const bytes = (await request.arrayBuffer()).byteLength;
      const expected = part === upload.partCount ? upload.sizeBytes - upload.partSize * (upload.partCount - 1) : upload.partSize;
      if (!Number.isInteger(part) || part < 1 || part > upload.partCount || bytes !== expected) {
        return fixtureResponse(invalidInput);
      }
      // Part 1 holds the index the server cleans the file by: a later part waits for it (reading 13).
      if (part > 1 && !upload.parts.has(1)) {
        return fixtureResponse(partsMissing);
      }
      upload.parts.add(part);
      return noContentResponse(noContent);
    }),

    http.post('/academy/uploads/:videoId/complete', async ({ request, params }) => {
      const state = await guard(request);
      if (state instanceof Response) {
        return state;
      }
      const videoId = String(params['videoId']);
      const upload = state.uploads.get(videoId);
      if (upload === undefined) {
        return fixtureResponse(notFound);
      }
      if (upload.parts.size < upload.partCount) {
        return fixtureResponse(partsMissing);
      }
      state.uploads.delete(videoId);
      if (uploadScenario === 'invalid') {
        withRequest(state, upload.requestId, (item) => ({ ...item, videoId: null, videoState: null }));
        return fixtureResponse(videoInvalid);
      }
      withRequest(state, upload.requestId, (item) => ({ ...item, status: 'uploaded', expiresAt: null, videoState: 'ready' }));
      return fixtureResponse(uploadReady);
    }),

    http.delete('/academy/uploads/:videoId', async ({ request, params }) => {
      const state = await guard(request);
      if (state instanceof Response) {
        return state;
      }
      const videoId = String(params['videoId']);
      const upload = state.uploads.get(videoId);
      if (upload === undefined) {
        return fixtureResponse(notFound);
      }
      state.uploads.delete(videoId);
      withRequest(state, upload.requestId, (item) => ({ ...item, videoId: null, videoState: null }));
      return noContentResponse(noContent);
    }),
  ];
}
