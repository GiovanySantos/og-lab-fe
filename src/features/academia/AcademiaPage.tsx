import { type ReactNode, useId } from 'react';
import { Link } from 'react-router';

import { ButtonLink } from '../../components/ButtonLink';
import { PageTitle } from '../../components/PageTitle';
import { ProgressBar } from '../../components/ProgressBar';
import { Tile, TileTitle } from '../../components/Tile';
import { TileMessage } from '../../components/TileMessage';
import { liveClassPagePath } from '../live/livePaths';
import { coursePagePath, lessonPagePath, schedulePagePath } from './academiaPaths';
import type { ContinueLesson, Course, LiveClass } from './api/academyContract';
import { useCourses, useLiveClasses } from './api/academyQueries';
import { courseStateText, lessonStateText, lessonsText } from './courseText';
import { formatLiveDate } from './formatLiveDate';
import { LiveStatusChip } from './schedule/LiveStatusChip';
import { useMaySchedule } from './schedule/scheduleAccess';

/**
 * The Academia OG (docs/specs/courses.md, approved on the prototype, 2026-12-12): a mosaic with
 * no visible title. From `md`, «Cursos» on the left and «Continue de onde parou» over «Aulas ao
 * vivo» on the right, as tall as the window, each list scrolling inside its tile. On a phone the
 * tiles stack, «Continue de onde parou» first.
 */
export function AcademiaPage() {
  const courses = useCourses();
  const continueLesson = courses.data?.continueLesson ?? null;

  return (
    <>
      <title>Academia OG · OGLAB</title>
      <PageTitle className="sr-only">Academia OG</PageTitle>
      <div className="mt-6 flex flex-col gap-2.5 md:mt-0 md:grid md:min-h-0 md:flex-1 md:grid-cols-12 md:grid-rows-[minmax(0,1fr)]">
        <CoursesTile query={courses} className="md:col-span-7 md:min-h-0" />
        <div className="contents md:col-span-5 md:flex md:min-h-0 md:flex-col md:gap-2.5">
          {continueLesson !== null && <ContinueTile lesson={continueLesson} className="max-md:order-first" />}
          <LiveClassesTile className="md:min-h-0 md:flex-1" />
        </div>
      </div>
    </>
  );
}

interface ListTileProps<T> {
  readonly title: string;
  readonly tone: 'deep-green' | 'dark';
  readonly query: {
    readonly isError: boolean;
    readonly isFetching: boolean;
    readonly refetch: () => Promise<unknown>;
  };
  readonly items: readonly T[] | undefined;
  readonly loading: string;
  readonly empty: string;
  readonly error: string;
  readonly className: string;
  /** A link beside the title, only for who may follow it. */
  readonly action?: ReactNode;
  readonly children: (item: T) => ReactNode;
}

/** A tile with one list, which loads and fails on its own. */
function ListTile<T extends { readonly id: string }>({
  title,
  tone,
  query,
  items,
  loading,
  empty,
  error,
  className,
  action,
  children,
}: ListTileProps<T>) {
  const titleId = useId();
  let content: ReactNode;

  if (items !== undefined) {
    content =
      items.length === 0 ? (
        <TileMessage role="status" title={empty} />
      ) : (
        <ul aria-labelledby={titleId} className="flex min-h-0 flex-col gap-2 md:flex-1 md:scroll-inside md:pr-1">
          {items.map((item) => (
            <li key={item.id}>{children(item)}</li>
          ))}
        </ul>
      );
  } else if (query.isError && !query.isFetching) {
    content = (
      <TileMessage
        role="alert"
        title={error}
        onRetry={() => {
          // The button goes away while the list loads: focus waits on the tile's heading.
          document.getElementById(titleId)?.focus();
          void query.refetch();
        }}
      />
    );
  } else {
    content = <TileMessage role="status" title={loading} />;
  }

  return (
    <Tile tone={tone} labelledBy={titleId} className={className}>
      {action === undefined ? (
        <TileTitle id={titleId}>{title}</TileTitle>
      ) : (
        // One button tall with or without the link, so the list never moves when it appears.
        <div className="flex min-h-11.5 flex-wrap items-center justify-between gap-2.5">
          <TileTitle id={titleId}>{title}</TileTitle>
          {action}
        </div>
      )}
      {content}
    </Tile>
  );
}

const rowClasses =
  'flex w-full flex-col gap-2 rounded-pill border border-transparent bg-plant-black/28 px-4 py-3 hover:bg-plant-black/44 active:bg-plant-black/50';

function CoursesTile({ query, className }: { readonly query: ReturnType<typeof useCourses>; readonly className: string }) {
  return (
    <ListTile
      title="Cursos"
      tone="deep-green"
      query={query}
      items={query.data?.courses}
      loading="Carregando cursos…"
      empty="Nenhum curso disponível no momento."
      error="Não foi possível carregar os cursos."
      className={className}
    >
      {(course) => <CourseRow course={course} />}
    </ListTile>
  );
}

function CourseRow({ course }: { readonly course: Course }) {
  const completed = course.completedLessonCount;

  return (
    <Link to={coursePagePath(course.id)} className={rowClasses}>
      <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <span className="text-card-title font-bold wrap-anywhere">{course.title}</span>
        <StateChip>{courseStateText[course.progress.status]}</StateChip>
      </span>
      <span className="text-sm">
        {lessonsText(course.lessonCount)} · {completed === 1 ? '1 concluída' : `${String(completed)} concluídas`}
      </span>
      <ProgressBar label={`Progresso de ${course.title}`} percent={course.progress.percent} surface="tile" />
    </Link>
  );
}

function StateChip({ children }: { readonly children: string }) {
  return (
    <span className="flex-none rounded-full border border-transparent bg-plant-black/40 px-3 py-0.5 text-sm font-semibold whitespace-nowrap">
      {children}
    </span>
  );
}

function ContinueTile({ lesson, className }: { readonly lesson: ContinueLesson; readonly className: string }) {
  const titleId = useId();
  const percent = lesson.durationSeconds === 0 ? 0 : Math.round((lesson.positionSeconds / lesson.durationSeconds) * 100);

  return (
    <Tile tone="green" labelledBy={titleId} className={className}>
      <TileTitle id={titleId}>Continue de onde parou</TileTitle>
      <div>
        <p className="font-semibold wrap-anywhere">{lesson.lessonTitle}</p>
        <p className="text-sm wrap-anywhere">
          {lesson.courseTitle} · Aula {lesson.lessonNumber} de {lesson.lessonCount} ·{' '}
          {lessonStateText({ completed: false, positionSeconds: lesson.positionSeconds })}
        </p>
      </div>
      <ProgressBar label={`Posição em ${lesson.lessonTitle}`} percent={Math.min(100, percent)} surface="tile" />
      <ButtonLink to={lessonPagePath(lesson.courseId, lesson.lessonId)}>
        {lesson.positionSeconds > 0 ? 'Continuar aula' : 'Começar aula'}
      </ButtonLink>
    </Tile>
  );
}

function LiveClassesTile({ className }: { readonly className: string }) {
  const query = useLiveClasses();
  const maySchedule = useMaySchedule();

  return (
    <ListTile
      title="Aulas ao vivo"
      tone="dark"
      query={query}
      items={query.data}
      loading="Carregando aulas ao vivo…"
      empty="Nenhuma aula ao vivo disponível no momento."
      error="Não foi possível carregar as aulas ao vivo."
      className={className}
      action={
        maySchedule && (
          <ButtonLink variant="secondary" to={schedulePagePath} className="gap-1.5">
            Agenda <span aria-hidden="true">›</span>
          </ButtonLink>
        )
      }
    >
      {(liveClass) => <LiveClassRow liveClass={liveClass} />}
    </ListTile>
  );
}

/** Leads to the class's page, which joins only when asked there (LIVE-08). */
function LiveClassRow({ liveClass }: { readonly liveClass: LiveClass }) {
  return (
    <Link to={liveClassPagePath(liveClass.id)} className={rowClasses}>
      <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <span className="font-semibold wrap-anywhere">{liveClass.title}</span>
        <LiveStatusChip status={liveClass.status} />
      </span>
      <time dateTime={liveClass.startsAt} className="text-sm">
        {formatLiveDate(liveClass.startsAt)}
      </time>
    </Link>
  );
}
