import { useEffect, useId, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';

import { Button } from '../../../components/Button';
import { PageTitle } from '../../../components/PageTitle';
import { Tile } from '../../../components/Tile';
import { TileBackLink } from '../../../components/TileBackLink';
import { TileMessage } from '../../../components/TileMessage';
import { ToastProvider } from '../../../components/Toast';
import { useToast } from '../../../components/toastContext';
import { useMediaQuery } from '../../../lib/useMediaQuery';
import { useMyAccess } from '../../access/accessApi';
import { useSession } from '../../auth/useSession';
import { academiaPath, schedulePagePath, scheduledClassPath } from '../academiaPaths';
import { formatLiveDate } from '../formatLiveDate';
import { ClassDialog } from './ClassDialog';
import { zoomOffText } from './classRoomView';
import { LiveStatusChip } from './LiveStatusChip';
import { type RemovalKind, RemoveClassDialog } from './RemoveClassDialog';
import { ScheduledClassPanel } from './ScheduledClassPanel';
import { useSchedule } from './scheduleApi';
import type { ScheduledClass } from './scheduleContract';
import { lengthText, teacherName } from './scheduleRules';

/** The side-by-side layout, from `md` (48rem), as «Gestão» › «Cursos». */
const wideQuery = '(min-width: 48rem)';

/**
 * A dialog keeps the class it opened with. It lives here, not in the class's panel, so a class
 * that leaves the list meanwhile never takes the dialog and its message away.
 */
type PageDialog =
  | { readonly kind: 'create' }
  | { readonly kind: 'edit'; readonly liveClass: ScheduledClass }
  | { readonly kind: RemovalKind; readonly liveClass: ScheduledClass };

/**
 * «Agenda de aulas» (docs/specs/live-class-scheduling.md): the live classes that have not ended
 * and what may be done with them. The route sits behind `RequireSchedule`, and og-lab-be decides
 * on every request. From `md` the list and the chosen class are side by side and the first one
 * opens; below it they are separate screens.
 */
export function SchedulePage() {
  return (
    <ToastProvider>
      <ScheduleScreen />
    </ToastProvider>
  );
}

function ScheduleScreen() {
  const { classId } = useParams();
  const navigate = useNavigate();
  const showToast = useToast();
  const wide = useMediaQuery(wideQuery, true);
  const { state } = useSession();
  const isAdmin = useMyAccess().data?.isAdmin ?? false;
  const schedule = useSchedule();
  const [dialog, setDialog] = useState<PageDialog | null>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const createRef = useRef<HTMLButtonElement>(null);
  // On a phone «Agendar aula» is not on the class's own screen, so focus goes to the title.
  const afterGoneRef = wide ? createRef : titleRef;
  const first = schedule.data?.liveClasses[0];
  const open = schedule.data?.liveClasses.find(({ id }) => id === classId);

  useEffect(() => {
    if (wide && classId === undefined && first !== undefined) {
      void navigate(scheduledClassPath(first.id), { replace: true });
    }
  }, [wide, classId, first, navigate]);

  const close = () => {
    setDialog(null);
  };

  return (
    <>
      <title>Agenda de aulas · OGLAB</title>
      <PageTitle
        className="sr-only"
        titleRef={titleRef}
        focusPath={wide ? schedulePagePath : (classId ?? schedulePagePath)}
      >
        Agenda de aulas
      </PageTitle>
      <div className="mt-6 flex flex-col gap-2.5 md:mt-0 md:grid md:min-h-0 md:flex-1 md:grid-cols-12 md:grid-rows-[minmax(0,1fr)]">
        {(wide || classId === undefined) && (
          <ScheduleTile
            query={schedule}
            isAdmin={isAdmin}
            selectedId={wide ? classId : undefined}
            createRef={createRef}
            onCreate={() => {
              setDialog({ kind: 'create' });
            }}
          />
        )}
        {(wide || classId !== undefined) && (
          <Tile tone="dark" label="Aula escolhida" className="md:col-span-7 md:min-h-0 md:scroll-inside">
            {!wide && <TileBackLink to={schedulePagePath}>Agenda de aulas</TileBackLink>}
            {!wide && open !== undefined && schedule.data?.zoomReady === false && <ZoomOffNote />}
            {!wide && readFailed(schedule) ? (
              <ScheduleFailure query={schedule} focusRef={titleRef} />
            ) : open !== undefined && schedule.data !== undefined ? (
              <ScheduledClassPanel
                liveClass={open}
                teachers={schedule.data.teachers}
                isAdmin={isAdmin}
                zoomReady={schedule.data.zoomReady}
                onEdit={() => {
                  setDialog({ kind: 'edit', liveClass: open });
                }}
                onRemove={(kind) => {
                  setDialog({ kind, liveClass: open });
                }}
              />
            ) : (
              <TileMessage role="status" title={emptyPanelText(schedule, classId)} />
            )}
          </Tile>
        )}
      </div>
      {(dialog?.kind === 'create' || dialog?.kind === 'edit') && schedule.data !== undefined && (
        <ClassDialog
          liveClass={dialog.kind === 'edit' ? dialog.liveClass : undefined}
          teachers={schedule.data.teachers}
          isAdmin={isAdmin}
          ownId={state.status === 'signedIn' ? state.user.id : ''}
          afterGoneRef={afterGoneRef}
          onDone={(status, saved) => {
            close();
            showToast(status);
            void navigate(scheduledClassPath(saved.id), { replace: classId !== undefined });
          }}
          onCancel={close}
        />
      )}
      {(dialog?.kind === 'cancel' || dialog?.kind === 'end') && (
        <RemoveClassDialog
          kind={dialog.kind}
          liveClass={dialog.liveClass}
          afterGoneRef={afterGoneRef}
          onDone={(status) => {
            close();
            showToast(status);
            void navigate(schedulePagePath, { replace: true });
          }}
          onCancel={close}
        />
      )}
    </>
  );
}

type ScheduleQuery = ReturnType<typeof useSchedule>;

/** A first read that failed; while it is read again, the screen says it is loading. */
function readFailed(query: ScheduleQuery): boolean {
  return query.data === undefined && query.isError && !query.isFetching;
}

function emptyPanelText(query: ScheduleQuery, classId: string | undefined): string {
  if (query.data === undefined) {
    return readFailed(query) ? 'A agenda não foi carregada.' : 'Carregando…';
  }
  if (classId !== undefined) {
    return 'Esta aula já terminou, foi cancelada ou não existe.';
  }
  return 'Escolha uma aula na agenda.';
}

interface ScheduleFailureProps {
  readonly query: ScheduleQuery;
  /** Where focus goes as the button gives its place to the loading text. */
  readonly focusRef: React.RefObject<HTMLElement | null>;
}

function ScheduleFailure({ query, focusRef }: ScheduleFailureProps) {
  return (
    <TileMessage
      role="alert"
      title="Não foi possível carregar a agenda."
      onRetry={() => {
        focusRef.current?.focus();
        void query.refetch();
      }}
    />
  );
}

/** Why the actions are off; on a phone each of the two screens says it. */
function ZoomOffNote() {
  return <p className="rounded-pill bg-plant-black/40 px-4 py-3 text-sm">{zoomOffText}</p>;
}

interface ScheduleTileProps {
  readonly query: ScheduleQuery;
  readonly isAdmin: boolean;
  readonly selectedId: string | undefined;
  readonly createRef: React.RefObject<HTMLButtonElement | null>;
  readonly onCreate: () => void;
}

function ScheduleTile({ query, isAdmin, selectedId, createRef, onCreate }: ScheduleTileProps) {
  const titleId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const schedule = query.data;

  return (
    <Tile tone="deep-green" labelledBy={titleId} className="md:col-span-5 md:min-h-0">
      <TileBackLink to={academiaPath}>Academia OG</TileBackLink>
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-2.5">
        <h2 ref={headingRef} id={titleId} tabIndex={-1} className="text-card-title font-bold">
          Agenda de aulas
        </h2>
        <Button ref={createRef} unavailable={schedule?.zoomReady !== true} onClick={onCreate}>
          Agendar aula
        </Button>
      </div>
      {schedule?.zoomReady === false && <ZoomOffNote />}
      {schedule === undefined &&
        (readFailed(query) ? (
          <ScheduleFailure query={query} focusRef={headingRef} />
        ) : (
          <TileMessage role="status" title="Carregando agenda…" />
        ))}
      {schedule?.liveClasses.length === 0 && <TileMessage role="status" title="Nenhuma aula agendada." />}
      {schedule !== undefined && schedule.liveClasses.length > 0 && (
        <ul aria-labelledby={titleId} className="flex min-h-0 flex-col gap-2 md:flex-1 md:scroll-inside md:pr-1">
          {schedule.liveClasses.map((liveClass) => (
            <li key={liveClass.id}>
              <ClassRow liveClass={liveClass} isAdmin={isAdmin} selected={liveClass.id === selectedId} />
            </li>
          ))}
        </ul>
      )}
    </Tile>
  );
}

interface ClassRowProps {
  readonly liveClass: ScheduledClass;
  readonly isAdmin: boolean;
  readonly selected: boolean;
}

function ClassRow({ liveClass, isAdmin, selected }: ClassRowProps) {
  return (
    <Link
      to={scheduledClassPath(liveClass.id)}
      aria-current={selected ? 'true' : undefined}
      className={`flex min-h-16 items-center gap-3.5 rounded-pill border border-transparent px-4 py-2.5 ${
        selected ? 'bg-off-white/14 forced-colors:outline-2' : 'bg-plant-black/28 hover:bg-plant-black/44 active:bg-plant-black/50'
      }`}
    >
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-item font-semibold wrap-anywhere">{liveClass.title}</span>
        <span className="text-sm">
          <time dateTime={liveClass.startsAt}>{formatLiveDate(liveClass.startsAt)}</time> ·{' '}
          {lengthText(liveClass.durationMinutes)}
        </span>
        {isAdmin && (
          <span className="text-sm wrap-anywhere">
            {liveClass.host === null ? 'Sem professor' : teacherName(liveClass.host)}
          </span>
        )}
      </span>
      <LiveStatusChip status={liveClass.status} />
    </Link>
  );
}
