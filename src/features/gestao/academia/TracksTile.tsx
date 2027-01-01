import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useId, useRef, useState } from 'react';

import { Button } from '../../../components/Button';
import { Tile, TileTitle } from '../../../components/Tile';
import { ToastProvider } from '../../../components/Toast';
import { useToast } from '../../../components/toastContext';
import type { AdminCourseSummary, AdminTrack } from '../../academia/api/recordedCoursesContract';
import { readFailed } from '../api/adminApi';
import { ReadFailure } from '../ReadFailure';
import { academyAdminApi, academyAdminKeys, useAcademyOverview } from './academyAdminApi';
import { academyFailureMessage } from './academyAdminErrors';
import { courseLine, trackLine, trackTitle } from './academyAdminText';
import { CourseEditorDialog } from './CourseEditorDialog';
import { NewCourseDialog } from './NewCourseDialog';
import { TrackDialog } from './TrackDialog';

interface TracksTileProps {
  /** Grid placement only, such as the frame's slot classes. */
  readonly className?: string;
}

type TilesDialog =
  | { readonly kind: 'track'; readonly track: AdminTrack | undefined }
  | { readonly kind: 'newCourse'; readonly trackId: string | null }
  | { readonly kind: 'course'; readonly courseId: string };

const rowClasses = 'flex flex-wrap items-center gap-2.5 rounded-[1.375rem] bg-plant-black/28 py-2 pr-2 pl-4';

/**
 * «Trilhas e cursos» (academy v1, readings 3 and 15): each track in order, «Nível · Título» and
 * its counts and status, with «Editar» and «Publicar» or «Despublicar», and its courses under it,
 * each opening the course editor; then the courses outside any track. «Nova trilha» and «Novo
 * curso» in the header. From `md` the list scrolls inside the tile.
 */
export function TracksTile({ className = '' }: TracksTileProps) {
  return (
    <ToastProvider>
      <TracksTileBody className={className} />
    </ToastProvider>
  );
}

/** The tile itself; both tiles read the one `GET /admin/academy`, which the query cache shares. */
function TracksTileBody({ className }: { readonly className: string }) {
  const overview = useAcademyOverview();
  const titleId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const queryClient = useQueryClient();
  const showToast = useToast();
  const [dialog, setDialog] = useState<TilesDialog | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const failed = readFailed(overview);
  const data = overview.data;
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: academyAdminKeys.overview() });
  };
  const publish = useMutation({
    mutationFn: ({ track, published }: { readonly track: AdminTrack; readonly published: boolean }) =>
      academyAdminApi.publishTrack(track.id, published),
    onMutate: () => {
      setFailure(null);
    },
    onSuccess: (track) => {
      showToast(track.status === 'published' ? `Trilha ${track.title} publicada.` : `Trilha ${track.title} despublicada: volta a ser rascunho.`);
    },
    onError: (error) => {
      setFailure(academyFailureMessage(error));
    },
    onSettled: refresh,
  });

  const close = () => {
    setDialog(null);
  };
  const done = (message: string) => {
    setDialog(null);
    showToast(message);
    refresh();
  };

  const courseRow = (course: AdminCourseSummary) => (
    <li key={course.id}>
      <button
        type="button"
        onClick={() => {
          setDialog({ kind: 'course', courseId: course.id });
        }}
        className="flex min-h-11 w-full cursor-pointer flex-col rounded-[1.125rem] border border-transparent bg-plant-black/20 px-4 py-1.5 text-left hover:bg-off-white/10"
      >
        <span className="font-semibold wrap-break-word">{course.title}</span>
        <span className="text-sm">{courseLine(course)}</span>
      </button>
    </li>
  );

  return (
    <Tile tone="green" labelledBy={titleId} className={className}>
      <div className="flex min-h-11 flex-wrap items-center gap-2.5">
        <TileTitle id={titleId} titleRef={headingRef}>
          Trilhas e cursos
        </TileTitle>
        <div className="ml-auto flex min-h-11.5 flex-wrap gap-2">
          {data !== undefined && (
            <>
              <Button
                variant="secondary"
                onClick={() => {
                  setDialog({ kind: 'newCourse', trackId: null });
                }}
              >
                Novo curso
              </Button>
              <Button
                variant="secondary"
                className="gap-1.5"
                onClick={() => {
                  setDialog({ kind: 'track', track: undefined });
                }}
              >
                <span aria-hidden="true">+</span>Nova trilha
              </Button>
            </>
          )}
        </div>
      </div>
      {data === undefined && !failed && (
        <p role="status" className="text-sm">
          Carregando trilhas e cursos…
        </p>
      )}
      {failed && (
        <ReadFailure
          key={overview.errorUpdatedAt}
          error={overview.error}
          message="Não foi possível carregar as trilhas e os cursos."
          focusRef={headingRef}
          onRetry={() => void overview.refetch()}
        />
      )}
      <p role="alert" className={failure === null ? 'sr-only' : 'rounded-[1.125rem] border border-transparent bg-alert-surface px-4 py-3 text-sm'}>
        {failure ?? ''}
      </p>
      {data !== undefined && data.tracks.length === 0 && data.looseCourses.length === 0 && (
        <p className="text-sm">Nenhuma trilha ainda. Crie a primeira com «Nova trilha».</p>
      )}
      {data !== undefined && (data.tracks.length > 0 || data.looseCourses.length > 0) && (
        <ul aria-label="Trilhas" className="flex min-h-0 flex-col gap-2 md:flex-1 md:scroll-inside">
          {data.tracks.map((track) => {
            const published = track.status === 'published';
            return (
              <li key={track.id} className="flex flex-col gap-1.5">
                <div className={rowClasses}>
                  <div className="flex min-w-0 flex-[1_1_12rem] flex-col">
                    <h3 className="text-[0.9375rem] font-semibold wrap-break-word">{trackTitle(track)}</h3>
                    <span className="text-sm">{trackLine(track)}</span>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      variant="secondary"
                      aria-label={`Editar a trilha ${track.title}`}
                      onClick={() => {
                        setDialog({ kind: 'track', track });
                      }}
                    >
                      Editar
                    </Button>
                    <Button
                      variant={published ? 'secondary' : 'primary'}
                      aria-label={`${published ? 'Despublicar' : 'Publicar'} a trilha ${track.title}`}
                      onClick={() => {
                        if (!publish.isPending) {
                          publish.mutate({ track, published: !published });
                        }
                      }}
                    >
                      {published ? 'Despublicar' : 'Publicar'}
                    </Button>
                  </div>
                </div>
                {track.courses.length > 0 && (
                  <ul aria-label={`Cursos da trilha ${track.title}`} className="ml-4 flex flex-col gap-1">
                    {track.courses.map(courseRow)}
                  </ul>
                )}
              </li>
            );
          })}
          {data.looseCourses.length > 0 && (
            <li className="flex flex-col gap-1.5">
              <h3 className="px-4 pt-1 text-[0.9375rem] font-semibold">Fora de trilha</h3>
              <ul aria-label="Cursos fora de trilha" className="ml-4 flex flex-col gap-1">
                {data.looseCourses.map(courseRow)}
              </ul>
            </li>
          )}
        </ul>
      )}
      {dialog?.kind === 'track' && data !== undefined && (
        <TrackDialog
          track={dialog.track}
          trackCount={data.tracks.length}
          position={dialog.track === undefined ? data.tracks.length + 1 : data.tracks.findIndex((track) => track.id === dialog.track?.id) + 1}
          onDone={done}
          onCancel={close}
          onStale={refresh}
        />
      )}
      {dialog?.kind === 'newCourse' && data !== undefined && (
        <NewCourseDialog
          tracks={data.tracks}
          trackId={dialog.trackId}
          onCreated={(course) => {
            showToast(`Curso ${course.title} criado, como rascunho.`);
            queryClient.setQueryData(academyAdminKeys.course(course.id), course);
            refresh();
            setDialog({ kind: 'course', courseId: course.id });
          }}
          onCancel={close}
        />
      )}
      {dialog?.kind === 'course' && data !== undefined && (
        <CourseEditorDialog courseId={dialog.courseId} overview={data} onDone={done} onClose={close} />
      )}
    </Tile>
  );
}
