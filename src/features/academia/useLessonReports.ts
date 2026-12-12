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
  /** The member completed the lesson or undid it: a report already on its way answers an older state. */
  readonly outdate: () => void;
}

/**
 * Sends the lesson's progress: every 15 seconds while it plays, when it pauses or ends, when the
 * tab is hidden and when the person leaves. One report at a time: one asked for meanwhile goes as
 * soon as that one is answered, and what a failed one carried goes with the next. The server decides what counts as watched (docs/specs/courses.md, «Progress»).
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
  /** A report was asked for while another was on its way. */
  const again = useRef(false);
  /** Grows when the member completes the lesson or undoes it. */
  const era = useRef(0);
  const left = useRef(false);
  /** The newest `send`, for a report that waits for another or for the person to leave. */
  const newestSend = useRef<() => void>(() => undefined);

  const answered = () => {
    sending.current = false;
    if (again.current) {
      again.current = false;
      newestSend.current();
    }
  };

  const send = () => {
    const at = position.current;

    if (at === null) {
      return;
    }
    if (sending.current) {
      again.current = true;
      return;
    }
    const sentIn = era.current;
    const carried = stretches.current.slice(0, maxStretches);

    stretches.current = stretches.current.slice(maxStretches);
    position.current = null;
    sentAt.current = Date.now();
    sending.current = true;
    lessonsApi
      .report(lessonId, at, carried)
      .then((progress) => {
        if (sentIn === era.current) {
          storeLessonProgress(queryClient, courseId, lessonId, progress);
          if (!left.current) {
            onSaved(progress);
          }
        }
        answered();
      })
      .catch(() => {
        // Kept for the next report; the lesson goes on, and nothing interrupts the person.
        stretches.current = carried.reduce((all, { from, to }) => addStretch(all, from, to), stretches.current);
        position.current ??= at;
        answered();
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
    newestSend.current = send;
  });
  useEffect(() => {
    left.current = false;
    return () => {
      left.current = true;
      newestSend.current();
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
    outdate: () => {
      era.current += 1;
    },
  };
}
