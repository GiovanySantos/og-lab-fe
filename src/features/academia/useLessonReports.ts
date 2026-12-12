import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useEffectEvent, useRef } from 'react';

import type { LessonProgress } from './api/academyContract';
import { lessonsApi, storeLessonProgress } from './api/academyQueries';
import type { PlayerProgress } from './player/LessonPlayer';
import { type Stretch, addStretch } from './player/watchedStretches';

/** How often a playing lesson tells the server where it is. */
export const reportEveryMs = 15_000;
/** The contract's limit of stretches in one report; the rest waits for the next. */
const maxStretches = 50;

interface LessonReports {
  /** What the player says as it plays. */
  readonly onProgress: (progress: PlayerProgress) => void;
  /** Forgets what was not sent yet, when the member undoes the completion. */
  readonly forget: () => void;
}

/**
 * Sends the lesson's progress: every 15 seconds while it plays, when it pauses or ends, when the
 * tab is hidden and when the person leaves. One report at a time; what a failed one carried goes
 * with the next. The server decides what counts as watched (docs/specs/courses.md, «Progress»).
 */
export function useLessonReports(
  courseId: string,
  lessonId: string,
  onSaved: (progress: LessonProgress) => void,
): LessonReports {
  const queryClient = useQueryClient();
  const position = useRef<number | null>(null);
  const stretches = useRef<readonly Stretch[]>([]);
  const sentAt = useRef<number | null>(null);
  const sending = useRef(false);
  const left = useRef(false);
  /** The newest `send`, for the last report, on leaving the lesson. */
  const leaving = useRef<() => void>(() => undefined);

  const send = () => {
    const at = position.current;

    if (at === null || sending.current) {
      return;
    }
    const carried = stretches.current.slice(0, maxStretches);

    stretches.current = stretches.current.slice(maxStretches);
    position.current = null;
    sentAt.current = Date.now();
    sending.current = true;
    lessonsApi
      .report(lessonId, at, carried)
      .then((progress) => {
        sending.current = false;
        storeLessonProgress(queryClient, courseId, lessonId, progress);
        if (left.current) {
          // Left while this report was on its way: what came after it goes now, or never.
          leaving.current();
        } else {
          onSaved(progress);
        }
      })
      .catch(() => {
        sending.current = false;
        // Kept for the next report; the lesson goes on, and nothing interrupts the person.
        stretches.current = carried.reduce((all, { from, to }) => addStretch(all, from, to), stretches.current);
        position.current ??= at;
      });
  };

  const sendNow = useEffectEvent(() => {
    send();
  });

  useEffect(() => {
    const onHidden = () => {
      if (document.visibilityState === 'hidden') {
        sendNow();
      }
    };

    document.addEventListener('visibilitychange', onHidden);
    return () => {
      document.removeEventListener('visibilitychange', onHidden);
    };
  }, []);

  useEffect(() => {
    leaving.current = send;
  });
  useEffect(() => {
    left.current = false;
    return () => {
      left.current = true;
      leaving.current();
    };
  }, []);

  return {
    onProgress: ({ position: at, stretch, settled }) => {
      position.current = at;
      if (stretch !== null) {
        stretches.current = addStretch(stretches.current, stretch.from, stretch.to);
      }
      // The first second played starts the clock, so a lesson just opened is not reported at once.
      sentAt.current ??= Date.now();
      if (settled || Date.now() - sentAt.current >= reportEveryMs) {
        send();
      }
    },
    forget: () => {
      stretches.current = [];
    },
  };
}
