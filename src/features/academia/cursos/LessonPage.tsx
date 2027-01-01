import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useId, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';

import { Button } from '../../../components/Button';
import { ButtonLink } from '../../../components/ButtonLink';
import { PageTitle } from '../../../components/PageTitle';
import { Tile } from '../../../components/Tile';
import { errorToastDetail, failedTitle, showErrorToast } from '../../../components/errorToast';
import { useToast } from '../../../components/toastContext';
import { bibliotecaPaths } from '../../biblioteca/bibliotecaPaths';
import type { LessonDetail, LessonProgress } from '../api/recordedCoursesContract';
import { learningApi, refreshAcademy, useLesson } from './api/learningApi';
import { Chip, CourseIcon, GroupHeading, LessonRowItem, MosaicProgress, TileBackLink } from './courseParts';
import { completionNotice, formatMinutes, lessonNote, progressLabel } from './courseText';
import { cursosPaths } from './cursosPaths';
import { LessonPlayer } from './LessonPlayer';
import { FailedTile, LoadingTiles } from './PageStates';

/** A lesson (Aula.dc.html, CelAula.dc.html): its video, what it is about, and its module. */
export function LessonPage() {
  const { lessonId = '' } = useParams();
  const lesson = useLesson(lessonId);

  if (lesson.isPending) {
    return <LoadingTiles title="Aula" what="Carregando a aula…" />;
  }
  if (lesson.isError) {
    return (
      <FailedTile
        title="Aula"
        what="a aula"
        error={lesson.error}
        onRetry={() => {
          void lesson.refetch();
        }}
      />
    );
  }
  return <LessonScreen key={lesson.data.id} lesson={lesson.data} />;
}

/**
 * Whether «Concluir» may go on to the next lesson: it is open, or it opens with this one, the
 * last of its module left (reading 3: lessons inside a module are free, modules open in order).
 */
function nextOpensWith(lesson: LessonDetail): boolean {
  const { next } = lesson;

  if (next === null) {
    return false;
  }
  return !next.locked || lesson.siblings.every((row) => row.id === lesson.id || row.completed);
}

function LessonScreen({ lesson }: { readonly lesson: LessonDetail }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const showToast = useToast();
  const [completing, setCompleting] = useState(false);
  const [completed, setCompleted] = useState(lesson.completed);
  const moduleTitleId = useId();
  const { next } = lesson;
  const goesOn = nextOpensWith(lesson);

  const settle = useCallback(
    (result: LessonProgress, asked: boolean) => {
      const notice = completionNotice(result, asked);

      if (result.completed) {
        setCompleted(true);
      }
      if (notice !== null) {
        showToast(notice);
      }
      if (result.xpGained > 0 || asked) {
        refreshAcademy(queryClient);
      }
    },
    [queryClient, showToast],
  );

  const onProgress = useCallback(
    (result: LessonProgress) => {
      settle(result, false);
    },
    [settle],
  );

  const complete = () => {
    if (completing) {
      return;
    }
    setCompleting(true);
    learningApi.complete(lesson.id).then(
      (result) => {
        setCompleting(false);
        settle(result, true);
        if (goesOn && next !== null) {
          void navigate(cursosPaths.lesson(next.id));
        }
      },
      (error: unknown) => {
        setCompleting(false);
        showErrorToast({ title: failedTitle, detail: errorToastDetail(error) });
      },
    );
  };

  const meta = [
    lesson.course.title,
    `Módulo ${String(lesson.module.number)}`,
    lesson.teacher === null ? null : `com @${lesson.teacher.nickname}`,
    formatMinutes(lesson.durationSeconds),
  ]
    .filter((part) => part !== null)
    .join(' · ');
  const nextLabel = next === null ? null : `Próxima: ${next.number} ${next.title}`;

  return (
    <div className="grid gap-2.5 md:h-full md:min-h-0 md:grid-cols-12 md:grid-rows-[minmax(0,1fr)]">
      <title>{`${lesson.number} ${lesson.title} · Academia OG · OGLAB`}</title>
      <Tile tone="dark" label="Aula" className="md:col-span-8 md:min-h-0">
        <TileBackLink to={cursosPaths.course(lesson.course.id)} label={lesson.course.title} />
        <LessonPlayer lesson={lesson} onProgress={onProgress} />
        <div className="flex flex-none flex-col gap-1">
          <PageTitle className="text-xl! leading-tight sm:text-2xl!">{`${lesson.number} ${lesson.title}`}</PageTitle>
          <p className="text-sm text-green-gray">{meta}</p>
          {lesson.summary !== '' && <p className="mt-1 line-clamp-3 whitespace-pre-line md:line-clamp-2">{lesson.summary}</p>}
        </div>
        <div className="flex flex-none flex-col-reverse gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end">
          {completed && (
            <span className="sm:mr-auto">
              <Chip>
                <CourseIcon name="check" size={14} strokeWidth={2.4} />
                Aula concluída
              </Chip>
            </span>
          )}
          {next !== null && !next.locked && nextLabel !== null && (
            <ButtonLink variant={completed ? 'primary' : 'secondary'} to={cursosPaths.lesson(next.id)} className="w-full sm:w-auto">
              {nextLabel}
            </ButtonLink>
          )}
          {!completed && (
            <Button onClick={complete} aria-disabled={completing} className="w-full gap-2 sm:w-auto">
              <CourseIcon name="check" />
              {completing ? 'Concluindo…' : goesOn && next !== null ? `Concluir e ir para ${next.number}` : 'Concluir aula'}
            </Button>
          )}
        </div>
      </Tile>
      <ModuleTile lesson={lesson} completed={completed} moduleTitleId={moduleTitleId} />
    </div>
  );
}

function ModuleTile({ lesson, completed, moduleTitleId }: { readonly lesson: LessonDetail; readonly completed: boolean; readonly moduleTitleId: string }) {
  const nextModuleId = useId();
  const supportId = useId();
  const { nextModule, supportText } = lesson;
  const siblings = lesson.siblings.map((row) => (row.id === lesson.id ? { ...row, completed: row.completed || completed } : row));

  return (
    <Tile tone="deep-green" label="Módulo da aula" className="md:col-span-4 md:min-h-0 md:scroll-inside">
      <GroupHeading id={moduleTitleId}>{`Módulo ${String(lesson.module.number)} · ${lesson.module.title}`}</GroupHeading>
      <ul aria-labelledby={moduleTitleId} className="flex flex-col gap-2">
        {siblings.map((row) => (
          <LessonRowItem
            key={row.id}
            row={row}
            note={row.id === lesson.id ? 'Assistindo' : lessonNote(row)}
            current={row.id === lesson.id ? 'page' : undefined}
          />
        ))}
      </ul>
      {nextModule !== null && (
        <>
          <GroupHeading id={nextModuleId}>{`Próximo módulo · ${nextModule.title}`}</GroupHeading>
          <ul aria-labelledby={nextModuleId} className="flex flex-col gap-2">
            {nextModule.lessons.map((row) => (
              <LessonRowItem
                key={row.id}
                row={row}
                note={row.locked ? '' : lessonNote(row)}
              />
            ))}
          </ul>
        </>
      )}
      {supportText !== null && (
        <>
          <GroupHeading id={supportId}>Apoio</GroupHeading>
          <Link
            to={bibliotecaPaths.text(supportText.id)}
            className="flex min-h-12.5 items-center gap-3 rounded-[1.375rem] border border-transparent bg-plant-black/28 px-4 py-1 hover:bg-off-white/10"
          >
            <CourseIcon name="book" />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="font-semibold wrap-break-word">{supportText.title}</span>{' '}
              <span className="text-xs text-off-white/85">Texto na Biblioteca</span>
            </span>
          </Link>
        </>
      )}
      <div className="mt-auto flex flex-col gap-1.5 pt-2">
        <span className="text-[0.8125rem] font-semibold">{`Curso: ${progressLabel(lesson.course.progress)}`}</span>
        <MosaicProgress label={`Progresso de ${lesson.course.title}`} percent={lesson.course.progress.percent} fill="white" />
      </div>
    </Tile>
  );
}
