import type { CameraLayer, LivePerson, LiveRole, MediaKind } from './api/liveSocketContract';
import type { LiveCloseReason, LiveSnapshot } from './room/liveConnection';

/** The pt-BR text of each way the room closed, but the reader's own «Sair da sala». */
export const liveCloseTexts: Readonly<Record<Exclude<LiveCloseReason, 'left'>, string>> = {
  elsewhere: 'Você abriu esta aula em outra aba.',
  removed: 'Um moderador tirou você da sala. Você pode entrar de novo.',
  closed: 'A sala desta aula fechou.',
  ended: 'A aula terminou. O professor encerrou a sala.',
  failed: 'A conexão com a sala caiu. Tente entrar de novo.',
};

/** What a moderator, or a new screen share, turned off (contract, `stopped`). */
export const stoppedToasts: Readonly<Record<MediaKind, string>> = {
  mic: 'Um moderador desligou seu microfone. Para voltar a falar, ligue de novo.',
  camera: 'Um moderador desligou sua câmera.',
  screen: 'Seu compartilhamento de tela parou: outra pessoa começou a compartilhar ou um moderador parou o seu.',
};

/** The label of a role in «Pessoas»; members carry none. */
export const roleLabels: Readonly<Record<LiveRole, string | null>> = {
  host: 'Professor',
  moderator: 'Moderador',
  member: null,
};

/** «0:05», «12:40» or «1:12:40»: how long the room has been open. */
export function formatElapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = String(total % 60).padStart(2, '0');

  return hours > 0 ? `${String(hours)}:${String(minutes).padStart(2, '0')}:${seconds}` : `${String(minutes)}:${seconds}`;
}

/** «1 pessoa» or «18 pessoas». */
export function peopleCount(count: number): string {
  return `${String(count)} ${count === 1 ? 'pessoa' : 'pessoas'}`;
}

/** The raised hands, the first raised first. */
export function raisedHands(people: readonly LivePerson[]): readonly LivePerson[] {
  return people
    .filter((person) => person.handRaisedAt !== null)
    .sort((a, b) => Date.parse(a.handRaisedAt ?? '') - Date.parse(b.handRaisedAt ?? ''));
}

/** What the stage shows: the shared screen (with its sharer's camera beside it), or one person. */
export type Stage =
  | { readonly kind: 'screen'; readonly person: LivePerson; readonly camera: boolean }
  | { readonly kind: 'person'; readonly person: LivePerson }
  | null;

const find = (people: readonly LivePerson[], participantId: string | null) =>
  participantId === null ? undefined : people.find((person) => person.participantId === participantId);

/**
 * The stage: the screen being shared, if any; else who spoke last as heard here, else the
 * camera or voice the room forwards first (who spoke most recently), else the host, else the
 * first in the room.
 */
export function pickStage(snapshot: LiveSnapshot): Stage {
  const { people, forwarded, me, local, lastSpeaker } = snapshot;
  const sharer = find(people, forwarded.screen) ?? (local.screen ? find(people, me) : undefined);

  if (sharer !== undefined) {
    return { kind: 'screen', person: sharer, camera: sharer.cameraOn };
  }

  const person =
    find(people, lastSpeaker) ??
    find(people, forwarded.camera[0] ?? null) ??
    find(people, forwarded.mic[0] ?? null) ??
    people.find((each) => each.role === 'host') ??
    people[0];

  return person === undefined ? null : { kind: 'person', person };
}

/** The most thumbnails under the stage. */
export const maxThumbnails = 6;

/**
 * The row under the stage: the reader's own camera while on, the cameras and voices the room
 * forwards, then the others in the order they entered, up to six, without who is on the stage.
 */
export function pickThumbnails(snapshot: LiveSnapshot, stage: Stage): readonly LivePerson[] {
  const { people, forwarded, me, local } = snapshot;
  const ids = [...(local.camera && me !== null ? [me] : []), ...forwarded.camera, ...forwarded.mic, ...people.map((person) => person.participantId)];
  const chosen: LivePerson[] = [];

  for (const id of ids) {
    const person = find(people, id);

    if (person !== undefined && person.participantId !== stage?.person.participantId && !chosen.includes(person) && chosen.length < maxThumbnails) {
      chosen.push(person);
    }
  }
  return chosen;
}

/**
 * The camera layer each tile asks for, from who is alone on the stage: their camera `h` (or `m` on a phone, whose stage is
 * small), the camera beside a shared screen and every thumbnail `l`, which is the default.
 */
export function stageLayers(stagePerson: string | null, wide: boolean): ReadonlyMap<string, CameraLayer> {
  return new Map<string, CameraLayer>(stagePerson === null ? [] : [[stagePerson, wide ? 'h' : 'm']]);
}
