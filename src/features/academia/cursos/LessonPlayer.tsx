import { type SyntheticEvent, useRef, useState } from 'react';

import type { LessonDetail, LessonProgress } from '../api/recordedCoursesContract';
import { CourseIcon } from './courseParts';
import { useLessonProgress } from './useLessonProgress';

/** Below this many seconds from the end, the video starts over instead of resuming. */
const resumeMarginSeconds = 5;

type PlayerState = 'idle' | 'loading' | 'ready' | 'failed';

interface LessonPlayerProps {
  readonly lesson: Pick<LessonDetail, 'id' | 'title' | 'number' | 'videoUrl' | 'positionSeconds' | 'durationSeconds'>;
  readonly onProgress: (result: LessonProgress) => void;
}

/**
 * The lesson's video: the browser's own `<video>` and controls, no download in its menu, no
 * frame, rounded corners. Nothing is fetched until «Assistir» (`preload="none"`): until the
 * first frame arrives a dark placeholder with a play button stands in its place. It resumes at
 * `positionSeconds` and reports the position as it plays (`useLessonProgress`). The video's
 * address is the app's own origin; the playback cookie of the lesson's answer opens it.
 */
export function LessonPlayer({ lesson, onProgress }: LessonPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<PlayerState>('idle');
  const progress = useLessonProgress(lesson.id, onProgress);

  const start = () => {
    const video = videoRef.current;

    if (video === null) {
      return;
    }
    if (state === 'failed') {
      video.load();
    }
    setState('loading');
    video.play().catch(() => {
      // A refused autoplay or a broken source: the `error` event or the placeholder says so.
      setState((current) => (current === 'loading' ? 'idle' : current));
    });
  };

  const resume = (event: SyntheticEvent<HTMLVideoElement>) => {
    const video = event.currentTarget;
    const length = Number.isFinite(video.duration) ? video.duration : lesson.durationSeconds;

    if (lesson.positionSeconds > 0 && lesson.positionSeconds < length - resumeMarginSeconds) {
      video.currentTime = lesson.positionSeconds;
    }
  };

  const ready = state === 'ready';

  return (
    <div className="relative aspect-video w-full flex-none overflow-hidden rounded-[1.375rem] border border-transparent bg-plant-black md:aspect-auto md:min-h-48 md:flex-1">
      <video
        ref={videoRef}
        src={lesson.videoUrl}
        controls={ready}
        controlsList="nodownload"
        preload="none"
        playsInline
        aria-label={`Vídeo da aula ${lesson.number} ${lesson.title}`}
        className="size-full object-contain"
        onContextMenu={(event) => {
          event.preventDefault();
        }}
        onLoadedMetadata={resume}
        onLoadedData={() => {
          setState('ready');
        }}
        onError={() => {
          setState('failed');
        }}
        onPlay={progress.onPlay}
        onPause={progress.onPause}
        onEnded={progress.onEnded}
      />
      {!ready && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-plant-black p-4 text-center">
          <button
            type="button"
            onClick={start}
            disabled={state === 'loading'}
            aria-label={state === 'failed' ? 'Tentar carregar o vídeo de novo' : 'Assistir à aula'}
            className="flex size-19 cursor-pointer items-center justify-center rounded-full border border-transparent bg-off-white/92 text-plant-black disabled:cursor-progress disabled:opacity-72"
          >
            <CourseIcon name="play" size={34} />
          </button>
          <p role="status" className="min-h-5 text-sm text-off-white">
            {state === 'loading' && 'Carregando o vídeo…'}
            {state === 'failed' && 'Não foi possível carregar o vídeo. Tente de novo.'}
          </p>
        </div>
      )}
    </div>
  );
}
