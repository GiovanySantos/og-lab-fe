/**
 * Canais (docs/specs/voice.md, «Screens»): the channels at `/canais`, each channel's room at
 * `/canais/:channelId`, the same screen with that room open, as Comunidade.
 */
export const canaisPath = '/canais';

export function channelPath(channelId: string): string {
  return `${canaisPath}/${encodeURIComponent(channelId)}`;
}
