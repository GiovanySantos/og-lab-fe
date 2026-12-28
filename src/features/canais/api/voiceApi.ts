import { type QueryClient, useQuery } from '@tanstack/react-query';

import { requestJson } from '../../../lib/http';
import {
  type ChannelGroup,
  type CreatedChannel,
  type NewChannel,
  newChannelBody,
  parseChannelsBody,
  parseCreatedBody,
  parseManageBody,
  parseNoContent,
  parsePeopleBody,
  parseTicketBody,
  type RoomListener,
  type VoiceChannel,
  type VoiceTicket,
} from './voiceContract';
import { voicePaths } from './voicePaths';

export const voiceKeys = {
  all: ['voice'] as const,
  channels: ['voice', 'channels'] as const,
  manage: ['voice', 'manage'] as const,
  people: (channelId: string) => ['voice', 'people', channelId] as const,
};

/** The list refreshes this often while the page is visible (docs/specs/voice.md, «Screens»). */
export const channelsRefreshMs = 15_000;

/** Who is in a room the reader is not in refreshes this often (contract, readings chosen 11). */
export const peopleRefreshMs = 5_000;

/** Writes are never cancelled from the screen: once sent, their answer always lands. */
const writeSignal = () => new AbortController().signal;

export const voiceApi = {
  channels: (signal: AbortSignal): Promise<readonly VoiceChannel[]> =>
    requestJson('GET', voicePaths.channels, { parse: parseChannelsBody, signal }),
  people: (channelId: string, signal: AbortSignal): Promise<readonly RoomListener[]> =>
    requestJson('GET', voicePaths.people(channelId), { parse: parsePeopleBody, signal }),
  ticket: (channelId: string): Promise<VoiceTicket> =>
    requestJson('POST', voicePaths.ticket(channelId), { parse: parseTicketBody, signal: writeSignal() }),
  manage: (signal: AbortSignal): Promise<readonly ChannelGroup[]> =>
    requestJson('GET', voicePaths.manage, { parse: parseManageBody, signal }),
  createChannel: (channel: NewChannel): Promise<CreatedChannel> =>
    requestJson('POST', voicePaths.channels, { body: newChannelBody(channel), parse: parseCreatedBody, signal: writeSignal() }),
  deleteChannel: (channelId: string): Promise<null> =>
    requestJson('DELETE', voicePaths.channel(channelId), { parse: parseNoContent, signal: writeSignal() }),
};

export function useVoiceChannels() {
  return useQuery({
    queryKey: voiceKeys.channels,
    queryFn: ({ signal }) => voiceApi.channels(signal),
    refetchInterval: channelsRefreshMs,
    refetchIntervalInBackground: false,
  });
}

/** Who is in the channel's room; asked only while `enabled` (a room the reader is not in). */
export function useRoomPeople(channelId: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: voiceKeys.people(channelId ?? ''),
    enabled: enabled && channelId !== undefined,
    queryFn: ({ signal }) => voiceApi.people(channelId ?? '', signal),
    refetchInterval: peopleRefreshMs,
    refetchIntervalInBackground: false,
  });
}

/**
 * The groups for a manager, or `undefined`: for anyone who may not manage (no request is sent
 * unless `likely`), while it loads, and when it is refused or fails (an API before these
 * routes), so the management shows only once og-lab-be answers it. og-lab-be checks the access
 * again on every write.
 */
export function useChannelManagement(likely: boolean): readonly ChannelGroup[] | undefined {
  const managed = useQuery({
    queryKey: voiceKeys.manage,
    enabled: likely,
    retry: false,
    queryFn: ({ signal }) => voiceApi.manage(signal),
  });

  return likely ? managed.data : undefined;
}

/** After a channel is created or deleted: the list and the groups read again. */
export function refreshChannels(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: voiceKeys.channels });
  void queryClient.invalidateQueries({ queryKey: voiceKeys.manage });
}
