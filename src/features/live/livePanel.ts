import type { ButtonVariant } from '../../components/Button';
import type { StatusTone } from '../../components/StatusBadge';
import type { LiveClass } from '../academia/api/academyContract';
import { formatLiveDate } from '../academia/formatLiveDate';
import type { JoinRefusal } from './joinEntrance';
import type { RoomPresence } from './meetingClient';
import type { LiveAttempt, RoomFailure } from './useLiveRoom';

/** What a button does: `join` sends a join, and an alert's `retry-join` too, after moving focus. */
export type PanelActionKind = 'join' | 'retry-join' | 'check-again' | 'retry-list';

/** A button inside an alert: always `ErrorMessage`'s secondary button. */
export interface AlertAction {
  readonly kind: PanelActionKind;
  readonly label: string;
}

/** The panel's own button, in one fixed place, primary or secondary. */
export interface PanelAction extends AlertAction {
  readonly variant: ButtonVariant;
}

/** Everything the «Sala da aula» panel shows in one state (spec «Page», states 1 to 13). */
export interface LivePanelView {
  readonly badge: { readonly label: string; readonly tone: StatusTone } | null;
  /** The text of the status region, which exists from the first render. */
  readonly status: string;
  /** False when another element already shows the text, so only screen readers get it. */
  readonly statusVisible: boolean;
  readonly alert: { readonly text: string; readonly action: AlertAction | null } | null;
  /** The panel's own button, kept in one place so focus stays on it when its label changes. */
  readonly action: PanelAction | null;
  readonly note: string | null;
  /** The room is on screen: the panel shrinks to one row above it. */
  readonly roomOpen: boolean;
  /** The Client View band's short status, while the room is open (owner, 2026-11-28). */
  readonly bandStatus: string | null;
  readonly chatNote: boolean;
}

/** Where «Verificar de novo» stands: nothing asked, the list being read, or that read failed. */
export type ListCheck = 'idle' | 'checking' | 'failed';

export interface LiveListState {
  /** The class with the page's id, once the list has loaded and holds it. */
  readonly liveClass: LiveClass | undefined;
  readonly loaded: boolean;
  readonly failed: boolean;
  readonly check: ListCheck;
}

const liveBadge = { label: 'Ao vivo', tone: 'emphasis' } as const;
const scheduledBadge = { label: 'Agendada', tone: 'standard' } as const;

const joinAction: PanelAction = { kind: 'join', label: 'Entrar na aula', variant: 'primary' };
const joinAgain: PanelAction = { kind: 'join', label: 'Entrar de novo', variant: 'primary' };
const retryJoin: AlertAction = { kind: 'retry-join', label: 'Tentar novamente' };
const joinNote = 'A aula abre nesta página, com microfone e câmera desligados.';

const presenceTexts: Readonly<Record<RoomPresence, string>> = {
  connecting: 'Conectando à sala da aula…',
  waiting: 'Você está na sala de espera. O instrutor vai liberar sua entrada.',
  connected: 'Você está na aula.',
  reconnecting: 'Reconectando…',
};

/** Short enough for the thin band above Client View on a 320 px screen. */
const bandTexts: Readonly<Record<RoomPresence, string>> = {
  connecting: 'Conectando…',
  waiting: 'Você está na sala de espera.',
  connected: 'Você está na aula.',
  reconnecting: 'Reconectando…',
};

const refusalAlerts: Readonly<Record<JoinRefusal, LivePanelView['alert']>> = {
  forbidden: { text: 'Você não tem acesso a esta aula. Fale com a equipe OGLAB.', action: null },
  'not-open': { text: 'A sala da aula ainda não abriu. Tente de novo em instantes.', action: retryJoin },
  'rate-limited': {
    text: 'Muitas tentativas de entrar na aula. Aguarde um minuto e tente de novo.',
    action: null,
  },
  unavailable: { text: 'Não foi possível entrar na aula agora. Tente de novo em instantes.', action: retryJoin },
};

const blank: LivePanelView = {
  badge: null,
  status: '',
  statusVisible: true,
  alert: null,
  action: null,
  note: null,
  roomOpen: false,
  bandStatus: null,
  chatNote: false,
};

const checkTexts: Readonly<Record<Exclude<ListCheck, 'idle'>, string>> = {
  checking: 'Verificando…',
  failed: 'Não foi possível verificar a aula agora. Tente de novo em instantes.',
};

/**
 * The panel for the list and the attempt. An open room wins over whatever the list says, so
 * a refetch never removes the frame; otherwise the list decides between loading, its error,
 * an unknown or ended class (state 3) and a scheduled one (4), and the attempt the rest.
 */
export function describeLivePanel(list: LiveListState, attempt: LiveAttempt): LivePanelView {
  if (attempt.kind === 'room') {
    return {
      ...blank,
      badge: liveBadge,
      status: presenceTexts[attempt.presence],
      roomOpen: true,
      bandStatus: bandTexts[attempt.presence],
    };
  }
  if (!list.loaded) {
    return list.failed
      ? {
          ...blank,
          alert: {
            text: 'Não foi possível carregar a aula.',
            action: { kind: 'retry-list', label: 'Tentar novamente' },
          },
        }
      : { ...blank, status: 'Carregando aula…' };
  }

  const { liveClass } = list;

  if (attempt.kind === 'closed') {
    return liveClass?.status === 'live'
      ? { ...blank, badge: liveBadge, status: 'Você saiu da sala da aula.', action: joinAgain, chatNote: true }
      : { ...blank, status: 'A aula foi encerrada.' };
  }
  if (liveClass === undefined || attempt.kind === 'not-found') {
    return { ...blank, status: 'Esta aula não está disponível agora.' };
  }
  if (liveClass.status === 'scheduled') {
    return {
      ...blank,
      badge: scheduledBadge,
      // «Verificando…» while «Verificar de novo» reads the list, in the same region (UX-M4).
      status: list.check === 'idle' ? `Esta aula começa em ${formatLiveDate(liveClass.startsAt)}.` : checkTexts[list.check],
      action: { kind: 'check-again', label: 'Verificar de novo', variant: 'secondary' },
      chatNote: true,
    };
  }
  return describeLiveAttempt(attempt);
}

function describeLiveAttempt(attempt: Exclude<LiveAttempt, { kind: 'room' | 'closed' | 'not-found' }>): LivePanelView {
  const live: LivePanelView = { ...blank, badge: liveBadge, chatNote: true };

  switch (attempt.kind) {
    case 'idle':
      // The badge shows it; screen readers get it in the status region too (A11Y-H4).
      return { ...live, status: 'A aula está ao vivo.', statusVisible: false, action: joinAction, note: joinNote };
    case 'sending':
      return {
        ...live,
        status: 'Entrando…',
        statusVisible: false,
        action: { ...joinAction, label: 'Entrando…' },
        note: joinNote,
      };
    case 'refused':
      return attempt.reason === 'rate-limited'
        ? { ...live, alert: refusalAlerts[attempt.reason], action: joinAction, note: joinNote }
        : { ...live, alert: refusalAlerts[attempt.reason], chatNote: attempt.reason !== 'forbidden' };
    case 'failed':
      return describeFailure(live, attempt.reason);
  }
}

/**
 * State 9 and `join-failed` keep «Tentar novamente» in their alert. An expired access reads
 * like a closed room: the text alone in the alert, and the same «Entrar de novo» as state 13,
 * so focus stays on it as it turns into «Entrando…» (UX-M3, UX-R N4).
 */
function describeFailure(live: LivePanelView, reason: RoomFailure): LivePanelView {
  switch (reason) {
    case 'room':
      return { ...live, alert: { text: 'Não foi possível abrir a sala da aula neste navegador.', action: retryJoin } };
    case 'join-failed':
    case 'other-meeting-running':
      // The room never says the second one of a member.
      return { ...live, alert: { text: 'A sala da aula recusou a entrada. Tente de novo.', action: retryJoin } };
    case 'expired':
      return { ...live, alert: { text: 'O acesso à sala expirou. Entre de novo.', action: null }, action: joinAgain };
  }
}
