import { useQuery } from '@tanstack/react-query';

import { requestJson } from '../../../lib/http';
import { type ReportEntry, type SuspensionDuration, parseNoContent, parseReports } from './reportsContract';

/** `messageId` names a reported message, or a reported partner space (readings chosen 17). */
const report = (messageId: string) => `/admin/reports/${encodeURIComponent(messageId)}`;

/** The admins' report queue of `contracts/diaries/v1/`, on the app's own origin. */
export const reportPaths = {
  list: '/admin/reports',
  ignore: (messageId: string) => `${report(messageId)}/ignore`,
  deleteMessage: (messageId: string) => `${report(messageId)}/delete-message`,
  suspend: (messageId: string) => `${report(messageId)}/suspend`,
  pause: (partnerId: string) => `${report(partnerId)}/pause`,
} as const;

/** Under `['admin']`, as every staff read. */
export const reportKeys = {
  list: ['admin', 'reports'] as const,
};

/** The reported messages, the most recently reported first. */
export function useReports() {
  return useQuery({
    queryKey: reportKeys.list,
    queryFn: ({ signal }) => requestJson('GET', reportPaths.list, { parse: parseReports, signal }),
  });
}

/** Writes are never cancelled from the screen: once sent, their answer always lands. */
function writeSignal(): AbortSignal {
  return new AbortController().signal;
}

export const reportsApi = {
  ignore: (messageId: string): Promise<null> =>
    requestJson('POST', reportPaths.ignore(messageId), { parse: parseNoContent, signal: writeSignal() }),
  deleteMessage: (messageId: string): Promise<null> =>
    requestJson('POST', reportPaths.deleteMessage(messageId), { parse: parseNoContent, signal: writeSignal() }),
  suspend: (messageId: string, duration: SuspensionDuration, reason: string, deleteMessage: boolean): Promise<null> =>
    requestJson('POST', reportPaths.suspend(messageId), {
      body: { duration, reason, deleteMessage },
      parse: parseNoContent,
      signal: writeSignal(),
    }),
  /** Pauses a reported partner space with a reason, closing its reports (contract, readings chosen 17). */
  pause: (partnerId: string, reason: string): Promise<null> =>
    requestJson('POST', reportPaths.pause(partnerId), { body: { reason }, parse: parseNoContent, signal: writeSignal() }),
};

export type { ReportEntry };
