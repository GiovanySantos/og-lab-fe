import { useLayoutEffect, useRef, useState } from 'react';
import { useParams } from 'react-router';

import { PageHeader } from '../../components/PageHeader';
import { Panel } from '../../components/Panel';
import { panelClasses } from '../../components/panelClasses';
import type { LiveClass } from '../academia/api/academyContract';
import { useLiveClasses } from '../academia/api/academyQueries';
import { formatLiveDate } from '../academia/formatLiveDate';
import { inertOutside } from './inertOutside';
import { joinEntrance } from './joinEntrance';
import type { MeetingView } from './meetingClient';
import { type ListCheck, type PanelActionKind, describeLivePanel } from './livePanel';
import { LiveRoomBand } from './LiveRoomBand';
import { LiveRoomPanel } from './LiveRoomPanel';
import { useLiveRoom } from './useLiveRoom';

// The kit's ring, on the host since the frame cannot draw it, and no engine matches
// iframe:focus-visible (T9): the room client marks the host while focus that came from the
// keyboard is in the frame (frameFocusRing.ts). Client View draws it inside the screen's edge.
const focusRing = 'data-frame-focus-visible:outline-2 data-frame-focus-visible:outline-og-gold';

const layerClasses: Readonly<Record<MeetingView, string>> = {
  component: 'lg:col-span-3',
  // On a phone or tablet the band and Zoom's Client View cover the viewport.
  client: 'fixed inset-0 z-50 flex flex-col bg-plant-black',
};

const hostClasses: Readonly<Record<MeetingView, string>> = {
  // On a computer the room lays out Zoom's video and docked chat. The page scrolls it to the top
  // once per entry (revealRoom.ts), where it takes the viewport's height, so Zoom's controls
  // stay on screen in a laptop's 625 to 660 px (UX-R N1). The 4 px left at each end keep the
  // ring outside its edge on screen. Below lg the room stacks the chat under the video and
  // needs the height.
  component: `${panelClasses('action')} overflow-hidden h-[calc(100dvh-0.5rem)] min-h-120 scroll-mt-1 lg:min-h-80 ${focusRing} data-frame-focus-visible:outline-offset-2`,
  client: `min-h-0 flex-1 ${focusRing} data-frame-focus-visible:-outline-offset-2`,
};

/**
 * `/academia/aula-ao-vivo/:id` (LIVE-01, LIVE-08). Keyed by the id, so another class is a new
 * page: its room, attempt and last seen class never carry over (CR-L5).
 */
export function LiveClassPage() {
  const { id = '' } = useParams();

  return <LiveClassContent key={id} classId={id} />;
}

interface LiveClassContentProps {
  readonly classId: string;
}

/** The class from the list, and the room in a frame once the person asks to join. Nothing joins, polls or plays on its own. */
function LiveClassContent({ classId }: LiveClassContentProps) {
  const query = useLiveClasses();
  const { refetch } = query;
  const layerRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const actionRef = useRef<HTMLButtonElement>(null);
  // «Verificando…» and its failure come only from the read «Verificar de novo» starts; a
  // background read, such as on window focus, stays silent (A11Y-R N4).
  const [check, setCheck] = useState<ListCheck>('idle');
  const [lastSeen, setLastSeen] = useState<LiveClass | undefined>(undefined);
  const { attempt, join, retry, exit, reset } = useLiveRoom({
    entrance: joinEntrance(classId),
    refreshList: () => {
      void refetch();
    },
    hostRef,
    headingRef,
    actionRef,
  });
  const liveClass = query.data?.find((item) => item.id === classId);

  // The title and date stay once seen, even when a later read no longer lists the class (UX-M1).
  if (liveClass !== undefined && liveClass !== lastSeen) {
    setLastSeen(liveClass);
  }

  const shown = liveClass ?? lastSeen;
  const panel = describeLivePanel(
    { liveClass, loaded: query.data !== undefined, failed: query.isError && !query.isFetching, check },
    attempt,
  );
  const view = attempt.kind === 'room' ? attempt.view : 'component';
  const clientRoom = panel.roomOpen && view === 'client';
  // A class never seen on this page (loading, or unknown) is titled «Aula ao vivo»; the
  // subtitle's line stays empty until the date is known, rather than repeating the title (UX-R N3).
  const title = shown?.title ?? 'Aula ao vivo';
  const subtitle = shown === undefined ? '' : `Aula ao vivo · ${formatLiveDate(shown.startsAt)}`;

  // Client View is modal: the rest of the page is inert while it is open, the band and the
  // frame outside it. A layout effect, so its cleanup runs inside the commit that closes the
  // room, before focus moves to the h2.
  useLayoutEffect(() => {
    const layer = layerRef.current;

    return clientRoom && layer !== null ? inertOutside(layer) : undefined;
  }, [clientRoom]);

  const runAction = (kind: PanelActionKind): void => {
    if (kind === 'join') {
      join();
    } else if (kind === 'retry-join') {
      retry();
    } else if (kind === 'check-again') {
      reset();
      setCheck('checking');
      // A second click cancels the first read, whose promise then follows the new one, so
      // both settle together.
      void refetch().then((result) => {
        setCheck(result.isError ? 'failed' : 'idle');
      });
    } else {
      headingRef.current?.focus();
      void refetch();
    }
  };

  return (
    <>
      <title>{`${title} · OGLAB`}</title>
      <PageHeader title={title} subtitle={subtitle} back={{ to: '/academia', label: 'Voltar à Academia OG' }} />
      <div className="mt-8 grid gap-6 lg:grid-cols-3">
        <LiveRoomPanel
          view={panel}
          headingRef={headingRef}
          actionRef={actionRef}
          onAction={runAction}
          className={panel.roomOpen ? 'lg:col-span-3' : 'lg:col-span-2'}
        />
        {panel.chatNote && (
          <Panel as="section" title="Chat da aula" headingLevel={2} className="flex flex-col items-start gap-4">
            <p className="text-green-gray">O chat da aula abre junto com a sala.</p>
          </Panel>
        )}
        <div ref={layerRef} hidden={!panel.roomOpen} className={layerClasses[view]}>
          {clientRoom && panel.bandStatus !== null && <LiveRoomBand status={panel.bandStatus} onExit={exit} />}
          {/* The meeting client mounts the frame here; React never renders into it. */}
          <div ref={hostRef} className={hostClasses[view]} />
        </div>
      </div>
    </>
  );
}
