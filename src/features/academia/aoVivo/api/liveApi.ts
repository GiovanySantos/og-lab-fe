import { type QueryClient, keepPreviousData, useQuery } from '@tanstack/react-query';

import { requestJson } from '../../../../lib/http';
import {
  capBody,
  type LiveClassWithMonth,
  type LiveManage,
  type LiveMonth,
  type LivePreview,
  type LiveSummary,
  type NewLiveClass,
  newLiveClassBody,
  parseCapBody,
  parseClassWithMonthBody,
  parseLiveSummary,
  parseManageBody,
  parseNoContent,
  parsePreviewBody,
} from './liveContract';

/** The backend's live-class routes (`contracts/academy-live/v1/`), on the app's own origin. */
export const academyLivePaths = {
  summary: '/academy/live',
  create: '/academy/live',
  preview: '/academy/live/preview',
  notifyNext: '/academy/live/notify-next',
  liveClass: (classId: string) => `/academy/live/${encodeURIComponent(classId)}`,
  reminder: (classId: string) => `/academy/live/${encodeURIComponent(classId)}/reminder`,
  release: (classId: string) => `/academy/live/${encodeURIComponent(classId)}/release`,
  manage: (month?: string) => (month === undefined ? '/academy/manage/live' : `/academy/manage/live?month=${encodeURIComponent(month)}`),
  cap: '/academy/manage/live/cap',
} as const;

export const academyLiveKeys = {
  all: ['academy-live'] as const,
  summary: ['academy-live', 'summary'] as const,
  manageAll: ['academy-live', 'manage'] as const,
  /** `null`: the server's current month. */
  manage: (month: string | null) => ['academy-live', 'manage', month] as const,
  preview: (entry: NewLiveClass) => ['academy-live', 'preview', newLiveClassBody(entry)] as const,
};

/**
 * The summary is kept 60 seconds, the app's habit for a read shared by several screens, and read
 * again every 3 minutes while the tab is visible: the in-app reminders (contract, readings
 * chosen 8) need no faster beat, and a hidden tab asks nothing.
 */
export const summaryStaleMs = 60_000;
export const summaryRefreshMs = 3 * 60_000;

/** Writes are never cancelled from the screen: once sent, their answer always lands. */
const writeSignal = () => new AbortController().signal;

export const academyLiveApi = {
  summary: (signal: AbortSignal): Promise<LiveSummary> => requestJson('GET', academyLivePaths.summary, { parse: parseLiveSummary, signal }),
  setReminder: (classId: string, on: boolean): Promise<null> =>
    requestJson(on ? 'PUT' : 'DELETE', academyLivePaths.reminder(classId), { parse: parseNoContent, signal: writeSignal() }),
  setNotifyNext: (on: boolean): Promise<null> =>
    requestJson(on ? 'PUT' : 'DELETE', academyLivePaths.notifyNext, { parse: parseNoContent, signal: writeSignal() }),
  manage: (month: string | null, signal: AbortSignal): Promise<LiveManage> =>
    requestJson('GET', academyLivePaths.manage(month ?? undefined), { parse: parseManageBody, signal }),
  preview: (entry: NewLiveClass, signal: AbortSignal): Promise<LivePreview> =>
    requestJson('POST', academyLivePaths.preview, { body: newLiveClassBody(entry), parse: parsePreviewBody, signal }),
  create: (entry: NewLiveClass): Promise<LiveClassWithMonth> =>
    requestJson('POST', academyLivePaths.create, { body: newLiveClassBody(entry), parse: parseClassWithMonthBody, signal: writeSignal() }),
  cancel: (classId: string): Promise<null> =>
    requestJson('DELETE', academyLivePaths.liveClass(classId), { parse: parseNoContent, signal: writeSignal() }),
  release: (classId: string): Promise<LiveClassWithMonth> =>
    requestJson('POST', academyLivePaths.release(classId), { parse: parseClassWithMonthBody, signal: writeSignal() }),
  setCap: (personHours: number): Promise<LiveMonth> =>
    requestJson('PUT', academyLivePaths.cap, { body: capBody(personHours), parse: parseCapBody, signal: writeSignal() }),
};

/** `GET /academy/live`, shared by the entrance and the in-app notice; asked only while `enabled`. */
export function useLiveSummary(enabled = true) {
  return useQuery({
    queryKey: academyLiveKeys.summary,
    enabled,
    queryFn: ({ signal }) => academyLiveApi.summary(signal),
    staleTime: summaryStaleMs,
    refetchInterval: summaryRefreshMs,
    refetchIntervalInBackground: false,
  });
}

/** `GET /academy/manage/live` for `month`, or the current one with `null`. */
export function useLiveManage(month: string | null) {
  return useQuery({
    queryKey: academyLiveKeys.manage(month),
    queryFn: ({ signal }) => academyLiveApi.manage(month, signal),
  });
}

/** `POST /academy/live/preview` for `entry`, asked only while `enabled` (the entry is complete and valid). */
export function useLivePreview(entry: NewLiveClass, enabled: boolean) {
  return useQuery({
    queryKey: academyLiveKeys.preview(entry),
    enabled,
    retry: false,
    // The last month stays on screen while the next entry is asked, so the line does not blink.
    placeholderData: keepPreviousData,
    queryFn: ({ signal }) => academyLiveApi.preview(entry, signal),
  });
}

/** After a class is scheduled, cancelled or released, or the cap changes: the agenda, the months and the summary read again. */
export function refreshLiveClasses(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: academyLiveKeys.manageAll });
  void queryClient.invalidateQueries({ queryKey: academyLiveKeys.summary });
}

/** The summary in the cache with `change` applied, for an optimistic write; nothing while there is none. */
export function patchSummary(queryClient: QueryClient, change: (summary: LiveSummary) => LiveSummary): void {
  queryClient.setQueryData<LiveSummary>(academyLiveKeys.summary, (summary) => (summary === undefined ? undefined : change(summary)));
}
