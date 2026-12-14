import type { RoomPresence } from '../../live/meetingClient';
import type { LiveAttempt, RoomFailure } from '../../live/useLiveRoom';
import { formatLiveDate } from '../formatLiveDate';
import { roomOpensAt } from './scheduleRules';
import { startFailureMessages } from './startEntrance';

/** What the page knows besides the attempt to open the room. */
export interface ClassRoomState {
  /** The start of this teacher's class; `undefined` while the schedule does not have it. */
  readonly startsAt: string | undefined;
  readonly loaded: boolean;
  /** The schedule could not be read. */
  readonly failed: boolean;
  readonly zoomReady: boolean;
  /** From 15 minutes before the start, or already live. */
  readonly withinWindow: boolean;
}

export interface ClassRoomAction {
  readonly kind: 'start' | 'retry-list';
  readonly label: string;
  readonly available: boolean;
}

/** Everything the teacher's page shows in one state. An empty text leaves its place blank. */
export interface ClassRoomView {
  readonly status: string;
  readonly alert: string;
  /** The page's one button, always in the same place. */
  readonly action: ClassRoomAction | null;
  readonly roomOpen: boolean;
  /** The short status of the band above Client View. */
  readonly bandStatus: string;
}

const readyText =
  'A aula abre aqui no site. Os alunos esperam na sala até você aceitar cada um. Para compartilhar a tela, use um computador.';
/** Also the schedule's note, whose actions are off for the same reason. */
export const zoomOffText ='O Zoom ainda não foi configurado. Fale com a equipe.';
const loadingText = 'Carregando aula…';
const sendingText = 'Abrindo a sala…';
const closedText = 'Você saiu da sala. Se a aula não acabou, entre de novo.';
const goneText = 'Esta aula já terminou, foi cancelada ou não é sua.';
const unreadText = 'Não foi possível carregar a aula.';

const presenceTexts: Readonly<Record<RoomPresence, string>> = {
  connecting: 'Conectando à sala…',
  waiting: 'Esperando o Zoom abrir a aula…',
  connected: 'A aula está aberta. Para terminar, saia pelos controles da sala e escolha encerrar para todos.',
  reconnecting: 'Reconectando…',
};

/** Short enough for the thin band above Client View on a 320 px screen. */
const bandTexts: Readonly<Record<RoomPresence, string>> = {
  connecting: 'Conectando…',
  waiting: 'Esperando o Zoom…',
  connected: 'A aula está aberta.',
  reconnecting: 'Reconectando…',
};

const failureTexts: Readonly<Record<RoomFailure, string>> = {
  room: 'Não foi possível abrir a sala neste navegador.',
  'join-failed': 'O Zoom recusou a abertura da sala. Tente de novo.',
  expired: 'O acesso à sala expirou. Entre de novo.',
  'other-meeting-running': 'Outra aula sua ainda está aberta no Zoom. Encerre-a antes de iniciar esta.',
};

const start: ClassRoomAction = { kind: 'start', label: 'Abrir a sala', available: true };
const startAgain: ClassRoomAction = { ...start, label: 'Entrar de novo' };
const startOff: ClassRoomAction = { ...start, available: false };

const blank: ClassRoomView = { status: '', alert: '', action: null, roomOpen: false, bandStatus: '' };

/** From when the teacher may open the room, as the schedule says it too. */
export function opensFromText(startsAt: string): string {
  return `Você pode iniciar a partir de ${formatLiveDate(roomOpensAt(startsAt))}.`;
}

/** Every text of the two messages, whose room the page keeps while no room is open. */
export function classRoomMessages(startsAt: string | undefined): {
  readonly statuses: readonly string[];
  readonly alerts: readonly string[];
} {
  return {
    statuses: [
      readyText,
      zoomOffText,
      loadingText,
      sendingText,
      closedText,
      goneText,
      ...(startsAt === undefined ? [] : [opensFromText(startsAt)]),
    ],
    alerts: [unreadText, ...Object.values(failureTexts), ...startFailureMessages],
  };
}

/** The texts of an open room, whose room its own line keeps. */
export const openRoomStatuses: readonly string[] = Object.values(presenceTexts);

/**
 * The page for the schedule and the attempt. An open room and a request under way win over
 * whatever the schedule says, so a class that leaves the list never closes its teacher's room.
 */
export function describeClassRoom(state: ClassRoomState, attempt: LiveAttempt<string>): ClassRoomView {
  if (attempt.kind === 'room') {
    return {
      ...blank,
      status: presenceTexts[attempt.presence],
      roomOpen: true,
      bandStatus: bandTexts[attempt.presence],
    };
  }
  if (attempt.kind === 'sending') {
    return { ...blank, status: sendingText, action: { ...start, label: sendingText } };
  }
  if (!state.loaded) {
    return state.failed
      ? { ...blank, alert: unreadText, action: { kind: 'retry-list', label: 'Tentar novamente', available: true } }
      : { ...blank, status: loadingText };
  }
  if (state.startsAt === undefined || attempt.kind === 'not-found') {
    return { ...blank, status: goneText };
  }
  switch (attempt.kind) {
    case 'closed':
      return { ...blank, status: closedText, action: startAgain };
    case 'refused':
      return { ...blank, alert: attempt.reason, action: start };
    case 'failed':
      return {
        ...blank,
        alert: failureTexts[attempt.reason],
        action: attempt.reason === 'expired' ? startAgain : start,
      };
    case 'idle':
      if (!state.zoomReady) {
        return { ...blank, status: zoomOffText, action: startOff };
      }
      return state.withinWindow
        ? { ...blank, status: readyText, action: start }
        : { ...blank, status: opensFromText(state.startsAt), action: startOff };
  }
}
