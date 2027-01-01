import { useEffect, useId, useState } from 'react';
import { useNavigate, useParams } from 'react-router';

import { Button } from '../../../components/Button';
import { ButtonLink } from '../../../components/ButtonLink';
import { ConversationBar } from '../../../components/ConversationBar';
import { Dialog } from '../../../components/Dialog';
import { PageTitle } from '../../../components/PageTitle';
import { Tile } from '../../../components/Tile';
import { ToastProvider } from '../../../components/Toast';
import { useToast } from '../../../components/toastContext';
import { usePhoneFullScreen } from '../../../lib/phoneFullScreen';
import { useMediaQuery } from '../../../lib/useMediaQuery';
import { useSession } from '../../auth/useSession';
import { BodyState } from '../../diarios/diaryParts';
import { DiaryIcon } from '../../diarios/diaryIcons';
import { academiaPath } from './api/liveRoomPaths';
import { type LiveTicketFailure, isLiveClassId, liveTicketFailureTexts } from './api/liveSocketContract';
import { LiveControls } from './LiveControls';
import { LiveIcon } from './liveRoomIcons';
import { EndClassButton, LivePeopleList } from './LivePeople';
import { formatElapsed, liveCloseTexts, peopleCount, pickStage, pickThumbnails, raisedHands, stageLayers, stoppedToasts } from './liveRoomText';
import { LiveStageView, LiveThumbnails } from './LiveStage';
import type { LiveConnection, LiveSnapshot } from './room/liveConnection';
import { useLiveDevices } from './room/liveDevicesContext';
import { type LiveRoom, useLiveRoom } from './room/useLiveRoom';

/** The side-by-side layout, from `md` (48rem), as the shell's. */
const wideQuery = '(min-width: 48rem)';

/**
 * Below `md` the room holds the whole window (Academia contract, section 6; the approved canvas,
 * «CelSala»), as a «Canais» room does: its bar on top and its controls at the foot, above the
 * home indicator.
 */
const phoneRoomClasses =
  'max-md:fixed max-md:inset-0 max-md:z-10 max-md:rounded-none max-md:border-0 max-md:px-3 max-md:pt-0 max-md:pb-[calc(0.75rem+env(safe-area-inset-bottom))]';

/** The ticket failures after which entering again may work. */
const retryable: ReadonlySet<LiveTicketFailure> = new Set(['roomFull', 'rateLimited', 'unavailable']);

/** The time now, a second at a time, for the «AO VIVO» clock. */
function useNow(): number {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(Date.now());
    }, 1000);

    return () => {
      window.clearInterval(timer);
    };
  }, []);
  return now;
}

/**
 * The live class room, `/academia/ao-vivo/:classId` (contracts/academy-live/v1/, «The socket»;
 * the canvas «Sala» and «CelSala» approved by the owner on 2026-12-31): the page asks a ticket
 * and enters at once, with the microphone, the camera and the screen off.
 */
export function LiveRoomPage() {
  return (
    <ToastProvider>
      <LiveRoomScreen />
    </ToastProvider>
  );
}

function LiveRoomScreen() {
  const { classId } = useParams();
  const valid = isLiveClassId(classId);
  const wide = useMediaQuery(wideQuery, true);
  const room = useLiveRoom(valid ? classId : null);
  const snapshot = room.snapshot;
  const title = snapshot?.title ?? null;

  usePhoneFullScreen(!wide);

  return (
    <>
      <title>{title === null ? 'Aula ao vivo · Academia OG · OGLAB' : `${title} · Aula ao vivo · OGLAB`}</title>
      <PageTitle className="sr-only">Aula ao vivo</PageTitle>
      {!valid ? (
        <Notice text={liveTicketFailureTexts.invalidInput} />
      ) : snapshot === null || snapshot.status === 'connecting' || snapshot.status === 'reconnecting' ? (
        <Tile tone="dark" label="Sala da aula" className={`${phoneRoomClasses} md:min-h-0 md:flex-1`}>
          <BodyState role="status" icon={<LiveIcon name="people" />} title={snapshot?.status === 'reconnecting' ? 'Reconectando…' : 'Entrando na sala…'} />
        </Tile>
      ) : snapshot.status === 'closed' ? (
        <Closed snapshot={snapshot} room={room} />
      ) : (
        <OpenRoom snapshot={snapshot} connection={room.connection} wide={wide} />
      )}
    </>
  );
}

/** Why the reader is not in the room, with the way back and, where it may help, «Tentar de novo». */
function Notice({ text, onRetry }: { readonly text: string; readonly onRetry?: (() => void) | undefined }) {
  return (
    <Tile tone="dark" label="Sala da aula" className={`${phoneRoomClasses} md:min-h-0 md:flex-1`}>
      <BodyState role="alert" icon={<DiaryIcon name="alert" />} title={text}>
        <div className="flex flex-wrap justify-center gap-2.5">
          {onRetry !== undefined && <Button onClick={onRetry}>Tentar de novo</Button>}
          <ButtonLink to={academiaPath} variant={onRetry === undefined ? 'primary' : 'secondary'}>
            Voltar à Academia
          </ButtonLink>
        </div>
      </BodyState>
    </Tile>
  );
}

function Closed({ snapshot, room }: { readonly snapshot: LiveSnapshot; readonly room: LiveRoom }) {
  const { ticketFailure, closeReason } = snapshot;

  if (ticketFailure !== null) {
    return <Notice text={liveTicketFailureTexts[ticketFailure]} onRetry={retryable.has(ticketFailure) ? room.retry : undefined} />;
  }

  const reason = closeReason === null || closeReason === 'left' ? 'closed' : closeReason;

  return <Notice text={liveCloseTexts[reason]} onRetry={reason === 'failed' || reason === 'removed' ? room.retry : undefined} />;
}

function OpenRoom({ snapshot, connection, wide }: { readonly snapshot: LiveSnapshot; readonly connection: LiveConnection | null; readonly wide: boolean }) {
  const navigate = useNavigate();
  const showToast = useToast();
  const devices = useLiveDevices();
  const { state } = useSession();
  const titleId = useId();
  const peopleId = useId();
  const now = useNow();
  const [peopleOpen, setPeopleOpen] = useState(false);
  const stage = pickStage(snapshot);
  const thumbnails = pickThumbnails(snapshot, stage);
  const stagePerson = stage?.kind === 'person' ? stage.person.participantId : null;
  const canEnd = snapshot.role === 'host' || (state.status === 'signedIn' && state.user.isAdmin);
  const host = snapshot.people.find((person) => person.role === 'host');
  const elapsed = snapshot.openedAt === null ? '' : formatElapsed(now - Date.parse(snapshot.openedAt));
  const count = snapshot.people.length;
  const hands = raisedHands(snapshot.people).length;
  const { stopped } = snapshot;

  useEffect(() => {
    connection?.setLayers(stageLayers(stagePerson, wide));
  }, [connection, stagePerson, wide]);

  useEffect(() => {
    if (stopped !== null) {
      showToast(stoppedToasts[stopped]);
      connection?.acknowledge();
    }
  }, [stopped, connection, showToast]);

  const leave = () => {
    connection?.leave();
    void navigate(academiaPath);
  };
  const end = canEnd ? <EndClassButton connection={connection} className={wide ? 'min-h-11' : 'w-full'} /> : null;
  const controls = <LiveControls snapshot={snapshot} connection={connection} wide={wide} canShareScreen={devices.canShareScreen} onLeave={leave} endSlot={end} />;

  if (!wide) {
    return (
      <Tile tone="dark" labelledBy={titleId} className={phoneRoomClasses}>
        <div className="-mx-3">
          <ConversationBar
            titleId={titleId}
            title={snapshot.title ?? ''}
            back={{ to: academiaPath, label: 'Academia' }}
            subtitle={`Ao vivo · ${elapsed} · ${peopleCount(count)}`}
            actions={
              <button
                type="button"
                onClick={() => {
                  setPeopleOpen(true);
                }}
                className="relative flex size-11 cursor-pointer items-center justify-center rounded-full bg-off-white/12 text-off-white hover:bg-off-white/20"
              >
                <LiveIcon name="people" size={22} />
                <span className="sr-only">Pessoas e mãos levantadas{hands > 0 ? `, ${String(hands)} ${hands === 1 ? 'mão levantada' : 'mãos levantadas'}` : ''}</span>
                {hands > 0 && (
                  <span aria-hidden="true" className="absolute top-0.5 right-0.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-og-gold px-1 text-[0.6875rem] font-bold text-plant-black">
                    {hands}
                  </span>
                )}
              </button>
            }
          />
        </div>
        <LiveStageView snapshot={snapshot} stage={stage} />
        <LiveThumbnails snapshot={snapshot} people={thumbnails} />
        <p className="text-xs text-green-gray">Nada desta aula é gravado.</p>
        {controls}
        {peopleOpen && (
          <Dialog
            title={`Pessoas · ${String(count)}`}
            onDismiss={() => {
              setPeopleOpen(false);
            }}
            footer={
              <Button
                variant="secondary"
                onClick={() => {
                  setPeopleOpen(false);
                }}
              >
                Fechar
              </Button>
            }
          >
            <LivePeopleList snapshot={snapshot} connection={connection} />
          </Dialog>
        )}
      </Tile>
    );
  }

  return (
    <div className="flex flex-col gap-2.5 md:grid md:min-h-0 md:flex-1 md:grid-cols-12 md:grid-rows-[minmax(0,1fr)]">
      <Tile tone="dark" labelledBy={titleId} className="md:col-span-9 md:min-h-0 md:overflow-hidden">
        <div className="flex flex-none flex-wrap items-center gap-x-3 gap-y-1">
          <h2 id={titleId} className="text-[1.375rem] font-bold wrap-break-word">
            {snapshot.title}
          </h2>
          <span className="inline-flex h-6.5 flex-none items-center gap-1 rounded-full bg-og-gold px-2.5 text-xs font-semibold tracking-[0.04em] text-tile-dark">
            <span aria-hidden="true" className="size-2 rounded-full bg-tile-dark" />
            AO VIVO · {elapsed}
          </span>
          <span className="text-sm text-green-gray">
            {count} de {snapshot.capacity}
            {host === undefined ? '' : ` · com @${host.nickname}`}
          </span>
          <span className="ml-auto text-[0.8125rem] text-green-gray">Nada desta aula é gravado</span>
        </div>
        <LiveStageView snapshot={snapshot} stage={stage} />
        <LiveThumbnails snapshot={snapshot} people={thumbnails} />
        {controls}
      </Tile>
      <Tile tone="deep-green" labelledBy={peopleId} className="md:col-span-3 md:min-h-0">
        <h2 id={peopleId} className="text-card-title font-bold">
          Pessoas · {count}
        </h2>
        <LivePeopleList snapshot={snapshot} connection={connection} />
      </Tile>
    </div>
  );
}
