import { useId } from 'react';
import { useParams } from 'react-router';

import { ButtonLink } from '../../components/ButtonLink';
import { PageTitle } from '../../components/PageTitle';
import { ProgressBar } from '../../components/ProgressBar';
import { Tile, TileTitle } from '../../components/Tile';
import { TileBackLink } from '../../components/TileBackLink';
import { academiaPath, lessonPagePath } from './academiaPaths';
import type { CoursePage } from './api/academyContract';
import { useCourse, useCourses, useCover } from './api/academyQueries';
import { CourseUnavailable } from './CourseUnavailable';
import { courseActionText, courseProgressText, nextLesson } from './courseText';
import { LessonList } from './LessonList';

/**
 * One course (docs/specs/courses.md): from `md` the course on the left, over its cover photo
 * when it has one, and its lessons on the right, both as tall as the window.
 */
export function CourseDetailPage() {
  const { courseId = '' } = useParams();
  const course = useCourse(courseId);

  if (course.data === undefined) {
    return <CourseUnavailable query={course} />;
  }
  return <CourseDetail course={course.data} />;
}

function CourseDetail({ course }: { readonly course: CoursePage }) {
  const lessonsId = useId();

  return (
    <>
      <title>{`${course.title} · Academia OG · OGLAB`}</title>
      <div className="mt-6 flex flex-col gap-2.5 md:mt-0 md:grid md:min-h-0 md:flex-1 md:grid-cols-12 md:grid-rows-[minmax(0,1fr)]">
        <CourseTile course={course} />
        <Tile tone="dark" labelledBy={lessonsId} className="md:col-span-7 md:min-h-0">
          <TileTitle id={lessonsId}>Aulas</TileTitle>
          <LessonList course={course} />
        </Tile>
      </div>
    </>
  );
}

/**
 * The course's own tile. The photo is decorative: the name is beside it. A dark layer follows
 * each block of text and fades out between them, so any photo keeps the text readable.
 */
function CourseTile({ course }: { readonly course: CoursePage }) {
  const cover = useCover(course.id, course.coverVersion);
  const hasCover = course.coverVersion !== null && !cover.isError;
  const courses = useCourses();
  const next = nextLesson(
    course,
    course.progress.status === 'inProgress' ? (courses.data?.continueLesson ?? null) : null,
  );

  return (
    <Tile
      tone="green"
      label="Curso"
      className={`md:col-span-5 md:min-h-0 ${hasCover ? 'relative isolate justify-between overflow-hidden max-md:min-h-110' : ''}`}
    >
      {cover.data !== undefined && (
        <img src={cover.data} alt="" className="absolute inset-0 -z-10 size-full object-cover" />
      )}
      {/* In a low window the text scrolls here, never over the progress below it. */}
      <div
        className={`flex min-h-0 flex-col gap-2.5 md:scroll-inside ${hasCover ? 'cover-scrim-top' : 'md:-m-1 md:p-1'}`}
      >
        <TileBackLink to={academiaPath}>Voltar à Academia OG</TileBackLink>
        <PageTitle className="text-[2rem]! leading-tight!">{course.title}</PageTitle>
        {course.description !== '' && <p className="wrap-anywhere">{course.description}</p>}
      </div>
      <div className={`flex flex-none flex-col gap-2.5 ${hasCover ? 'cover-scrim-bottom' : 'mt-auto'}`}>
        <p className="text-item font-semibold">{courseProgressText(course)}</p>
        <ProgressBar label={`Progresso de ${course.title}`} percent={course.progress.percent} surface="tile" />
        {next !== undefined && (
          <>
            <p className="text-sm wrap-anywhere">
              {course.progress.status === 'completed' ? 'Você concluiu este curso.' : `A seguir: ${next.title}`}
            </p>
            <ButtonLink to={lessonPagePath(course.id, next.id)}>{courseActionText[course.progress.status]}</ButtonLink>
          </>
        )}
      </div>
    </Tile>
  );
}
