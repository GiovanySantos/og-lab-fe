import { type CSSProperties, type KeyboardEvent, type ReactNode, useEffect, useRef, useState } from 'react';

import { Button } from '../../../components/Button';
import { PlayerIcon } from './PlayerIcon';
import { enterFullscreen, fullscreenSupported, leaveFullscreen } from './fullscreen';
import { formatVideoTime } from './videoTime';
import type { Stretch } from './watchedStretches';

/** What the player tells the lesson, about four times a second while it plays. */
export interface PlayerProgress {
  readonly position: number;
  /** The part just played; `null` when the person only moved. */
  readonly stretch: Stretch | null;
  /** Paused or ended: a good moment to save. */
  readonly settled: boolean;
}

interface LessonPlayerProps {
  readonly title: string;
  /** The video's address; `undefined` while it is being asked for. A new one resumes where the last stopped. */
  readonly src: string | undefined;
  /** The video cannot be shown now (AULA-07). */
  readonly unavailable: boolean;
  /** The length the server knows, shown before the video loads. */
  readonly durationSeconds: number;
  /** Where the member stopped. */
  readonly startAt: number;
  readonly onProgress: (progress: PlayerProgress) => void;
  /** The browser could not load or go on with `src`. */
  readonly onFailure: () => void;
  readonly onRetry: () => void;
  /** Shown over the picture once the video ends, such as the link to the next lesson. */
  readonly ending: ReactNode;
  readonly className?: string;
}

const jumpSeconds = 10;
const rates: readonly number[] = [0.75, 1, 1.25, 1.5, 2];
/** Stopped this close to the end, a lesson opens from its start. */
const endMargin = 5;

const controlClasses =
  'flex size-11 flex-none cursor-pointer items-center justify-center rounded-full border border-transparent text-sm font-bold hover:bg-off-white/14 active:bg-off-white/20';

function rangeFill(value: number, max: number): CSSProperties & Record<'--range-fill', string> {
  return { '--range-fill': `${String(max > 0 ? (value / max) * 100 : 0)}%` };
}

/**
 * The lesson's player (docs/specs/courses.md, «Lesson»): the browser's own `<video>` under the
 * project's controls. Nothing is downloaded before the first play, and nothing plays by itself.
 * Space or K, the arrows, M and F work only while focus is inside the player. What was played is
 * told as stretches of the video, so a jump ahead never counts as watched.
 */
export function LessonPlayer({
  title,
  src,
  unavailable,
  durationSeconds,
  startAt,
  onProgress,
  onFailure,
  onRetry,
  ending,
  className = '',
}: LessonPlayerProps) {
  const start = startAt >= durationSeconds - endMargin ? 0 : startAt;
  const playerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  /** The last position known, which a video that loads (again) goes back to. */
  const positionRef = useRef(start);
  /** Where the stretch being played began; `null` while a jump is under way. */
  const playedFrom = useRef<number | null>(null);
  /** The person asked to play, even if the video is not there yet. */
  const wantsPlay = useRef(false);
  /** The video has loaded and is at `positionRef`: until then its own time says nothing. */
  const loaded = useRef(false);
  const [position, setPosition] = useState(start);
  const [length, setLength] = useState(durationSeconds);
  const [playing, setPlaying] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [ended, setEnded] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [rate, setRate] = useState(1);
  const [fullscreen, setFullscreen] = useState(false);

  // Also when the video comes back after being unavailable: that one is a new element.
  useEffect(() => {
    const video = videoRef.current;

    if (video !== null) {
      video.volume = volume;
      video.muted = muted;
      // The default too: a video that loads again starts at it.
      video.defaultPlaybackRate = rate;
      video.playbackRate = rate;
    }
  }, [unavailable, volume, muted, rate]);

  // The controls hide while the video is unavailable: focus on one of them stays in the player.
  useEffect(() => {
    if (unavailable && playerRef.current?.contains(document.activeElement) === true) {
      playerRef.current.focus({ preventScroll: true });
    }
  }, [unavailable]);

  useEffect(() => {
    const onChange = () => {
      setFullscreen(document.fullscreenElement !== null && document.fullscreenElement === playerRef.current);
    };

    document.addEventListener('fullscreenchange', onChange);
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
    };
  }, []);

  const play = () => {
    const video = videoRef.current;

    wantsPlay.current = true;
    setEnded(false);
    setPlaying(true);
    if (video === null || src === undefined) {
      setWaiting(true);
      return;
    }
    video.play().catch(() => {
      // Refused by the browser or cut by a failure, which `onError` handles.
      setPlaying(false);
      setWaiting(false);
    });
  };

  // An address that arrives after the person pressed play, or a renewed one, goes on by itself.
  useEffect(() => {
    const video = videoRef.current;

    if (video !== null && src !== undefined && wantsPlay.current) {
      video.play().catch(() => {
        setPlaying(false);
        setWaiting(false);
      });
    }
  }, [src]);

  const moveTo = (target: number) => {
    const next = Math.min(Math.max(0, target), length);
    const video = videoRef.current;

    playedFrom.current = null;
    positionRef.current = next;
    setPosition(next);
    setEnded(false);
    if (video !== null && loaded.current) {
      video.currentTime = next;
    }
    onProgress({ position: next, stretch: null, settled: false });
  };

  const toggle = () => {
    if (playing) {
      wantsPlay.current = false;
      setPlaying(false);
      setWaiting(false);
      videoRef.current?.pause();
      return;
    }
    if (ended) {
      moveTo(0);
    }
    // The button over the picture goes away with the click that used it.
    playerRef.current?.focus({ preventScroll: true });
    play();
  };

  const toggleMuted = () => {
    setMuted(!muted);
  };

  const changeVolume = (next: number) => {
    setMuted(next === 0);
    // At zero the last volume heard is kept, for «Ativar som».
    if (next > 0) {
      setVolume(next);
    }
  };

  const changeRate = () => {
    setRate(rates[(rates.indexOf(rate) + 1) % rates.length] ?? 1);
  };

  const toggleFullscreen = () => {
    if (document.fullscreenElement) {
      leaveFullscreen();
    } else if (playerRef.current !== null && videoRef.current !== null) {
      enterFullscreen(playerRef.current, videoRef.current);
    }
  };

  /** Tells the stretch played since the last time, up to where the video is. */
  const report = (settled: boolean) => {
    const video = videoRef.current;

    if (video === null || !loaded.current) {
      return;
    }
    const now = video.currentTime;
    const from = playedFrom.current;

    positionRef.current = now;
    setPosition(now);
    if (from !== null && now > from) {
      playedFrom.current = now;
      onProgress({ position: now, stretch: { from, to: now }, settled });
    } else if (settled) {
      onProgress({ position: now, stretch: null, settled });
    }
  };

  const handleKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (unavailable || event.ctrlKey || event.metaKey || event.altKey || !(event.target instanceof HTMLElement)) {
      return;
    }
    const key = event.key.toLowerCase();
    const onAction = event.target.closest('button, a') !== null;
    const onVolume = event.target.closest('[data-volume]') !== null;

    if (key === 'k' || (key === ' ' && !onAction)) {
      toggle();
    } else if ((key === 'arrowleft' || key === 'arrowright') && !onVolume) {
      moveTo(positionRef.current + (key === 'arrowleft' ? -jumpSeconds : jumpSeconds));
    } else if (key === 'm') {
      toggleMuted();
    } else if (key === 'f') {
      toggleFullscreen();
    } else {
      return;
    }
    event.preventDefault();
  };

  const rateText = String(rate).replace('.', ',');
  const times = `${formatVideoTime(position)} / ${formatVideoTime(length)}`;

  return (
    <div
      ref={playerRef}
      role="region"
      aria-label={`Player da aula ${title}`}
      tabIndex={0}
      onKeyDown={handleKey}
      className={`flex flex-col overflow-hidden rounded-pill bg-plant-black text-off-white ${className}`}
    >
      {/* In full screen the picture takes what the controls leave, on a phone too. */}
      <div className={`relative min-h-0 flex-1 ${fullscreen ? '' : 'max-md:aspect-video max-md:flex-none'}`}>
        {!unavailable && (
          <video
            ref={videoRef}
            src={src}
            preload="none"
            playsInline
            tabIndex={-1}
            aria-hidden="true"
            className="absolute inset-0 size-full cursor-pointer object-contain"
            onClick={toggle}
            onLoadStart={() => {
              loaded.current = false;
              playedFrom.current = null;
            }}
            onLoadedMetadata={(event) => {
              const video = event.currentTarget;

              if (Number.isFinite(video.duration) && video.duration > 0) {
                setLength(video.duration);
              }
              if (positionRef.current > 0) {
                video.currentTime = positionRef.current;
              }
              loaded.current = true;
            }}
            onPlaying={(event) => {
              playedFrom.current = event.currentTarget.currentTime;
              // The system may start it too, as the headphones' button does.
              wantsPlay.current = true;
              setPlaying(true);
              setWaiting(false);
            }}
            onWaiting={() => {
              setWaiting(true);
            }}
            onSeeking={() => {
              playedFrom.current = null;
            }}
            onSeeked={(event) => {
              playedFrom.current = event.currentTarget.currentTime;
            }}
            onTimeUpdate={() => {
              report(false);
            }}
            onPause={(event) => {
              report(true);
              playedFrom.current = null;
              // Paused by the system, as by a call; a video that failed goes on with its new address.
              if (!event.currentTarget.error) {
                wantsPlay.current = false;
              }
              setPlaying(false);
            }}
            onEnded={() => {
              report(true);
              wantsPlay.current = false;
              setPlaying(false);
              setWaiting(false);
              setEnded(true);
            }}
            onError={() => {
              loaded.current = false;
              playedFrom.current = null;
              setWaiting(wantsPlay.current);
              onFailure();
            }}
          />
        )}
        <p role="status" className="sr-only">
          {unavailable ? '' : ended ? 'Fim da aula.' : waiting ? 'Carregando o vídeo…' : ''}
        </p>
        {unavailable && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 overflow-y-auto p-5 text-center">
            <p role="alert">O vídeo desta aula está indisponível agora. Tente de novo mais tarde.</p>
            <Button
              variant="secondary"
              onClick={() => {
                // This button goes away with the click that used it.
                playerRef.current?.focus({ preventScroll: true });
                onRetry();
              }}
            >
              Tentar novamente
            </Button>
          </div>
        )}
        {!unavailable && ended && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 overflow-y-auto bg-plant-black/85 p-5 text-center">
            <p className="text-card-title font-bold">Fim da aula</p>
            {ending}
          </div>
        )}
        {!unavailable && !ended && !playing && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <button
              type="button"
              aria-label={position > 0 ? `Continuar de ${formatVideoTime(position)}` : 'Assistir à aula'}
              onClick={toggle}
              className="pointer-events-auto flex size-21 cursor-pointer items-center justify-center rounded-full border border-transparent bg-success-green pl-1 text-plant-black hover:bg-botanical-green"
            >
              <PlayerIcon name="play" size={36} />
            </button>
          </div>
        )}
        {waiting && playing && !unavailable && (
          <p aria-hidden="true" className="absolute inset-x-0 bottom-3 text-center text-sm">
            <span className="rounded-full bg-plant-black/75 px-3 py-1">Carregando o vídeo…</span>
          </p>
        )}
      </div>
      {/* Unavailable, the controls keep their room, so the page around the player never moves. */}
      <div className={`flex flex-col bg-oglab-green/90 px-3.5 pt-1.5 pb-3 ${unavailable ? 'invisible' : ''}`}>
        <input
          type="range"
          aria-label="Posição no vídeo"
          aria-valuetext={`${formatVideoTime(position)} de ${formatVideoTime(length)}`}
          min={0}
          max={Math.max(1, Math.floor(length))}
          step={1}
          value={Math.floor(position)}
          onChange={(event) => {
            moveTo(event.currentTarget.valueAsNumber);
          }}
          className="media-range w-full"
          style={rangeFill(position, length)}
        />
        <div className="flex flex-wrap items-center gap-1">
          <button type="button" aria-label={playing ? 'Pausar' : 'Assistir'} onClick={toggle} className={controlClasses}>
            <PlayerIcon name={playing ? 'pause' : 'play'} />
          </button>
          <button
            type="button"
            aria-label="Voltar 10 segundos"
            onClick={() => {
              moveTo(positionRef.current - jumpSeconds);
            }}
            className={controlClasses}
          >
            −10
          </button>
          <button
            type="button"
            aria-label="Avançar 10 segundos"
            onClick={() => {
              moveTo(positionRef.current + jumpSeconds);
            }}
            className={controlClasses}
          >
            +10
          </button>
          {/* On a phone the six buttons fill the line: the time takes the one above them. */}
          <p className="px-2 text-item whitespace-nowrap tabular-nums max-sm:order-first max-sm:w-full">{times}</p>
          <span className="flex-1" />
          <button type="button" aria-label={muted ? 'Ativar som' : 'Silenciar'} onClick={toggleMuted} className={controlClasses}>
            <PlayerIcon name={muted ? 'muted' : 'volume'} />
          </button>
          <input
            type="range"
            data-volume=""
            aria-label="Volume"
            aria-valuetext={`${String(Math.round((muted ? 0 : volume) * 100))}%`}
            min={0}
            max={1}
            step={0.05}
            value={muted ? 0 : volume}
            onChange={(event) => {
              changeVolume(event.currentTarget.valueAsNumber);
            }}
            className="media-range w-22 max-lg:hidden"
            style={rangeFill(muted ? 0 : volume, 1)}
          />
          <button
            type="button"
            aria-label={`Velocidade: ${rateText} ${rate === 1 ? 'vez' : 'vezes'}`}
            onClick={changeRate}
            className={controlClasses}
          >
            {rateText}×
          </button>
          {fullscreenSupported() && (
            <button
              type="button"
              aria-label={fullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
              onClick={toggleFullscreen}
              className={controlClasses}
            >
              <PlayerIcon name="fullscreen" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
