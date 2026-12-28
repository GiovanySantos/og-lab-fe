/** The backend's `/voice` routes (`contracts/voice/v1/`), on the app's own origin. */
export const voicePaths = {
  channels: '/voice/channels',
  channel: (channelId: string) => `/voice/channels/${encodeURIComponent(channelId)}`,
  people: (channelId: string) => `/voice/channels/${encodeURIComponent(channelId)}/people`,
  ticket: (channelId: string) => `/voice/channels/${encodeURIComponent(channelId)}/ticket`,
  manage: '/voice/manage',
  /** The room's socket: the same origin, `ws:` or `wss:` as the page (readings chosen 9). */
  socket: (origin: string, channelId: string, ticketId: string) => {
    const url = new URL('/voice/socket', origin);

    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    url.searchParams.set('channel', channelId);
    url.searchParams.set('ticket', ticketId);
    return url.toString();
  },
} as const;
