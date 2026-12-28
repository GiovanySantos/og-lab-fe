import { useQuery } from '@tanstack/react-query';

import { requestJson } from '../../../lib/http';
import { parseChannelsBody, parseTicketBody, type VoiceChannel, type VoiceTicket } from './voiceContract';
import { voicePaths } from './voicePaths';

export const voiceKeys = {
  all: ['voice'] as const,
  channels: ['voice', 'channels'] as const,
};

/** The list refreshes this often while the page is visible (docs/specs/voice.md, «Screens»). */
export const channelsRefreshMs = 15_000;

export const voiceApi = {
  channels: (signal: AbortSignal): Promise<readonly VoiceChannel[]> =>
    requestJson('GET', voicePaths.channels, { parse: parseChannelsBody, signal }),
  /** Writes are never cancelled from the screen: once sent, their answer always lands. */
  ticket: (channelId: string): Promise<VoiceTicket> =>
    requestJson('POST', voicePaths.ticket(channelId), { parse: parseTicketBody, signal: new AbortController().signal }),
};

export function useVoiceChannels() {
  return useQuery({
    queryKey: voiceKeys.channels,
    queryFn: ({ signal }) => voiceApi.channels(signal),
    refetchInterval: channelsRefreshMs,
    refetchIntervalInBackground: false,
  });
}
