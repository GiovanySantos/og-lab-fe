import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import { useLiveText } from '../../../components/useLiveText';
import type { AdminCourse } from '../../academia/api/recordedCoursesContract';
import { academyAdminKeys } from './academyAdminApi';
import { academyFailureMessage, academyRefusal } from './academyAdminErrors';

interface CourseWrite {
  readonly send: () => Promise<AdminCourse>;
  /** The status line once it lands, such as «Módulo criado.». */
  readonly success: string;
}

export interface CourseWrites {
  /** Sends one write of the course; a second one while the first runs does nothing. */
  readonly run: (send: () => Promise<AdminCourse>, success: string) => void;
  readonly pending: boolean;
  /** The last write's refusal or failure, in pt-BR, or `null`. */
  readonly error: string | null;
  /** The status line after the last write that landed. */
  readonly status: string;
}

/**
 * The editor's writes (academy v1, reading 15): every course, module and lesson write answers the
 * whole course, which replaces the one on screen, and the overview is read again for its counts.
 * A `stale` or `notFound` answer reads the course again, so the screen shows what is there now.
 */
export function useCourseWrites(courseId: string): CourseWrites {
  const queryClient = useQueryClient();
  const live = useLiveText();
  const mutation = useMutation({
    mutationFn: ({ send }: CourseWrite) => send(),
    onMutate: () => {
      live.clear();
    },
    onSuccess: (course, { success }) => {
      queryClient.setQueryData(academyAdminKeys.course(courseId), course);
      live.announceLater(success);
    },
    onError: (error) => {
      const refusal = academyRefusal(error);
      if (refusal === 'stale' || refusal === 'notFound') {
        void queryClient.invalidateQueries({ queryKey: academyAdminKeys.course(courseId) });
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: academyAdminKeys.overview() });
    },
    gcTime: 0,
  });
  const { mutate, isPending } = mutation;

  const run = useCallback(
    (send: () => Promise<AdminCourse>, success: string) => {
      if (!isPending) {
        mutate({ send, success });
      }
    },
    [mutate, isPending],
  );

  return {
    run,
    pending: isPending,
    error: mutation.isError ? academyFailureMessage(mutation.error) : null,
    status: live.text,
  };
}
