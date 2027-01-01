import { type ReactNode, useEffect, useRef } from 'react';

import { NicknameAvatar } from '../../diarios/diaryParts';
import type { LivePerson } from './api/liveSocketContract';
import { LiveIcon } from './liveRoomIcons';
import type { Stage } from './liveRoomText';
import { type LiveSnapshot, videoKey } from './room/liveConnection';
import { useLiveDevices } from './room/liveDevicesContext';

/** A video track in a `<video>`, muted (voices play on their own) and hidden from screen readers. */
function VideoView({ track, mirrored = false, fit = 'cover' }: { readonly track: MediaStreamTrack; readonly mirrored?: boolean; readonly fit?: 'cover' | 'contain' }) {
  const ref = useRef<HTMLVideoElement>(null);
  const devices = useLiveDevices();

  useEffect(() => {
    const element = ref.current;

    return element === null ? undefined : devices.showVideo(element, track);
  }, [devices, track]);

  return (
    <video
      ref={ref}
      autoPlay
      playsInline
      muted
      aria-hidden="true"
      className={`absolute inset-0 size-full ${fit === 'cover' ? 'object-cover' : 'object-contain'} ${mirrored ? '-scale-x-100' : ''}`}
    />
  );
}

/** The person's camera as this page holds it, or `undefined` while it is off or still arriving. */
function cameraOf(snapshot: LiveSnapshot, person: LivePerson): MediaStreamTrack | undefined {
  return person.cameraOn || (person.participantId === snapshot.me && snapshot.local.camera) ? snapshot.videos.get(videoKey(person.participantId, 'camera')) : undefined;
}

const name = (snapshot: LiveSnapshot, person: LivePerson) => `@${person.nickname}${person.participantId === snapshot.me ? ' (você)' : ''}`;

/** The small dark pill over a video with whose it is. */
function Caption({ children, className = '' }: { readonly children: ReactNode; readonly className?: string }) {
  return <span className={`absolute flex h-7 max-w-[calc(100%-1.5rem)] items-center gap-1.5 rounded-full bg-plant-black/80 px-3 text-[0.8125rem] font-semibold ${className}`}>{children}</span>;
}

function SpeakingPill() {
  return <span className="absolute top-2 right-2 flex h-5.5 items-center rounded-full bg-success-green px-2 text-[0.6875rem] font-bold text-plant-black">falando</span>;
}

/**
 * The stage (the approved canvas, «Sala»): the shared screen with its sharer's camera small
 * beside it, or the person speaking, by their camera or their avatar.
 */
export function LiveStageView({ snapshot, stage }: { readonly snapshot: LiveSnapshot; readonly stage: Stage }) {
  if (stage === null) {
    return (
      <div className="flex min-h-40 flex-1 items-center justify-center rounded-[1.375rem] bg-plant-black p-4 text-center text-green-gray">
        Ninguém na sala ainda.
      </div>
    );
  }

  const { person } = stage;
  const mine = person.participantId === snapshot.me;

  if (stage.kind === 'screen') {
    const screen = snapshot.videos.get(videoKey(person.participantId, 'screen'));
    const camera = cameraOf(snapshot, person);

    return (
      <div className="relative flex min-h-40 flex-1 items-center justify-center overflow-hidden rounded-[1.375rem] bg-plant-black">
        {screen === undefined ? <p className="p-4 text-center text-green-gray">Carregando a tela de @{person.nickname}…</p> : <VideoView track={screen} fit="contain" />}
        {stage.camera && camera !== undefined && (
          <div className="absolute top-3 right-3 aspect-video w-[22%] min-w-24 overflow-hidden rounded-2xl bg-forest-green">
            <VideoView track={camera} mirrored={mine} />
          </div>
        )}
        <Caption className="bottom-3 left-3">
          <LiveIcon name="screen" size={15} />
          <span className="truncate">{mine ? 'Você está compartilhando a tela' : `Tela de @${person.nickname}`}</span>
        </Caption>
      </div>
    );
  }

  const camera = cameraOf(snapshot, person);
  const speaking = snapshot.speaking.has(person.participantId);

  return (
    <div className="relative flex min-h-40 flex-1 flex-col items-center justify-center gap-3 overflow-hidden rounded-[1.375rem] bg-plant-black">
      {camera === undefined ? <NicknameAvatar nickname={person.nickname} size="xl" /> : <VideoView track={camera} mirrored={mine} />}
      <Caption className="bottom-3 left-3">
        <LiveIcon name={person.micOn ? 'mic' : 'mic-off'} size={15} />
        <span className="truncate">{name(snapshot, person)}</span>
        <span className="sr-only">{speaking ? ', falando agora' : person.micOn ? ', microfone ligado' : ', mudo'}</span>
      </Caption>
      {speaking && <SpeakingPill />}
    </div>
  );
}

/** The row of up to six people under the stage; on a phone it scrolls sideways. */
export function LiveThumbnails({ snapshot, people }: { readonly snapshot: LiveSnapshot; readonly people: readonly LivePerson[] }) {
  if (people.length === 0) {
    return null;
  }

  return (
    <ul aria-label="Câmeras" className="flex flex-none gap-2 max-md:overflow-x-auto max-md:pb-1">
      {people.map((person) => {
        const camera = cameraOf(snapshot, person);
        const speaking = snapshot.speaking.has(person.participantId);

        return (
          <li
            key={person.participantId}
            className={`relative flex flex-none items-center justify-center overflow-hidden rounded-[1.375rem] bg-plant-black/40 pb-4 max-md:size-24 md:h-[7.375rem] md:min-w-0 md:flex-1 short:md:h-24 ${
              speaking ? 'outline-2 -outline-offset-2 outline-success-green' : ''
            }`}
          >
            {camera === undefined ? (
              <span className="relative flex">
                <NicknameAvatar nickname={person.nickname} size="lg" />
                <span
                  aria-hidden="true"
                  className={`absolute -right-1 -bottom-1 flex size-5.5 items-center justify-center rounded-full text-plant-black ${person.micOn ? 'bg-success-green' : 'bg-alert-red'}`}
                >
                  <LiveIcon name={person.micOn ? 'mic' : 'mic-off'} size={12} />
                </span>
              </span>
            ) : (
              <VideoView track={camera} mirrored={person.participantId === snapshot.me} />
            )}
            <span className="absolute inset-x-1 bottom-1.5 truncate text-center text-xs font-semibold [text-shadow:0_1px_2px_var(--color-plant-black)]">
              {name(snapshot, person)}
              <span className="sr-only">{speaking ? ', falando agora' : person.micOn ? ', microfone ligado' : ', mudo'}</span>
            </span>
            {speaking && <SpeakingPill />}
          </li>
        );
      })}
    </ul>
  );
}
