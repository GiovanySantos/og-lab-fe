import { useCallback, useEffect, useRef } from 'react';

import type { LessonProgress } from '../api/recordedCoursesContract';
import { learningApi } from './api/learningApi';

/** Reading 10: the app reports the position every 15 seconds while the video plays. */
export const progressIntervalMs = 15_000;

/** What the handlers read of the `<video>`'s events. */
interface VideoEvent {
  readonly currentTarget: HTMLVideoElement;
}

export interface ProgressHandlers {
  readonly onPlay: (event: VideoEvent) => void;
  readonly onPause: (event: VideoEvent) => void;
  readonly onEnded: (event: VideoEvent) => void;
}

/**
 * Reports where the person is in the lesson's video (`PUT /academy/lessons/{id}/progress`):
 * every 15 s of playback, on pause, at the end, and when the player goes away while it plays.
 * The same second is never sent twice in a row; a failed report is dropped, and the next one
 * carries the position again. `onResult` receives every answer. The player is keyed by the
 * lesson, so one hook serves one lesson.
 */
export function useLessonProgress(lessonId: string, onResult: (result: LessonProgress) => void): ProgressHandlers {
  const playing = useRef<{ readonly video: HTMLVideoElement; readonly timer: ReturnType<typeof setInterval> } | null>(null);
  const lastSent = useRef<number | null>(null);
  const resultRef = useRef(onResult);

  useEffect(() => {
    resultRef.current = onResult;
  }, [onResult]);

  const report = useCallback(
    (video: HTMLVideoElement) => {
      const position = Math.floor(video.currentTime);

      if (position === lastSent.current) {
        return;
      }
      lastSent.current = position;
      learningApi.reportProgress(lessonId, position).then(
        (result) => {
          resultRef.current(result);
        },
        () => {
          lastSent.current = null;
        },
      );
    },
    [lessonId],
  );

  /** Ends the 15 s reports, and gives the video that was playing, if any. */
  const stop = useCallback((): HTMLVideoElement | null => {
    const current = playing.current;

    if (current === null) {
      return null;
    }
    clearInterval(current.timer);
    playing.current = null;
    return current.video;
  }, []);

  useEffect(
    () => () => {
      const video = stop();

      if (video !== null) {
        report(video);
      }
    },
    [report, stop],
  );

  const reportNow = (event: VideoEvent) => {
    stop();
    report(event.currentTarget);
  };

  return {
    onPlay: (event) => {
      const video = event.currentTarget;
      stop();
      playing.current = {
        video,
        timer: setInterval(() => {
          report(video);
        }, progressIntervalMs),
      };
    },
    onPause: reportNow,
    onEnded: reportNow,
  };
}
