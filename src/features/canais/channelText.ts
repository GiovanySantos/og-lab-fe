import type { ChannelGroup, VoiceChannel } from './api/voiceContract';
import type { CloseReason } from './room/voiceConnection';

export interface GroupOfChannels extends ChannelGroup {
  readonly channels: readonly VoiceChannel[];
}

/** The channels under their groups, both in the order og-lab-be lists them. */
export function groupChannels(channels: readonly VoiceChannel[]): readonly GroupOfChannels[] {
  const groups: { id: string; name: string; channels: VoiceChannel[] }[] = [];

  for (const channel of channels) {
    const group = groups.find((each) => each.id === channel.group.id);

    if (group === undefined) {
      groups.push({ ...channel.group, channels: [channel] });
    } else {
      group.channels.push(channel);
    }
  }
  return groups;
}

/** «38 de 50 · 4 com microfone ligado», «12 de 50 · 1 com microfone ligado» or «Vazia». */
export function occupancyLine(channel: VoiceChannel): string {
  if (channel.people === 0) {
    return 'Vazia';
  }
  return `${String(channel.people)} de ${String(channel.capacity)} · ${String(channel.micsOn)} com microfone ligado`;
}

export function isFull(channel: VoiceChannel): boolean {
  return channel.people >= channel.capacity;
}

/** «1 pessoa» or «5 pessoas». */
export function peopleCount(count: number): string {
  return `${String(count)} ${count === 1 ? 'pessoa' : 'pessoas'}`;
}

/** The pt-BR text of each way the room closed, but the reader's own «Sair da sala». */
export const closeTexts: Readonly<Record<Exclude<CloseReason, 'left' | 'deleted'>, string>> = {
  elsewhere: 'Você abriu esta sala em outra aba.',
  removed: 'Um moderador tirou você da sala.',
  closed: 'Esse canal não está mais disponível.',
  failed: 'A conexão com a sala caiu. Tente entrar de novo.',
};

/** The room closed because a moderator deleted its channel (contract, readings chosen 10). */
export function deletedText(name: string): string {
  return `Um moderador excluiu o canal «${name}», e você saiu da sala. Escolha outro canal na lista.`;
}

/** The pt-BR text of the way the room closed, but the reader's own «Sair da sala». */
export function closeText(reason: Exclude<CloseReason, 'left'>, name: string): string {
  return reason === 'deleted' ? deletedText(name) : closeTexts[reason];
}

export const mutedToast = 'Um moderador deixou você mudo. Para voltar a falar, ligue o microfone.';

