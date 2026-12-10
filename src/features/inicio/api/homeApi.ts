import { useQuery } from '@tanstack/react-query';

import { requestJson } from '../../../lib/http';
import {
  type Notice,
  type RulesReading,
  parseNoContent,
  parseNoticeBody,
  parseNotices,
  parseRulesReading,
} from './homeContract';

/** The backend's `/home` routes (`contracts/home/v1/`), on the app's own origin. */
export const homePaths = {
  notices: '/home/notices',
  notice: (id: string) => `/home/notices/${encodeURIComponent(id)}`,
  rules: '/home/rules',
  acceptRules: '/home/rules/accept',
} as const;

export const homeKeys = {
  notices: ['home', 'notices'] as const,
  rules: ['home', 'rules'] as const,
};

export function useNotices() {
  return useQuery({
    queryKey: homeKeys.notices,
    queryFn: ({ signal }) => requestJson('GET', homePaths.notices, { parse: parseNotices, signal }),
  });
}

export function useRules() {
  return useQuery({
    queryKey: homeKeys.rules,
    queryFn: ({ signal }) => requestJson('GET', homePaths.rules, { parse: parseRulesReading, signal }),
  });
}

/** Writes are never cancelled from the screen: once sent, their answer always lands. */
function writeSignal(): AbortSignal {
  return new AbortController().signal;
}

export interface NoticeDraft {
  readonly title: string;
  readonly text: string;
}

export const homeApi = {
  createNotice: (draft: NoticeDraft): Promise<Notice> =>
    requestJson('POST', homePaths.notices, { body: draft, parse: parseNoticeBody, signal: writeSignal() }),
  updateNotice: (id: string, draft: NoticeDraft): Promise<Notice> =>
    requestJson('PUT', homePaths.notice(id), { body: draft, parse: parseNoticeBody, signal: writeSignal() }),
  deleteNotice: (id: string): Promise<null> =>
    requestJson('DELETE', homePaths.notice(id), { parse: parseNoContent, signal: writeSignal() }),
  saveRules: (text: string, expectedVersion: number): Promise<RulesReading> =>
    requestJson('PUT', homePaths.rules, {
      body: { text, expectedVersion },
      parse: parseRulesReading,
      signal: writeSignal(),
    }),
  acceptRules: (version: number): Promise<null> =>
    requestJson('POST', homePaths.acceptRules, { body: { version }, parse: parseNoContent, signal: writeSignal() }),
};

/**
 * The notices still valid at `now`, newest first (then by id), as the board shows them: the
 * server already reads only valid ones, and a notice whose expiry passes while the page is open
 * goes without a new reading (contract, readings chosen 2).
 */
export function validNotices(notices: readonly Notice[], now: number): readonly Notice[] {
  return notices
    .filter((notice) => Date.parse(notice.expiresAt) > now)
    .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt) || a.id.localeCompare(b.id));
}

/** The next instant at which a notice expires, after `now`, or `null`. */
export function nextExpiry(notices: readonly Notice[], now: number): number | null {
  const upcoming = notices.map((notice) => Date.parse(notice.expiresAt)).filter((instant) => instant > now);
  return upcoming.length === 0 ? null : Math.min(...upcoming);
}

const dateFormat = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
  hourCycle: 'h23',
});

const dayFormat = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

/** «10 dez · 11h00», in Brasília time, the community's. */
export function formatNoticeDate(instant: string): string {
  const parts = dateFormat.formatToParts(new Date(instant));
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((candidate) => candidate.type === type)?.value ?? '';

  return `${part('day')} ${part('month').replace('.', '')} · ${part('hour')}h${part('minute')}`;
}

/** «10/12/2026», in Brasília time. */
export function formatRulesDate(instant: string): string {
  return dayFormat.format(new Date(instant));
}
