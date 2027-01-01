import { HttpResponse, http } from 'msw';

import adminAcademyDefault from '../../contracts/academy/v1/admin-academy.default.json';
import adminCourseDefault from '../../contracts/academy/v1/admin-course.default.json';
import courseEmpty from '../../contracts/academy/v1/course-empty.json';
import coverInvalid from '../../contracts/academy/v1/cover-invalid.json';
import invalidInput from '../../contracts/academy/v1/invalid-input.json';
import lastLesson from '../../contracts/academy/v1/last-lesson.json';
import moduleFull from '../../contracts/academy/v1/module-full.json';
import noContent from '../../contracts/academy/v1/no-content.json';
import notFound from '../../contracts/academy/v1/not-found.json';
import requestClosed from '../../contracts/academy/v1/request-closed.json';
import spaceFull from '../../contracts/academy/v1/space-full.json';
import stale from '../../contracts/academy/v1/stale.json';
import tooLarge from '../../contracts/academy/v1/too-large.json';
import unavailable from '../../contracts/academy/v1/unavailable.json';
import forbidden from '../../contracts/admin/v1/forbidden.json';
import audiencesDefault from '../../contracts/library/v1/audiences.default.json';
import {
  type AdminAcademyResponse,
  type AdminCourse,
  type AdminCourseSummary,
  type AdminLesson,
  type AdminModule,
  type AdminTrack,
  type CourseAudience,
  type VideoLimits,
  type VideoRequest,
  parseAdminAcademyResponse,
  parseAdminCourseResponse,
} from '../features/academia/api/recordedCoursesContract';
import { academyAdminPaths } from '../features/gestao/academia/academyAdminApi';
import { hasExactKeys } from '../lib/json';
import { mockAccessCheck, refuseRequest } from './accessCheck';
import { isMockAdmin } from './mockDirectory';
import { refuseBySecondFactor } from './secondFactorGate';
import { type ContractFixture, type SessionScenario, bearerToken, fixtureResponse, mockAccountOf } from './sessionHandlers';

/** `empty`: no track, course or request yet; `error`: every route answers 503. */
export type AcademyAdminScenario = 'default' | 'empty' | 'error';

const scenarios: readonly AcademyAdminScenario[] = ['default', 'empty', 'error'];

export function readAcademyAdminScenario(value: string | null): AcademyAdminScenario {
  return scenarios.find((scenario) => scenario === value) ?? 'default';
}

type TrackRecord = Omit<AdminTrack, 'courses'>;

interface AcademyState {
  space: AdminAcademyResponse['space'];
  limits: VideoLimits;
  requests: VideoRequest[];
  tracks: TrackRecord[];
  courses: Map<string, AdminCourse>;
  teachers: AdminAcademyResponse['teachers'];
  supportTexts: AdminAcademyResponse['supportTexts'];
}

const levelNames = new Map(audiencesDefault.body.levels.map((level) => [level.id, level.name]));
const noStore = { 'Cache-Control': 'no-store' };
const now = () => new Date().toISOString();

/** A course of the overview that the fixtures give only as a summary: one module, its lessons, the first ones with a ready video. */
function synthesize(summary: AdminCourseSummary, trackId: string | null, position: number | null, teachers: AcademyState['teachers']): AdminCourse {
  const teacher = teachers.find((person) => person.nickname === summary.teacher?.nickname) ?? null;
  const lessons = Array.from({ length: summary.lessons }, (_, index): AdminLesson => {
    const ready = index < summary.lessonsWithVideo;
    return {
      id: crypto.randomUUID(),
      number: `1.${String(index + 1)}`,
      title: `Aula ${String(index + 1)}`,
      summary: '',
      durationSeconds: ready ? 900 : null,
      teacher,
      supportText: null,
      videoState: ready ? 'ready' : null,
      visible: ready && summary.status === 'published',
      version: 1,
    };
  });
  return {
    id: summary.id,
    trackId,
    position,
    title: summary.title,
    description: '',
    teacher,
    progression: 'modulesInOrder',
    supportText: null,
    audience: null,
    coverUrl: null,
    status: summary.status,
    version: 1,
    publishedAt: summary.status === 'published' ? '2026-12-01T12:00:00.000Z' : null,
    updatedAt: '2026-12-01T12:00:00.000Z',
    modules: lessons.length === 0 ? [] : [{ id: crypto.randomUUID(), title: 'Módulo 1', version: 1, lessons }],
  };
}

function seed(scenario: AcademyAdminScenario): AcademyState {
  const overview = parseAdminAcademyResponse(adminAcademyDefault.body);
  const detailed = parseAdminCourseResponse(adminCourseDefault.body);
  const courses = new Map<string, AdminCourse>();

  if (scenario !== 'empty') {
    overview.tracks.forEach((track) => {
      track.courses.forEach((summary, index) => {
        courses.set(summary.id, summary.id === detailed.id ? detailed : synthesize(summary, track.id, index + 1, overview.teachers));
      });
    });
    overview.looseCourses.forEach((summary) => {
      courses.set(summary.id, synthesize(summary, null, null, overview.teachers));
    });
  }
  return {
    space: scenario === 'empty' ? { usedBytes: 0, ceilingBytes: overview.space.ceilingBytes, storedSeconds: 0, paused: false } : overview.space,
    limits: overview.limits,
    requests: scenario === 'empty' ? [] : [...overview.requests],
    tracks: scenario === 'empty' ? [] : overview.tracks.map((track) => ({
          id: track.id,
          title: track.title,
          description: track.description,
          levelId: track.levelId,
          levelName: track.levelName,
          status: track.status,
          version: track.version,
          publishedAt: track.publishedAt,
        })),
    courses,
    teachers: overview.teachers,
    supportTexts: overview.supportTexts,
  };
}

let state: AcademyState | null = null;
let seededAs: AcademyAdminScenario = 'default';

function store(scenario: AcademyAdminScenario): AcademyState {
  if (state === null || seededAs !== scenario) {
    state = seed(scenario);
    seededAs = scenario;
  }
  return state;
}

/** Back to the fixtures, between tests. */
export function resetMockAcademyAdmin(): void {
  state = null;
}

function summaryOf(course: AdminCourse): AdminCourseSummary {
  const lessons = course.modules.flatMap((module) => module.lessons);
  return {
    id: course.id,
    title: course.title,
    status: course.status,
    teacher: course.teacher === null ? null : { nickname: course.teacher.nickname },
    lessons: lessons.length,
    lessonsWithVideo: lessons.filter((lesson) => lesson.videoState === 'ready').length,
  };
}

function coursesOf(current: AcademyState, trackId: string): AdminCourse[] {
  return [...current.courses.values()].filter((course) => course.trackId === trackId).sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
}

function trackView(current: AcademyState, track: TrackRecord): AdminTrack {
  return { ...track, courses: coursesOf(current, track.id).map(summaryOf) };
}

function overviewOf(current: AcademyState): AdminAcademyResponse {
  const order = (request: VideoRequest) => (request.status === 'pending' ? 0 : 1);
  return {
    space: current.space,
    limits: current.limits,
    requests: current.requests
      .filter((request) => request.status === 'pending' || request.status === 'approved')
      .sort((a, b) => order(a) - order(b) || a.createdAt.localeCompare(b.createdAt)),
    tracks: current.tracks.map((track) => trackView(current, track)),
    looseCourses: [...current.courses.values()]
      .filter((course) => course.trackId === null)
      .map(summaryOf)
      .sort((a, b) => a.title.localeCompare(b.title)),
    teachers: current.teachers,
    supportTexts: current.supportTexts,
  };
}

/** Numbers lessons «course position.n» across the course, and keeps each track's positions 1…n. */
function renumber(course: AdminCourse): AdminCourse {
  let count = 0;
  return {
    ...course,
    modules: course.modules.map((module) => ({
      ...module,
      lessons: module.lessons.map((lesson) => {
        count += 1;
        return { ...lesson, number: `${String(course.position ?? 1)}.${String(count)}` };
      }),
    })),
  };
}

function compactTrack(current: AcademyState, trackId: string | null): void {
  if (trackId === null) {
    return;
  }
  coursesOf(current, trackId).forEach((course, index) => {
    current.courses.set(course.id, renumber({ ...course, position: index + 1 }));
  });
}

function move<T>(items: readonly T[], from: number, to: number): T[] {
  const next = [...items];
  const [item] = next.splice(from, 1);
  if (item !== undefined) {
    next.splice(Math.max(0, Math.min(to, next.length)), 0, item);
  }
  return next;
}

function saveCourse(current: AcademyState, course: AdminCourse, bump = true): AdminCourse {
  const saved = renumber(bump ? { ...course, version: course.version + 1, updatedAt: now() } : course);
  current.courses.set(saved.id, saved);
  return saved;
}

const courseAnswer = (course: AdminCourse, status = 200) => HttpResponse.json({ course }, { status, headers: noStore });

function findModule(current: AcademyState, id: string): { course: AdminCourse; module: AdminModule; index: number } | null {
  for (const course of current.courses.values()) {
    const index = course.modules.findIndex((module) => module.id === id);
    const module = course.modules[index];
    if (module !== undefined) {
      return { course, module, index };
    }
  }
  return null;
}

function findLesson(current: AcademyState, id: string): { course: AdminCourse; module: AdminModule; lesson: AdminLesson; index: number } | null {
  for (const course of current.courses.values()) {
    for (const module of course.modules) {
      const index = module.lessons.findIndex((lesson) => lesson.id === id);
      const lesson = module.lessons[index];
      if (lesson !== undefined) {
        return { course, module, lesson, index };
      }
    }
  }
  return null;
}

/** A published course keeps at least one visible lesson (reading 15: `last-lesson.json`). */
function leavesNoVisibleLesson(course: AdminCourse, removed: (lesson: AdminLesson) => boolean): boolean {
  const visible = course.modules.flatMap((module) => module.lessons).filter((lesson) => lesson.visible);
  return course.status === 'published' && visible.length > 0 && visible.every(removed);
}

async function body(request: Request, keys: readonly string[]): Promise<Readonly<Record<string, unknown>> | null> {
  const data: unknown = await request.json().catch(() => null);
  return hasExactKeys(data, keys) ? data : null;
}

const isText = (value: unknown): value is string => typeof value === 'string';
const isWhole = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 1;
const isIdOrNull = (value: unknown): value is string | null => value === null || typeof value === 'string';
const isTitle = (value: unknown): value is string => isText(value) && value.trim() !== '' && Array.from(value).length <= 80;

type Params = Readonly<Record<string, string | readonly string[] | undefined>>;
type Route = (request: Request, current: AcademyState, id: string) => Response | Promise<Response>;

function param(params: Params): string {
  const value = params['id'];
  return typeof value === 'string' ? value : '';
}

/**
 * `/admin/academy` of `contracts/academy/v1/` over an in-memory store seeded from the fixtures,
 * for development and tests: the checks every `/admin` route runs first (token, pending change,
 * admin role, second factor), then the route. No `delay()`, so tests can run them under fake
 * timers.
 */
export function academyAdminHandlers(options: { readonly academyAdmin: AcademyAdminScenario; readonly session?: SessionScenario }) {
  const on =
    (route: Route) =>
    async ({ request, params }: { readonly request: Request; readonly params: Params }) => {
      if (options.academyAdmin === 'error') {
        return fixtureResponse(unavailable);
      }

      const refused = await refuseRequest(request, options.session === 'expired', mockAccessCheck);
      if (refused !== null) {
        return refused;
      }

      const account = mockAccountOf(bearerToken(request));
      if (account === null || !isMockAdmin(account)) {
        return fixtureResponse(forbidden);
      }
      return refuseBySecondFactor(bearerToken(request), account.id) ?? route(request, store(options.academyAdmin), param(params));
    };
  const refuse = (fixture: ContractFixture) => fixtureResponse(fixture);

  return [
    http.get(academyAdminPaths.overview, on((_request, current) => HttpResponse.json(overviewOf(current), { headers: noStore }))),

    http.post(academyAdminPaths.tracks, on(async (request, current) => {
      const data = await body(request, ['title', 'description', 'levelId']);
      if (data === null || !isTitle(data['title']) || !isText(data['description']) || !isIdOrNull(data['levelId'])) {
        return refuse(invalidInput);
      }
      const levelId = data['levelId'];
      const track: TrackRecord = {
        id: crypto.randomUUID(),
        title: data['title'],
        description: data['description'],
        levelId,
        levelName: levelId === null ? null : (levelNames.get(levelId) ?? levelId),
        status: 'draft',
        version: 1,
        publishedAt: null,
      };
      current.tracks.push(track);
      return HttpResponse.json({ track: trackView(current, track) }, { status: 201, headers: noStore });
    })),
    http.patch(`${academyAdminPaths.overview}/tracks/:id`, on(async (request, current, id) => {
      const index = current.tracks.findIndex((track) => track.id === id);
      const track = current.tracks[index];
      if (track === undefined) {
        return refuse(notFound);
      }
      const data = await body(request, ['title', 'description', 'levelId', 'position', 'expectedVersion']);
      if (data === null || !isTitle(data['title']) || !isText(data['description']) || !isIdOrNull(data['levelId']) || !isWhole(data['position'])) {
        return refuse(invalidInput);
      }
      if (data['expectedVersion'] !== track.version) {
        return refuse(stale);
      }
      const levelId = data['levelId'];
      const saved: TrackRecord = {
        ...track,
        title: data['title'],
        description: data['description'],
        levelId,
        levelName: levelId === null ? null : (levelNames.get(levelId) ?? levelId),
        version: track.version + 1,
      };
      current.tracks = move(current.tracks.map((item) => (item.id === id ? saved : item)), index, data['position'] - 1);
      return HttpResponse.json({ track: trackView(current, saved) }, { headers: noStore });
    })),
    http.delete(`${academyAdminPaths.overview}/tracks/:id`, on((_request, current, id) => {
      if (!current.tracks.some((track) => track.id === id)) {
        return refuse(notFound);
      }
      current.tracks = current.tracks.filter((track) => track.id !== id);
      coursesOf(current, id).forEach((course) => {
        current.courses.set(course.id, renumber({ ...course, trackId: null, position: null }));
      });
      return new HttpResponse(null, { status: noContent.status, headers: noStore });
    })),
    ...(['publish', 'unpublish'] as const).map((action) =>
      http.post(`${academyAdminPaths.overview}/tracks/:id/${action}`, on((_request, current, id) => {
        const track = current.tracks.find((item) => item.id === id);
        if (track === undefined) {
          return refuse(notFound);
        }
        const saved: TrackRecord = {
          ...track,
          status: action === 'publish' ? 'published' : 'draft',
          publishedAt: action === 'publish' ? (track.publishedAt ?? now()) : track.publishedAt,
          version: track.version + 1,
        };
        current.tracks = current.tracks.map((item) => (item.id === id ? saved : item));
        return HttpResponse.json({ track: trackView(current, saved) }, { headers: noStore });
      })),
    ),

    http.post(academyAdminPaths.courses, on(async (request, current) => {
      const data = await body(request, ['trackId', 'title', 'description']);
      if (data === null || !isTitle(data['title']) || !isText(data['description']) || !isIdOrNull(data['trackId'])) {
        return refuse(invalidInput);
      }
      const trackId = data['trackId'];
      if (trackId !== null && !current.tracks.some((track) => track.id === trackId)) {
        return refuse(invalidInput);
      }
      const course: AdminCourse = {
        id: crypto.randomUUID(),
        trackId,
        position: trackId === null ? null : coursesOf(current, trackId).length + 1,
        title: data['title'],
        description: data['description'],
        teacher: null,
        progression: 'modulesInOrder',
        supportText: null,
        audience: null,
        coverUrl: null,
        status: 'draft',
        version: 1,
        publishedAt: null,
        updatedAt: now(),
        modules: [],
      };
      return courseAnswer(saveCourse(current, course, false), 201);
    })),
    http.get(`${academyAdminPaths.overview}/courses/:id`, on((_request, current, id) => {
      const course = current.courses.get(id);
      return course === undefined ? refuse(notFound) : courseAnswer(course);
    })),
    http.patch(`${academyAdminPaths.overview}/courses/:id`, on(async (request, current, id) => {
      const course = current.courses.get(id);
      if (course === undefined) {
        return refuse(notFound);
      }
      const data = await body(request, [
        'trackId',
        'position',
        'title',
        'description',
        'teacherId',
        'progression',
        'supportTextId',
        'audience',
        'expectedVersion',
      ]);
      if (
        data === null ||
        !isTitle(data['title']) ||
        !isText(data['description']) ||
        !isIdOrNull(data['trackId']) ||
        !isIdOrNull(data['teacherId']) ||
        !isIdOrNull(data['supportTextId']) ||
        (data['progression'] !== 'modulesInOrder' && data['progression'] !== 'free')
      ) {
        return refuse(invalidInput);
      }
      if (data['expectedVersion'] !== course.version) {
        return refuse(stale);
      }
      const trackId = data['trackId'];
      const teacherId = data['teacherId'];
      const supportTextId = data['supportTextId'];
      const audience = hasExactKeys(data['audience'], ['levelAndPlan', 'roleIds']) ? readAudience(data['audience']) : null;
      const siblings = trackId === null ? [] : coursesOf(current, trackId).filter((item) => item.id !== id);
      const wanted = isWhole(data['position']) ? data['position'] : siblings.length + 1;
      const saved = saveCourse(current, {
        ...course,
        trackId,
        position: trackId === null ? null : siblings.length + 1,
        title: data['title'],
        description: data['description'],
        teacher: current.teachers.find((teacher) => teacher.id === teacherId) ?? null,
        progression: data['progression'],
        supportText: current.supportTexts.find((text) => text.id === supportTextId) ?? null,
        audience,
      });
      if (trackId !== null) {
        move([...siblings, saved], siblings.length, wanted - 1).forEach((item, index) => {
          current.courses.set(item.id, renumber({ ...(current.courses.get(item.id) ?? item), position: index + 1 }));
        });
      }
      compactTrack(current, course.trackId);
      return courseAnswer(current.courses.get(id) ?? saved);
    })),
    http.delete(`${academyAdminPaths.overview}/courses/:id`, on((_request, current, id) => {
      const course = current.courses.get(id);
      if (course === undefined) {
        return refuse(notFound);
      }
      current.courses.delete(id);
      compactTrack(current, course.trackId);
      return new HttpResponse(null, { status: noContent.status, headers: noStore });
    })),
    ...(['publish', 'unpublish'] as const).map((action) =>
      http.post(`${academyAdminPaths.overview}/courses/:id/${action}`, on((_request, current, id) => {
        const course = current.courses.get(id);
        if (course === undefined) {
          return refuse(notFound);
        }
        const publish = action === 'publish';
        if (publish && !course.modules.some((module) => module.lessons.some((lesson) => lesson.videoState === 'ready'))) {
          return refuse(courseEmpty);
        }
        return courseAnswer(
          saveCourse(current, {
            ...course,
            status: publish ? 'published' : 'draft',
            publishedAt: publish ? (course.publishedAt ?? now()) : course.publishedAt,
            modules: course.modules.map((module) => ({
              ...module,
              lessons: module.lessons.map((lesson) => ({ ...lesson, visible: publish && lesson.videoState === 'ready' })),
            })),
          }),
        );
      })),
    ),
    http.put(`${academyAdminPaths.overview}/courses/:id/cover`, on(async (request, current, id) => {
      const course = current.courses.get(id);
      if (course === undefined) {
        return refuse(notFound);
      }
      const type = request.headers.get('Content-Type') ?? '';
      const bytes = await request.arrayBuffer();
      if (bytes.byteLength > 5 * 1_048_576) {
        return refuse(tooLarge);
      }
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(type) || bytes.byteLength === 0) {
        return refuse(coverInvalid);
      }
      return courseAnswer(saveCourse(current, { ...course, coverUrl: `/media/images/${crypto.randomUUID()}` }));
    })),

    http.post(`${academyAdminPaths.overview}/courses/:id/modules`, on(async (request, current, id) => {
      const course = current.courses.get(id);
      if (course === undefined) {
        return refuse(notFound);
      }
      const data = await body(request, ['title']);
      if (data === null || !isTitle(data['title'])) {
        return refuse(invalidInput);
      }
      const module: AdminModule = { id: crypto.randomUUID(), title: data['title'], version: 1, lessons: [] };
      return courseAnswer(saveCourse(current, { ...course, modules: [...course.modules, module] }), 201);
    })),
    http.patch(`${academyAdminPaths.overview}/modules/:id`, on(async (request, current, id) => {
      const found = findModule(current, id);
      if (found === null) {
        return refuse(notFound);
      }
      const data = await body(request, ['title', 'position', 'expectedVersion']);
      if (data === null || !isTitle(data['title']) || !isWhole(data['position'])) {
        return refuse(invalidInput);
      }
      if (data['expectedVersion'] !== found.module.version) {
        return refuse(stale);
      }
      const renamed = { ...found.module, title: data['title'], version: found.module.version + 1 };
      const modules = move(found.course.modules.map((module) => (module.id === id ? renamed : module)), found.index, data['position'] - 1);
      return courseAnswer(saveCourse(current, { ...found.course, modules }));
    })),
    http.delete(`${academyAdminPaths.overview}/modules/:id`, on((_request, current, id) => {
      const found = findModule(current, id);
      if (found === null) {
        return refuse(notFound);
      }
      if (leavesNoVisibleLesson(found.course, (lesson) => found.module.lessons.includes(lesson))) {
        return refuse(lastLesson);
      }
      return courseAnswer(saveCourse(current, { ...found.course, modules: found.course.modules.filter((module) => module.id !== id) }));
    })),

    http.post(`${academyAdminPaths.overview}/modules/:id/lessons`, on(async (request, current, id) => {
      const found = findModule(current, id);
      if (found === null) {
        return refuse(notFound);
      }
      const data = await body(request, ['title', 'summary', 'supportTextId']);
      if (data === null || !isTitle(data['title']) || !isText(data['summary']) || !isIdOrNull(data['supportTextId'])) {
        return refuse(invalidInput);
      }
      if (found.module.lessons.length >= current.limits.maxVideosPerModule) {
        return refuse(moduleFull);
      }
      const lesson: AdminLesson = {
        id: crypto.randomUUID(),
        number: '1.1',
        title: data['title'],
        summary: data['summary'],
        durationSeconds: null,
        teacher: null,
        supportText: null,
        videoState: null,
        visible: false,
        version: 1,
      };
      const modules = found.course.modules.map((module) => (module.id === id ? { ...module, lessons: [...module.lessons, lesson] } : module));
      return courseAnswer(saveCourse(current, { ...found.course, modules }), 201);
    })),
    http.patch(`${academyAdminPaths.overview}/lessons/:id`, on(async (request, current, id) => {
      const found = findLesson(current, id);
      if (found === null) {
        return refuse(notFound);
      }
      const data = await body(request, ['moduleId', 'position', 'title', 'summary', 'supportTextId', 'expectedVersion']);
      if (data === null || !isTitle(data['title']) || !isText(data['summary']) || !isWhole(data['position']) || data['moduleId'] !== found.module.id) {
        return refuse(invalidInput);
      }
      if (data['expectedVersion'] !== found.lesson.version) {
        return refuse(stale);
      }
      const saved = { ...found.lesson, title: data['title'], summary: data['summary'], version: found.lesson.version + 1 };
      const lessons = move(found.module.lessons.map((lesson) => (lesson.id === id ? saved : lesson)), found.index, data['position'] - 1);
      const modules = found.course.modules.map((module) => (module.id === found.module.id ? { ...module, lessons } : module));
      return courseAnswer(saveCourse(current, { ...found.course, modules }));
    })),
    http.delete(`${academyAdminPaths.overview}/lessons/:id`, on((_request, current, id) => {
      const found = findLesson(current, id);
      if (found === null) {
        return refuse(notFound);
      }
      if (leavesNoVisibleLesson(found.course, (lesson) => lesson.id === id)) {
        return refuse(lastLesson);
      }
      const modules = found.course.modules.map((module) => ({ ...module, lessons: module.lessons.filter((lesson) => lesson.id !== id) }));
      return courseAnswer(saveCourse(current, { ...found.course, modules }));
    })),

    http.post(`${academyAdminPaths.overview}/video-requests/:id/approve`, on((_request, current, id) => {
      const request = current.requests.find((item) => item.id === id);
      if (request === undefined) {
        return refuse(notFound);
      }
      if (request.status !== 'pending') {
        return refuse(requestClosed);
      }
      if (current.space.usedBytes + request.sizeBytes > current.space.ceilingBytes) {
        return refuse(spaceFull);
      }
      const found = findModule(current, request.moduleId);
      if (found !== null && found.module.lessons.length >= current.limits.maxVideosPerModule) {
        return refuse(moduleFull);
      }
      const decidedAt = now();
      const approved: VideoRequest = {
        ...request,
        status: 'approved',
        decidedAt,
        expiresAt: new Date(Date.parse(decidedAt) + 7 * 86_400_000).toISOString(),
        lessonId: crypto.randomUUID(),
      };
      current.requests = current.requests.map((item) => (item.id === id ? approved : item));
      return HttpResponse.json({ request: approved }, { headers: noStore });
    })),
    http.post(`${academyAdminPaths.overview}/video-requests/:id/refuse`, on(async (request, current, id) => {
      const found = current.requests.find((item) => item.id === id);
      if (found === undefined) {
        return refuse(notFound);
      }
      const data = await body(request, ['reason']);
      if (data === null || !(data['reason'] === null || (isText(data['reason']) && data['reason'].trim() !== ''))) {
        return refuse(invalidInput);
      }
      if (found.status !== 'pending' && found.status !== 'approved') {
        return refuse(requestClosed);
      }
      const refused: VideoRequest = { ...found, status: 'refused', reason: data['reason'], expiresAt: null, decidedAt: now() };
      current.requests = current.requests.map((item) => (item.id === id ? refused : item));
      return HttpResponse.json({ request: refused }, { headers: noStore });
    })),
    http.put(academyAdminPaths.limits, on(async (request, current) => {
      const data = await body(request, ['maxDurationSeconds', 'maxSizeBytes', 'maxVideosPerModule']);
      const duration = data?.['maxDurationSeconds'];
      const size = data?.['maxSizeBytes'];
      const lessons = data?.['maxVideosPerModule'];
      if (
        !isWhole(duration) || duration < 60 || duration > 7200 ||
        !isWhole(size) || size < 10_485_760 || size > 1_610_612_736 ||
        !isWhole(lessons) || lessons > 30
      ) {
        return refuse(invalidInput);
      }
      current.limits = { maxDurationSeconds: duration, maxSizeBytes: size, maxVideosPerModule: lessons };
      return HttpResponse.json({ limits: current.limits }, { headers: noStore });
    })),
  ];
}

function readAudience(value: Readonly<Record<string, unknown>>): CourseAudience | null {
  const rule = value['levelAndPlan'];
  const roleIds = Array.isArray(value['roleIds']) ? value['roleIds'].filter(isText) : [];
  const levelAndPlan =
    hasExactKeys(rule, ['minLevelId', 'minPlanId']) && isText(rule['minLevelId']) && isText(rule['minPlanId'])
      ? { minLevelId: rule['minLevelId'], minPlanId: rule['minPlanId'] }
      : null;
  return levelAndPlan === null && roleIds.length === 0 ? null : { levelAndPlan, roleIds };
}

/** The mock's state, for tests that check what a write left behind. */
export function mockAcademyAdminState(): AcademyState {
  return store(seededAs);
}
