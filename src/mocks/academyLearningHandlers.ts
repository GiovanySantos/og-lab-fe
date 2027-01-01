import { HttpResponse, delay, http } from 'msw';

import courseDefault from '../../contracts/academy/v1/course.default.json';
import courseFree from '../../contracts/academy/v1/course.free.json';
import lessonDefault from '../../contracts/academy/v1/lesson.default.json';
import lessonLocked from '../../contracts/academy/v1/lesson-locked.json';
import notFound from '../../contracts/academy/v1/not-found.json';
import progressCompleted from '../../contracts/academy/v1/progress.completed.json';
import progressCourseCompleted from '../../contracts/academy/v1/progress.course-completed.json';
import progressDefault from '../../contracts/academy/v1/progress.default.json';
import unavailable from '../../contracts/academy/v1/unavailable.json';
import { type CourseDetail, type LessonRow, parseCourseDetailResponse, parseLessonResponse } from '../features/academia/api/recordedCoursesContract';
import { type AccessCheck, mockAccessCheck, refuseRequest } from './accessCheck';
import { fixtureResponse, type SessionScenario } from './sessionHandlers';

/** `default`: the fixtures. `error`: every recorded-course member route answers 503. */
export type LearningScenario = 'default' | 'error';

const learningScenarios: readonly LearningScenario[] = ['default', 'error'];

export function readLearningScenario(value: string | null): LearningScenario {
  return learningScenarios.find((scenario) => scenario === value) ?? 'default';
}

const noStore = { 'Cache-Control': 'no-store' };

/** The two courses of the fixtures, read with the app's own validator. */
const courses: readonly CourseDetail[] = [courseDefault.body, courseFree.body].map((body) => parseCourseDetailResponse(body));
const fixtureLesson = parseLessonResponse(lessonDefault.body);

interface FoundLesson {
  readonly course: CourseDetail;
  readonly moduleIndex: number;
  readonly row: LessonRow;
}

function findLesson(lessonId: string): FoundLesson | null {
  for (const course of courses) {
    for (const [moduleIndex, module] of course.modules.entries()) {
      const row = module.lessons.find((lesson) => lesson.id === lessonId);
      if (row !== undefined) {
        return { course, moduleIndex, row };
      }
    }
  }
  return null;
}

/**
 * A lesson's page for a lesson of the course fixtures that `lesson.default.json` is not: built
 * from its course, as og-lab-be answers it (README, «The model», «Lesson»), with the fixture's
 * video address, since the mocks serve no video.
 */
function lessonBody({ course, moduleIndex, row }: FoundLesson) {
  const module = course.modules[moduleIndex];
  const nextModule = course.modules[moduleIndex + 1];
  const all = course.modules.flatMap((each) => each.lessons);
  const next = all[all.findIndex((lesson) => lesson.id === row.id) + 1];

  return {
    lesson: {
      id: row.id,
      number: row.number,
      title: row.title,
      summary: '',
      teacher: course.teacher,
      module: { id: module?.id ?? '', number: moduleIndex + 1, title: module?.title ?? '' },
      course: { id: course.id, title: course.title, progress: course.progress },
      durationSeconds: row.durationSeconds,
      positionSeconds: row.positionSeconds,
      completed: row.completed,
      supportText: null,
      siblings: module?.lessons ?? [],
      nextModule:
        nextModule === undefined
          ? null
          : { id: nextModule.id, number: moduleIndex + 2, title: nextModule.title, locked: nextModule.locked, lessons: nextModule.lessons },
      next: next === undefined ? null : { id: next.id, number: next.number, title: next.title, locked: next.locked },
      videoUrl: fixtureLesson.videoUrl,
    },
  };
}

/** The last lesson of its course: completing it completes the course (reading 6), in the mocks. */
function isLastLesson({ course, row }: FoundLesson): boolean {
  return course.modules.flatMap((module) => module.lessons).at(-1)?.id === row.id;
}

function idOf(params: Readonly<Record<string, string | readonly string[] | undefined>>): string {
  const id = params['id'];
  return typeof id === 'string' ? id : '';
}

/**
 * The members' recorded-course routes of academy v1 (`contracts/academy/v1/`): a course, a
 * lesson, progress and completion, from the fixtures. A progress past 90 % of the lesson or a
 * completion answers `progress.completed.json`, or `progress.course-completed.json` on a
 * course's last lesson; a locked lesson answers `lesson-locked.json`. The mocks keep no
 * progress between requests and serve no video (`not-found.json`).
 */
export function academyLearningHandlers(
  scenarios: { readonly learning: LearningScenario; readonly session?: SessionScenario } = { learning: 'default' },
  check: AccessCheck = mockAccessCheck,
) {
  const refuse = async (request: Request): Promise<Response | null> => {
    await delay();
    const refused = await refuseRequest(request, scenarios.session === 'expired', check);

    return refused ?? (scenarios.learning === 'error' ? fixtureResponse(unavailable) : null);
  };
  const completion = (found: FoundLesson) => fixtureResponse(isLastLesson(found) ? progressCourseCompleted : progressCompleted);

  return [
    http.get('/academy/courses/:id', async ({ request, params }) => {
      const refused = await refuse(request);
      const course = courses.find((each) => each.id === idOf(params));

      return refused ?? (course === undefined ? fixtureResponse(notFound) : HttpResponse.json({ course }, { headers: noStore }));
    }),
    http.get('/academy/lessons/:id', async ({ request, params }) => {
      const refused = await refuse(request);
      const found = findLesson(idOf(params));

      if (refused !== null) {
        return refused;
      }
      if (found === null) {
        return fixtureResponse(notFound);
      }
      if (found.row.locked) {
        return fixtureResponse(lessonLocked);
      }
      return found.row.id === fixtureLesson.id ? fixtureResponse(lessonDefault) : HttpResponse.json(lessonBody(found), { headers: noStore });
    }),
    http.put('/academy/lessons/:id/progress', async ({ request, params }) => {
      const refused = await refuse(request);
      const found = findLesson(idOf(params));
      const body: unknown = await request.json().catch(() => null);
      const position = typeof body === 'object' && body !== null && 'positionSeconds' in body ? body.positionSeconds : null;

      if (refused !== null) {
        return refused;
      }
      if (found === null) {
        return fixtureResponse(notFound);
      }
      if (found.row.locked) {
        return fixtureResponse(lessonLocked);
      }
      const watched = typeof position === 'number' && position >= found.row.durationSeconds * 0.9;
      return watched && !found.row.completed ? completion(found) : fixtureResponse(progressDefault);
    }),
    http.post('/academy/lessons/:id/complete', async ({ request, params }) => {
      const refused = await refuse(request);
      const found = findLesson(idOf(params));

      if (refused !== null) {
        return refused;
      }
      if (found === null) {
        return fixtureResponse(notFound);
      }
      return found.row.locked ? fixtureResponse(lessonLocked) : completion(found);
    }),
    http.get('/academy/videos/:id', () => fixtureResponse(notFound)),
  ];
}
