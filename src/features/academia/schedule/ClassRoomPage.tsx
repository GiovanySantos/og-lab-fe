import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useBeforeUnload, useBlocker, useParams } from 'react-router';

import { Button } from '../../../components/Button';
import { ConfirmDialog, RequestAlert } from '../../../components/ConfirmDialog';
import { PageTitle } from '../../../components/PageTitle';
import { ReservedMessage } from '../../../components/ReservedMessage';
import { Tile } from '../../../components/Tile';
import { TileBackLink } from '../../../components/TileBackLink';
import { LiveRoomBand } from '../../live/LiveRoomBand';
import type { MeetingView } from '../../live/meetingClient';
import { clientHostClasses, clientLayerClasses, frameRing, useInertOutside } from '../../live/roomFrame';
import { useFocusAfterAction } from '../../live/useFocusAfterAction';
import { useLiveRoom } from '../../live/useLiveRoom';
import { scheduledClassPath } from '../academiaPaths';
import { formatLiveDate } from '../formatLiveDate';
import { classRoomMessages, describeClassRoom, openRoomStatuses } from './classRoomView';
import { LiveStatusChip } from './LiveStatusChip';
import { useHoldSchedule } from './scheduleAccess';
import { refreshLiveClasses, useSchedule } from './scheduleApi';
import type { ScheduledClass } from './scheduleContract';
import { lengthText, roomOpensAt } from './scheduleRules';
import { startEntrance } from './startEntrance';
import { useReached } from './useReached';

const layerClasses: Readonly<Record<MeetingView, string>> = {
  component: 'md:flex md:min-h-0 md:flex-1 md:flex-col',
  client: clientLayerClasses,
};

const hostClasses: Readonly<Record<MeetingView, string>> = {
  // From `md` the room takes what the window has left under the title, so nothing scrolls. In a
  // narrower window of a computer the page scrolls the room to its top, as the members' page
  // does, and the room takes most of the tile's padding too.
  component: `-mx-4 md:mx-0 h-[calc(100dvh-0.5rem)] min-h-120 scroll-mt-1 overflow-hidden rounded-pill bg-plant-black md:h-auto md:min-h-0 md:flex-1 ${frameRing} data-frame-focus-visible:outline-offset-2`,
  client: clientHostClasses,
};

/**
 * `/academia/agenda/:classId/sala`: where a class's own teacher gives it, with Zoom's room inside
 * the page (docs/specs/live-class-scheduling.md, «Starting the class»). Keyed by the id, so
 * another class is a new page. The route sits behind `RequireSchedule`, and og-lab-be decides
 * on every request.
 */
export function ClassRoomPage() {
  const { classId = '' } = useParams();

  return <ClassRoom key={classId} classId={classId} />;
}

/** Nothing opens by itself: the key is asked for only on the click, and a reload shows the button again. */
function ClassRoom({ classId }: { readonly classId: string }) {
  const queryClient = useQueryClient();
  const schedule = useSchedule();
  const layerRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const actionRef = useRef<HTMLButtonElement>(null);
  const [lastSeen, setLastSeen] = useState<ScheduledClass | undefined>(undefined);
  const [askingToLeave, setAskingToLeave] = useState(false);
  const { attempt, join, exit } = useLiveRoom({
    entrance: startEntrance(classId),
    refreshList: () => {
      refreshLiveClasses(queryClient);
    },
    hostRef,
    headingRef,
    actionRef,
  });
  // An admin's schedule has everyone's classes, and only the class's own teacher opens it.
  const liveClass = schedule.data?.liveClasses.find(({ id, isMine }) => id === classId && isMine);

  // The title and the date stay once seen, even when a later read no longer has the class.
  if (liveClass !== undefined && liveClass !== lastSeen) {
    setLastSeen(liveClass);
  }

  const shown = liveClass ?? lastSeen;
  const reached = useReached(
    liveClass === undefined ? Number.POSITIVE_INFINITY : Date.parse(roomOpensAt(liveClass.startsAt)),
  );
  const page = describeClassRoom(
    {
      startsAt: liveClass?.startsAt,
      loaded: schedule.data !== undefined,
      failed: schedule.isError && !schedule.isFetching,
      zoomReady: schedule.data?.zoomReady === true,
      withinWindow: reached || liveClass?.status === 'live',
    },
    attempt,
  );
  const { action, roomOpen } = page;
  const messages = classRoomMessages(shown?.startsAt);
  const view = attempt.kind === 'room' ? attempt.view : 'component';
  const clientRoom = roomOpen && view === 'client';
  const title = shown?.title ?? 'Sala da aula';

  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) => roomOpen && currentLocation.pathname !== nextLocation.pathname,
  );

  useHoldSchedule(roomOpen);
  useInertOutside(layerRef, clientRoom);
  useFocusAfterAction(action !== null, roomOpen, headingRef);
  useBeforeUnload(
    useCallback(
      (event) => {
        if (roomOpen) {
          event.preventDefault();
        }
      },
      [roomOpen],
    ),
  );
  // The room closed by itself while the question was open: there is nothing left to ask.
  useEffect(() => {
    if (!roomOpen && blocker.state === 'blocked') {
      blocker.proceed();
    }
  }, [roomOpen, blocker]);

  const runAction = () => {
    if (action?.kind === 'retry-list') {
      void schedule.refetch();
    } else {
      setAskingToLeave(false);
      join();
    }
  };

  return (
    <>
      <title>{`${title} · OGLAB`}</title>
      <PageTitle className="sr-only">Sala da aula</PageTitle>
      <Tile tone="dark" label="Sala da aula" className="mt-6 md:mt-0 md:min-h-0 md:flex-1">
        <TileBackLink to={scheduledClassPath(classId)}>Agenda de aulas</TileBackLink>
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <h2 ref={headingRef} tabIndex={-1} className="text-card-title font-bold wrap-anywhere">
            {title}
          </h2>
          {shown !== undefined && <LiveStatusChip status={shown.status} />}
        </div>
        {!roomOpen && (
          <p className="min-h-6">
            {shown !== undefined && `${formatLiveDate(shown.startsAt)} · ${lengthText(shown.durationMinutes)}`}
          </p>
        )}
        <ReservedMessage
          role="status"
          messages={roomOpen ? openRoomStatuses : messages.statuses}
          message={page.status}
          className={roomOpen ? 'text-sm' : 'max-w-160'}
        />
        {action !== null && (
          <Button ref={actionRef} unavailable={!action.available} onClick={runAction} className="self-start">
            {action.label}
          </Button>
        )}
        {/* Under the button, so the room kept for it leaves no gap above the button. */}
        <RequestAlert
          error={page.alert}
          errorMessages={roomOpen ? [] : messages.alerts}
          className={roomOpen ? 'sr-only' : 'max-w-160'}
        />
        <div ref={layerRef} hidden={!roomOpen} className={layerClasses[view]}>
          {clientRoom && (
            <LiveRoomBand
              status={page.bandStatus}
              onExit={() => {
                setAskingToLeave(true);
              }}
            />
          )}
          {/* The meeting client mounts the frame here; React never renders into it. */}
          <div ref={hostRef} className={hostClasses[view]} />
          {/* Inside the layer, since the rest of the page is inert under Client View. */}
          {roomOpen && (askingToLeave || blocker.state === 'blocked') && (
            <ConfirmDialog
              title="Sair da aula?"
              message="Sair não encerra a aula para os alunos. Para terminar, volte à sala e escolha encerrar para todos, ou use «Encerrar aula» na agenda."
              confirmLabel="Sair"
              pendingLabel="Saindo…"
              cancelLabel="Voltar à sala"
              onConfirm={() => {
                if (blocker.state === 'blocked') {
                  blocker.proceed();
                } else {
                  exit();
                }
              }}
              onCancel={() => {
                setAskingToLeave(false);
                if (blocker.state === 'blocked') {
                  blocker.reset();
                }
              }}
            />
          )}
        </div>
      </Tile>
    </>
  );
}
