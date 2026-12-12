import { HttpResponse, delay, http } from 'msw';

import courseEmpty from '../../contracts/academy/v1/course-empty.json';
import coursesEmpty from '../../contracts/academy/v1/courses.empty.json';
import coursesError from '../../contracts/academy/v1/courses.error.json';
import invalidInput from '../../contracts/academy/v1/invalid-input.json';
import lastLesson from '../../contracts/academy/v1/last-lesson.json';
import noContent from '../../contracts/academy/v1/no-content.json';
import notFound from '../../contracts/academy/v1/not-found.json';
import notSetUp from '../../contracts/academy/v1/admin-courses.not-set-up.json';
import adminCoursesDefault from '../../contracts/academy/v1/admin-courses.default.json';
import stale from '../../contracts/academy/v1/stale.json';
import videoCheck from '../../contracts/academy/v1/video-check.default.json';
import videoNotPlayable from '../../contracts/academy/v1/video-not-playable.json';
import videoNotReady from '../../contracts/academy/v1/video-not-ready.json';
import videoNotShared from '../../contracts/academy/v1/video-not-shared.json';
import videoPublic from '../../contracts/academy/v1/video-public.json';
import videoUnavailable from '../../contracts/academy/v1/video-unavailable.json';
import adminForbidden from '../../contracts/admin/v1/forbidden.json';
import { academyPaths, coursePaths } from '../features/academia/api/academyQueries';
import type { Stretch } from '../features/academia/player/watchedStretches';
import { adminCoursePaths } from '../features/gestao/courses/coursesApi';
import type { AdminLesson } from '../features/gestao/courses/coursesContract';
import { hasExactKeys, isRecord } from '../lib/json';
import { mockAccessCheck, refuseRequest } from './accessCheck';
import * as store from './coursesStore';
import { isMockAdmin } from './mockDirectory';
import {
  type ContractFixture,
  type SessionScenario,
  bearerToken,
  fixtureResponse,
  mockAccountOf,
  noContentResponse,
} from './sessionHandlers';

/** `empty`: no course at all; `error`: every course route answers 503. */
export type CoursesScenario = 'default' | 'empty' | 'error';

/**
 * The pasted link's answer. `default` reads it from the link: one holding `privado`,
 * `documento`, `processando` or `publico` is refused that way. `error`: Google never answers;
 * `not-set-up`: this environment has no Drive key.
 */
export type VideosScenario = 'default' | 'error' | 'not-set-up';

const videosScenarios: readonly VideosScenario[] = ['default', 'error', 'not-set-up'];

export function readVideosScenario(value: string | null): VideosScenario {
  return videosScenarios.find((scenario) => scenario === value) ?? 'default';
}

type Params = Readonly<Record<string, string | readonly string[] | undefined>>;

interface Call {
  readonly request: Request;
  readonly id: string;
  readonly accountId: string;
}

type Route = (call: Call) => Response | Promise<Response>;

export interface CoursesScenarios {
  readonly courses: CoursesScenario;
  readonly videos?: VideosScenario;
  readonly session?: SessionScenario | undefined;
}

function json(body: unknown, status = 200) {
  return new HttpResponse(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

/** A route's pattern from its path builder, which escapes the `:` of `:id`. */
function at(path: (id: string) => string): string {
  return path(':id').replace('%3A', ':');
}

const refusals: Readonly<Record<store.CourseRefusal, ContractFixture>> = { notFound, courseEmpty, lastLesson, stale };

function answer(outcome: store.CourseOutcome) {
  return outcome.ok ? json({ course: outcome.course }) : fixtureResponse(refusals[outcome.refusal]);
}

async function read(request: Request, keys: readonly string[]): Promise<Readonly<Record<string, unknown>> | null> {
  const data: unknown = await request.json().catch(() => null);
  return hasExactKeys(data, keys) ? data : null;
}

/** A title or description as the server stores it, or `null` when it would refuse it. */
function text(value: unknown, min: number, max: number): string | null {
  const clean = typeof value === 'string' ? value.normalize('NFC').trim() : null;
  return clean !== null && clean.length >= min && clean.length <= max ? clean : null;
}

function cover(value: unknown): string | null | undefined {
  return value === null || (typeof value === 'string' && /^[A-Za-z0-9+/]+={0,2}$/.test(value)) ? value : undefined;
}

function isStretch(value: unknown): value is Stretch {
  return (
    isRecord(value) && typeof value['from'] === 'number' && typeof value['to'] === 'number' && value['from'] < value['to']
  );
}

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const drivePattern =/^https:\/\/drive\.google\.com\/(?:file\/d\/|open\?id=)([\w-]{10,100})/;

/** The file behind a link, or the answer that refuses it. */
function video(videoUrl: unknown, scenario: VideosScenario): Omit<AdminLesson, 'id' | 'title'> | ContractFixture {
  if (scenario !== 'default') {
    return videoUnavailable;
  }
  const fileId = typeof videoUrl === 'string' ? drivePattern.exec(videoUrl)?.[1] : undefined;

  if (fileId === undefined) {
    return invalidInput;
  }
  const refused = (
    [
      ['privado', videoNotShared],
      ['documento', videoNotPlayable],
      ['processando', videoNotReady],
      ['publico', videoPublic],
    ] as const
  ).find(([word]) => fileId.includes(word));

  return (
    refused?.[1] ?? {
      videoName: videoCheck.body.video.name,
      durationSeconds: videoCheck.body.video.durationSeconds,
      videoUrl: `https://drive.google.com/file/d/${fileId}/view`,
    }
  );
}

/**
 * The course routes of `contracts/academy/v1/`, a member's and the management's over the same
 * courses, so a course published in «Gestão» shows in the Academia OG. The video itself has no
 * mock: the player then says it is unavailable.
 */
export function coursesHandlers({ courses, videos = 'default', session = 'default' }: CoursesScenarios) {
  const guarded =
    (adminOnly: boolean, route: Route) =>
    async ({ request, params }: { readonly request: Request; readonly params: Params }) => {
      await delay();
      const refused = await refuseRequest(request, session === 'expired', mockAccessCheck);

      if (refused !== null) {
        return refused;
      }
      if (courses === 'error') {
        return fixtureResponse(coursesError);
      }

      const account = mockAccountOf(bearerToken(request));

      if (account === null || (adminOnly && !isMockAdmin(account))) {
        return fixtureResponse(adminForbidden);
      }
      const { id = '' } = params;

      if (typeof id !== 'string' || (id !== '' && !uuidPattern.test(id))) {
        return fixtureResponse(invalidInput);
      }
      return route({ request, id, accountId: account.id });
    };
  const member = (route: Route) => guarded(false, route);
  const admin = (route: Route) => guarded(true, route);

  const lessonRoute = (route: (call: Call, lesson: AdminLesson) => Response | Promise<Response>) =>
    member((call) => {
      const lesson = store.publishedLesson(call.id);
      return lesson === null ? fixtureResponse(notFound) : route(call, lesson);
    });

  const saveLesson = (save: (id: string, lesson: Omit<AdminLesson, 'id'>) => store.CourseOutcome) =>
    admin(async ({ request, id }) => {
      const data = await read(request, ['title', 'videoUrl']);
      const title = text(data?.['title'], 1, 80);
      const file = video(data?.['videoUrl'], videos);

      if (title === null) {
        return fixtureResponse(invalidInput);
      }
      return 'status' in file ? fixtureResponse(file) : answer(save(id, { ...file, title }));
    });

  return [
    http.get(academyPaths.courses, member(({ accountId }) =>
      json(courses === 'empty' ? coursesEmpty.body : store.memberCourses(accountId)),
    )),
    http.get(at(coursePaths.course), member(({ id, accountId }) => {
      const course = store.memberCourse(id, accountId);
      return course === null ? fixtureResponse(notFound) : json({ course });
    })),
    http.get(at(coursePaths.cover), member(({ id }) => {
      const photo = store.courseCover(id, true);
      return photo === null ? fixtureResponse(notFound) : json({ cover: photo });
    })),
    http.post(at(coursePaths.playback), lessonRoute(({ id }) =>
      videos === 'default' ? json({ playback: { videoUrl: coursePaths.video(id) } }) : fixtureResponse(videoUnavailable),
    )),
    http.get(at(coursePaths.video), () => fixtureResponse(videoUnavailable)),
    http.put(at(coursePaths.progress), lessonRoute(async ({ request, accountId }, lesson) => {
      const data = await read(request, ['positionSeconds', 'stretches']);
      const position = data?.['positionSeconds'];
      const stretches = data?.['stretches'];

      return typeof position === 'number' && position >= 0 && Array.isArray(stretches) && stretches.length <= 50 && stretches.every(isStretch)
        ? json({ progress: store.reportProgress(accountId, lesson, position, stretches) })
        : fixtureResponse(invalidInput);
    })),
    http.put(at(coursePaths.completion), lessonRoute(async ({ request, accountId }, lesson) => {
      const completed = (await read(request, ['completed']))?.['completed'];
      return typeof completed === 'boolean'
        ? json({ progress: store.setCompletion(accountId, lesson, completed) })
        : fixtureResponse(invalidInput);
    })),

    http.get(adminCoursePaths.courses, admin(() =>
      json({
        courses: courses === 'empty' ? [] : store.adminCourses(),
        driveAccount: videos === 'not-set-up' ? notSetUp.body.driveAccount : adminCoursesDefault.body.driveAccount,
      }),
    )),
    http.post(adminCoursePaths.courses, admin(async ({ request }) => {
      const data = await read(request, ['title', 'description', 'coverJpegBase64']);
      const title = text(data?.['title'], 1, 80);
      const description = text(data?.['description'], 0, 240);
      const photo = cover(data?.['coverJpegBase64']);

      if (title === null || description === null || photo === undefined) {
        return fixtureResponse(invalidInput);
      }
      return json({ course: store.createCourse(title, description, photo) }, 201);
    })),
    http.patch(at(adminCoursePaths.course), admin(async ({ request, id }) => {
      const data: unknown = await request.json().catch(() => null);
      const changesCover = hasExactKeys(data, ['title', 'description', 'coverJpegBase64']);

      if (!changesCover && !hasExactKeys(data, ['title', 'description'])) {
        return fixtureResponse(invalidInput);
      }
      const title = text(data['title'], 1, 80);
      const description = text(data['description'], 0, 240);
      const photo = cover(data['coverJpegBase64']);

      return title === null || description === null || (changesCover && photo === undefined)
        ? fixtureResponse(invalidInput)
        : answer(store.updateCourse(id, title, description, photo));
    })),
    http.delete(at(adminCoursePaths.course), admin(({ id }) =>
      store.deleteCourse(id) ? noContentResponse(noContent) : fixtureResponse(notFound),
    )),
    http.get(at(adminCoursePaths.cover), admin(({ id }) => {
      const photo = store.courseCover(id, false);
      return photo === null ? fixtureResponse(notFound) : json({ cover: photo });
    })),
    http.put(at(adminCoursePaths.status), admin(async ({ request, id }) => {
      const status = (await read(request, ['status']))?.['status'];
      return status === 'draft' || status === 'published' ? answer(store.setCourseStatus(id, status)) : fixtureResponse(invalidInput);
    })),
    http.post(at(adminCoursePaths.lessons), saveLesson(store.addLesson)),
    http.patch(at(adminCoursePaths.lesson), saveLesson(store.updateLesson)),
    http.delete(at(adminCoursePaths.lesson), admin(({ id }) => answer(store.deleteLesson(id)))),
    http.put(at(adminCoursePaths.lessonOrder), admin(async ({ request, id }) => {
      const ids = (await read(request, ['lessonIds']))?.['lessonIds'];
      return Array.isArray(ids) && ids.every((item) => typeof item === 'string')
        ? answer(store.reorderLessons(id, ids))
        : fixtureResponse(invalidInput);
    })),
    http.post(adminCoursePaths.videoCheck, admin(async ({ request }) => {
      const file = video((await read(request, ['videoUrl']))?.['videoUrl'], videos);
      return 'status' in file ? fixtureResponse(file) : json({ video: { name: file.videoName, durationSeconds: file.durationSeconds } });
    })),
  ];
}
