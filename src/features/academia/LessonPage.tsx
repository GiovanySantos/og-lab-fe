import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useId, useRef, useState } from 'react';
import { useParams } from 'react-router';

import { Button } from '../../components/Button';
import { ButtonLink } from '../../components/ButtonLink';
import { PageTitle } from '../../components/PageTitle';
import { Tile, TileTitle } from '../../components/Tile';
import { TileBackLink } from '../../components/TileBackLink';
import { ToastProvider } from '../../components/Toast';
import { useToast } from '../../components/toastContext';
import { coursePagePath, lessonPagePath } from './academiaPaths';
import type { CoursePage, Lesson } from './api/academyContract';
import { academyKeys, lessonsApi, storeLessonProgress, useCourse } from './api/academyQueries';
import { CourseUnavailable } from './CourseUnavailable';
import { courseProgressText } from './courseText';
import { CheckIcon, LessonList } from './LessonList';
import { LessonPlayer, type PlayerProgress } from './player/LessonPlayer';
import { useLessonReports } from './useLessonReports';

const completedMessage = 'Aula concluída.';

/**
 * One lesson (docs/specs/courses.md): from `md` the player with its actions on the left and the
 * course's lessons on the right, as tall as the window. Nothing plays by itself, and the next
 * lesson never starts alone.
 */
export function LessonPage() {
  const { courseId = '', lessonId = '' } = useParams();
  const course = useCourse(courseId);
  const lesson = course.data?.lessons.find((item) => item.id === lessonId);

  if (course.data === undefined) {
    return <CourseUnavailable query={course} />;
  }
  if (lesson === undefined) {
    return <CourseUnavailable query={course} lessonGone />;
  }
  return (
    <ToastProvider>
      <LessonScreen course={course.data} lesson={lesson} />
    </ToastProvider>
  );
}

function LessonScreen({ course, lesson }: { readonly course: CoursePage; readonly lesson: Lesson }) {
  const lessonsId = useId();

  return (
    <>
      <title>{`${lesson.title} · ${course.title} · OGLAB`}</title>
      <div className="mt-6 flex flex-col gap-2.5 md:mt-0 md:grid md:min-h-0 md:flex-1 md:grid-cols-12 md:grid-rows-[minmax(0,1fr)]">
        {/* A lesson of its own: another one starts with a player and reports of its own. */}
        <LessonTile key={lesson.id} course={course} lesson={lesson} />
        <Tile tone="deep-green" labelledBy={lessonsId} className="md:col-span-4 md:min-h-0">
          <TileTitle id={lessonsId}>Aulas do curso</TileTitle>
          <p className="text-sm">{courseProgressText(course)}</p>
          <LessonList course={course} currentId={lesson.id} />
        </Tile>
      </div>
    </>
  );
}

function LessonTile({ course, lesson }: { readonly course: CoursePage; readonly lesson: Lesson }) {
  const queryClient = useQueryClient();
  const showToast = useToast();
  const video = useLessonVideo(lesson.id);
  const completedRef = useRef(lesson.completed);
  const reports = useLessonReports(course.id, lesson.id, (progress) => {
    if (progress.completed && !completedRef.current) {
      showToast(completedMessage);
    }
    completedRef.current = progress.completed;
  });
  const completion = useMutation({
    mutationFn: (completed: boolean) => lessonsApi.complete(lesson.id, completed),
    onSuccess: (progress) => {
      reports.outdate();
      completedRef.current = progress.completed;
      storeLessonProgress(queryClient, course.id, lesson.id, progress);
      showToast(progress.completed ? completedMessage : 'Aula marcada como não concluída.');
    },
    onError: () => {
      showToast('Não foi possível salvar agora. Tente de novo em instantes.');
    },
  });
  const index = course.lessons.indexOf(lesson);
  const previous = course.lessons[index - 1];
  const next = course.lessons[index + 1];

  const handleProgress = (progress: PlayerProgress) => {
    if (progress.stretch !== null) {
      video.onPlayed();
    }
    reports.onProgress(progress);
  };

  return (
    <Tile tone="dark" label="Aula" className="md:col-span-8 md:min-h-0 md:scroll-inside">
      <TileBackLink to={coursePagePath(course.id)}>{course.title}</TileBackLink>
      <LessonPlayer
        title={lesson.title}
        src={video.src}
        unavailable={video.unavailable}
        durationSeconds={lesson.durationSeconds}
        startAt={lesson.positionSeconds}
        onProgress={handleProgress}
        onFailure={video.onFailure}
        onRetry={video.onRetry}
        ending={
          next === undefined ? (
            <p>Esta era a última aula do curso.</p>
          ) : (
            <>
              <p className="wrap-anywhere">A seguir: {next.title}</p>
              <ButtonLink to={lessonPagePath(course.id, next.id)}>Próxima aula</ButtonLink>
            </>
          )
        }
        className="md:min-h-60 md:flex-1"
      />
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="min-w-0 flex-1 basis-60">
          <p className="text-sm">
            Aula {index + 1} de {course.lessons.length}
          </p>
          <PageTitle className="text-card-title!">{lesson.title}</PageTitle>
        </div>
        <Button
          variant="secondary"
          aria-pressed={lesson.completed}
          onClick={() => {
            if (!completion.isPending) {
              if (lesson.completed) {
                reports.forget();
              }
              completion.mutate(!lesson.completed);
            }
          }}
        >
          <span className="flex items-center gap-2">
            {lesson.completed && <CheckIcon />}
            {lesson.completed ? 'Concluída' : 'Concluir aula'}
          </span>
        </Button>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        {previous === undefined ? (
          <span />
        ) : (
          <ButtonLink variant="secondary" to={lessonPagePath(course.id, previous.id)}>
            Aula anterior
          </ButtonLink>
        )}
        {next === undefined ? (
          <ButtonLink to={coursePagePath(course.id)}>Voltar ao curso</ButtonLink>
        ) : (
          <ButtonLink to={lessonPagePath(course.id, next.id)}>Próxima aula</ButtonLink>
        )}
      </div>
    </Tile>
  );
}

/**
 * The video's address, asked for when the lesson opens. When the browser cannot go on with it
 * (the playback cookie expired, Google did not answer), it is asked for once more and the player
 * resumes; a second failure with nothing played in between shows the video as unavailable.
 */
function useLessonVideo(lessonId: string) {
  const playback = useQuery({
    queryKey: academyKeys.playback(lessonId),
    queryFn: ({ signal }) => lessonsApi.play(lessonId, signal),
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
  });
  const renewed = useRef(false);
  const [failed, setFailed] = useState(false);

  return {
    // The fragment never leaves the browser: it only makes a renewed address a new one.
    src:
      playback.data === undefined || playback.isFetching
        ? undefined
        : `${playback.data}#${String(playback.dataUpdatedAt)}`,
    unavailable: failed || (playback.isError && !playback.isFetching),
    onPlayed: () => {
      renewed.current = false;
    },
    onFailure: () => {
      if (renewed.current) {
        setFailed(true);
        return;
      }
      renewed.current = true;
      void playback.refetch();
    },
    onRetry: () => {
      renewed.current = false;
      setFailed(false);
      void playback.refetch();
    },
  };
}
