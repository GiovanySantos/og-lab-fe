import { useRef } from 'react';
import { useParams } from 'react-router';

import { PageHeader } from '../../components/PageHeader';
import { Panel } from '../../components/Panel';
import { useLiveClasses } from '../academia/api/academyQueries';
import { formatLiveDate } from '../academia/formatLiveDate';
import type { MeetingView } from './meetingClient';
import { type PanelActionKind, describeLivePanel } from './livePanel';
import { LiveRoomPanel } from './LiveRoomPanel';
import { useLiveRoom } from './useLiveRoom';

const hostClasses: Readonly<Record<MeetingView, string>> = {
  // On a computer the room spans both columns and lays out Zoom's video and docked chat.
  component: 'aspect-video w-full overflow-hidden rounded-xl border border-action-green lg:col-span-3',
  // On a phone or tablet Zoom's Client View covers the viewport.
  client: 'fixed inset-0 z-50 bg-plant-black',
};

/**
 * `/academia/aula-ao-vivo/:id` (LIVE-01, LIVE-08): the class from the list, and the room in a
 * frame once the person asks to join. Nothing joins, polls or plays on its own.
 */
export function LiveClassPage() {
  const { id = '' } = useParams();
  const query = useLiveClasses();
  const { refetch } = query;
  const hostRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const { attempt, join, retry, reset } = useLiveRoom({
    classId: id,
    refreshList: () => {
      void refetch();
    },
    hostRef,
    headingRef,
  });
  const liveClass = query.data?.find((item) => item.id === id);
  const panel = describeLivePanel(
    { liveClass, loaded: query.data !== undefined, failed: query.isError && !query.isFetching },
    attempt,
  );
  const title = liveClass?.title ?? 'Aula ao vivo';
  const view = attempt.kind === 'room' ? attempt.view : 'component';

  const runAction = (kind: PanelActionKind): void => {
    if (kind === 'join') {
      join();
    } else if (kind === 'retry-join') {
      retry();
    } else if (kind === 'check-again') {
      reset();
      void refetch();
    } else {
      headingRef.current?.focus();
      void refetch();
    }
  };

  return (
    <>
      <title>{`${title} · OGLAB`}</title>
      <PageHeader
        title={title}
        subtitle={liveClass === undefined ? undefined : `Aula ao vivo · ${formatLiveDate(liveClass.startsAt)}`}
        back={{ to: '/academia', label: 'Voltar à Academia OG' }}
      />
      <div className="mt-8 grid gap-6 lg:grid-cols-3">
        <LiveRoomPanel view={panel} headingRef={headingRef} onAction={runAction} />
        {panel.chatNote && (
          <Panel title="Chat da aula" headingLevel={2}>
            <p className="mt-4 text-green-gray">O chat da aula abre junto com a sala.</p>
          </Panel>
        )}
        {/* The meeting client mounts the frame here; React never renders into it. */}
        <div ref={hostRef} hidden={!panel.roomOpen} className={hostClasses[view]} />
      </div>
    </>
  );
}
