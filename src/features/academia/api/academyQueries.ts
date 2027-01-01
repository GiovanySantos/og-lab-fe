import { useQuery } from '@tanstack/react-query';

import { getJson } from '../../../lib/http';
import { type LiveClassesResponse, parseLiveClassesResponse } from './academyContract';
import { parseLiveSummary } from './liveSummaryContract';
import { parseTracksSummary } from './tracksSummaryContract';

export const academyPaths = {
  courses: '/academy/courses',
  liveClasses: '/academy/live-classes',
  tracks: '/academy/tracks',
  live: '/academy/live',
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

/**
 * The summary is kept 60 seconds, the app's habit for a read several screens share, and read
 * again every 3 minutes while the tab is visible: the in-app reminders of the live classes
 * (academy live v1, readings chosen 8) need no faster beat, and a hidden tab asks nothing.
 */
export const liveSummaryStaleMs = 60_000;
export const liveSummaryRefreshMs = 3 * 60_000;

/**
 * The entrance's live side: the room open now, the next classes and the reader's reminders.
 * The one read of `GET /academy/live`, shared by the entrance, «Lembrar», «Me avise da próxima»
 * and the live notice; asked only while `enabled`.
 */
export function useLiveSummary(enabled = true) {
  return useQuery({
    queryKey: academyKeys.live(),
    enabled,
    queryFn: ({ signal }) => getJson(academyPaths.live, parseLiveSummary, signal),
    staleTime: liveSummaryStaleMs,
    refetchInterval: liveSummaryRefreshMs,
    refetchIntervalInBackground: false,
  });
}
