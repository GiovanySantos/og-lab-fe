import { useId } from 'react';
import { useParams } from 'react-router';

import { ButtonLink } from '../../../components/ButtonLink';
import { PageTitle } from '../../../components/PageTitle';
import { Tile } from '../../../components/Tile';
import { useImageUrl } from '../../media/api/mediaApi';
import { bibliotecaPaths } from '../../biblioteca/bibliotecaPaths';
import type { CourseDetail, LessonRow, MemberModule } from '../api/recordedCoursesContract';
import { useCourse } from './api/learningApi';
import { Chip, CourseIcon, GroupHeading, LessonRowItem, MosaicProgress, TileBackLink } from './courseParts';
import {
  audienceLabel,
  formatCourseLength,
  lessonNote,
  lessonsLabel,
  lockedNote,
  progressLabel,
  trackCaption,
} from './courseText';
import { cursosPaths } from './cursosPaths';
import { FailedTile, LoadingTiles } from './PageStates';

/** A course (Curso.dc.html, CelCurso.dc.html): what it is, where the reader is, and its modules. */
export function CoursePage() {
  const { courseId = '' } = useParams();
  const course = useCourse(courseId);

  if (course.isPending) {
    return <LoadingTiles title="Curso" what="Carregando o curso…" />;
  }
  if (course.isError) {
    return (
      <FailedTile
        title="Curso"
        what="o curso"
        error={course.error}
        onRetry={() => {
          void course.refetch();
        }}
      />
    );
  }
  return <CourseScreen course={course.data} />;
}

function allLessons(course: CourseDetail): LessonRow[] {
  return course.modules.flatMap((module) => module.lessons);
}

/** «Continuar: 3.3», «Começar: 3.1», «Rever: 3.1», or nothing when every lesson left is closed. */
function ContinueLink({ course }: { readonly course: CourseDetail }) {
  const lessons = allLessons(course);
  const next = lessons.find((lesson) => lesson.id === course.nextLessonId);
  const first = lessons[0];
  const done = course.progress.lessons > 0 && course.progress.completedLessons === course.progress.lessons;
  const started = lessons.some((lesson) => lesson.completed || lesson.positionSeconds > 0);
  const target = next ?? (done ? first : undefined);

  if (target === undefined) {
    return null;
  }
  const verb = next === undefined ? 'Rever' : started ? 'Continuar' : 'Começar';

  return (
    <ButtonLink to={cursosPaths.lesson(target.id)} className="w-full gap-2 sm:w-auto">
      <CourseIcon name="play" />
      <span>
        {`${verb}: ${target.number}`} <span className="hidden sm:inline">{target.title}</span>
      </span>
    </ButtonLink>
  );
}

function CoverBlock({ course }: { readonly course: CourseDetail }) {
  const imageId = course.coverUrl?.split('/').pop() ?? null;
  const url = useImageUrl(imageId);
  const caption = trackCaption(course);

  return (
    <div aria-hidden="true" className="relative h-24 flex-none overflow-hidden rounded-[1.375rem] bg-cover-terra sm:h-35 short:h-24">
      {url === null ? (
        <span className="absolute top-3.5 right-7 text-off-white/22">
          <CourseIcon name="leaf" size={112} strokeWidth={1.2} />
        </span>
      ) : (
        <img src={url} alt="" className="size-full object-cover" />
      )}
      {caption !== null && (
        <span className="absolute bottom-3 left-4 rounded-full bg-plant-black/40 px-2.5 py-0.5 text-[0.6875rem] font-bold tracking-[0.08em] uppercase text-off-white sm:bottom-4 sm:left-5 sm:text-[0.8125rem]">
          {caption}
        </span>
      )}
    </div>
  );
}

function CourseScreen({ course }: { readonly course: CourseDetail }) {
  const modulesTitleId = useId();
  const audience = audienceLabel(course.audience);

  return (
    <div className="grid gap-2.5 md:h-full md:min-h-0 md:grid-cols-12 md:grid-rows-[minmax(0,1fr)]">
      <title>{`${course.title} · Academia OG · OGLAB`}</title>
      <Tile tone="dark" label="Sobre o curso" className="md:order-2 md:col-span-7 md:min-h-0 md:scroll-inside">
        <TileBackLink to={cursosPaths.academia} label={course.track?.title ?? 'Academia OG'} />
        <CoverBlock course={course} />
        <PageTitle className="text-[1.375rem]! leading-tight sm:text-[1.75rem]!">{course.title}</PageTitle>
        <div className="flex flex-wrap gap-2">
          {course.teacher !== null && <Chip>{`com @${course.teacher.nickname}`}</Chip>}
          <Chip>{`${lessonsLabel(course.progress.lessons)} · ${formatCourseLength(course.durationSeconds)}`}</Chip>
          {audience !== null && <Chip>{audience}</Chip>}
          {course.progression === 'free' && <Chip>Aulas em qualquer ordem</Chip>}
        </div>
        <div className="flex items-center gap-2.5 *:first:flex-1">
          <MosaicProgress label={`Progresso de ${course.title}`} percent={course.progress.percent} />
          <span className="flex-none text-[0.8125rem] font-semibold">{progressLabel(course.progress)}</span>
        </div>
        {course.description !== '' && <p className="whitespace-pre-line">{course.description}</p>}
        <div className="flex flex-wrap gap-2.5">
          <ContinueLink course={course} />
          {course.supportText !== null && (
            <ButtonLink variant="secondary" to={bibliotecaPaths.text(course.supportText.id)} className="w-full gap-2 sm:w-auto">
              <CourseIcon name="book" />
              Material na Biblioteca
            </ButtonLink>
          )}
        </div>
      </Tile>
      <Tile tone="deep-green" labelledBy={modulesTitleId} className="md:order-1 md:col-span-5 md:min-h-0 md:scroll-inside">
        <div className="flex items-baseline justify-between gap-2">
          <h2 id={modulesTitleId} className="text-card-title font-bold">
            Módulos e aulas
          </h2>
          <span className="text-[0.8125rem] text-off-white/85">{`${String(course.progress.completedLessons)} de ${String(course.progress.lessons)} concluídas`}</span>
        </div>
        {course.modules.map((module, index) => (
          <ModuleList key={module.id} module={module} number={index + 1} course={course} />
        ))}
      </Tile>
    </div>
  );
}

function ModuleList({ module, number, course }: { readonly module: MemberModule; readonly number: number; readonly course: CourseDetail }) {
  const headingId = useId();
  const closed = module.locked ? lockedNote(module.lockedReason, number, course.track?.levelName ?? null) : null;

  return (
    <>
      <GroupHeading
        id={headingId}
        chip={
          module.completed ? (
            <Chip>
              <CourseIcon name="check" size={14} strokeWidth={2.4} />
              Concluído
            </Chip>
          ) : undefined
        }
      >
        {`Módulo ${String(number)} · ${module.title}`}
      </GroupHeading>
      <ul aria-labelledby={headingId} className="flex flex-col gap-2">
        {module.lessons.map((lesson) => (
          <LessonRowItem
            key={lesson.id}
            row={lesson}
            note={closed ?? lessonNote(lesson)}
            current={lesson.id === course.nextLessonId ? 'step' : undefined}
          />
        ))}
      </ul>
    </>
  );
}
