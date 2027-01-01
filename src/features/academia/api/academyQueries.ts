import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { getJson, requestJson } from '../../../lib/http';
import { type LiveClassesResponse, parseLiveClassesResponse } from './academyContract';
import { type LiveSummary, parseLiveSummary } from './liveSummaryContract';
import { parseTracksSummary } from './tracksSummaryContract';

export const academyPaths = {
  courses: '/academy/courses',
  liveClasses: '/academy/live-classes',
  tracks: '/academy/tracks',
  live: '/academy/live',
} as const;

/** The live writes the entrance makes (academy live v1). */
export const academyLivePaths = {
  reminder: (classId: string) => `/academy/live/${encodeURIComponent(classId)}/reminder`,
  notifyNext: '/academy/live/notify-next',
} as const;

const academyRootKey = ['academy'] as const;

export const academyKeys = {
  all: academyRootKey,
  liveClasses: () => [...academyRootKey, 'live-classes'] as const,
  tracks: () => [...academyRootKey, 'tracks'] as const,
  live: () => [...academyRootKey, 'live'] as const,
};

const selectLiveClasses = (response: LiveClassesResponse) => response.liveClasses;

export function useLiveClasses() {
  return useQuery({
    queryKey: academyKeys.liveClasses(),
    queryFn: ({ signal }) => getJson(academyPaths.liveClasses, parseLiveClassesResponse, signal),
    select: selectLiveClasses,
  });
}

/** The entrance's recorded side: the reader's level, the lesson to continue and the tracks. */
export function useTracksSummary() {
  return useQuery({
    queryKey: academyKeys.tracks(),
    queryFn: ({ signal }) => getJson(academyPaths.tracks, parseTracksSummary, signal),
  });
}

/** The entrance's live side: the room open now, the next classes and the reader's reminders. */
export function useLiveSummary() {
  return useQuery({
    queryKey: academyKeys.live(),
    queryFn: ({ signal }) => getJson(academyPaths.live, parseLiveSummary, signal),
  });
}

// A write is never cancelled by a query's signal: it runs to its answer or its timeout.
const writeSignal = () => new AbortController().signal;
const ignoreBody = () => null;

interface ToggleVariables {
  readonly on: boolean;
}

/**
 * «Lembrar» on a scheduled class: `PUT` turns the reminder on, `DELETE` off. The live summary
 * is set from the answer's intent at once and read again after.
 */
export function useClassReminder(classId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ on }: ToggleVariables) =>
      requestJson(on ? 'PUT' : 'DELETE', academyLivePaths.reminder(classId), { parse: ignoreBody, signal: writeSignal() }),
    onSuccess: (_data, { on }) => {
      queryClient.setQueryData<LiveSummary>(academyKeys.live(), (summary) =>
        summary === undefined
          ? summary
          : {
              ...summary,
              upcoming: summary.upcoming.map((item) => (item.id === classId ? { ...item, reminded: on } : item)),
            },
      );
      void queryClient.invalidateQueries({ queryKey: academyKeys.live() });
    },
  });
}

/** «Me avise da próxima», when nothing is scheduled: `PUT` on, `DELETE` off. */
export function useNotifyNext() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ on }: ToggleVariables) =>
      requestJson(on ? 'PUT' : 'DELETE', academyLivePaths.notifyNext, { parse: ignoreBody, signal: writeSignal() }),
    onSuccess: (_data, { on }) => {
      queryClient.setQueryData<LiveSummary>(academyKeys.live(), (summary) =>
        summary === undefined ? summary : { ...summary, notifyNext: on },
      );
      void queryClient.invalidateQueries({ queryKey: academyKeys.live() });
    },
  });
}
