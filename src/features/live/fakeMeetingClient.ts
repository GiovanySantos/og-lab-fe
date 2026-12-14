import {
  type MeetingClient,
  type MeetingJoinRequest,
  type MeetingStatus,
  isFinalStatus,
} from './meetingClient';

/** What the fake reports after the join, for `?meeting=` in development. */
export type FakeMeetingScript =
  | 'default'
  | 'waiting'
  | 'load-fail'
  | 'join-fail'
  | 'expired'
  | 'other-meeting'
  | 'closed';

const scripts: Readonly<Record<FakeMeetingScript, readonly MeetingStatus[]>> = {
  default: ['connecting', 'connected'],
  waiting: ['connecting', 'waiting'],
  'load-fail': ['connecting', 'load-failed'],
  'join-fail': ['connecting', 'join-failed'],
  expired: ['connecting', 'waiting', 'expired'],
  'other-meeting': ['connecting', 'other-meeting-running'],
  closed: ['connecting', 'connected', 'closed'],
};

/** Long enough to read each state on screen in development. */
const scriptStepMs = 1_500;

export interface FakeMeetingClientOptions {
  /** Plays these statuses after the join; without it, statuses come only from `emit`. */
  readonly script?: FakeMeetingScript | undefined;
  /** For tests: sees the request; the fake itself keeps no reference to it. */
  readonly onJoin?: ((request: MeetingJoinRequest) => void) | undefined;
}

export interface FakeMeetingClient extends MeetingClient {
  /** Reports a status as the room would, with the same rules: nothing after a final one. */
  emit(status: MeetingStatus): void;
  readonly joinCount: () => number;
  readonly leaveCount: () => number;
}

/**
 * A meeting client for tests and development, with no room and no Zoom: it mounts a
 * focusable stand-in for the frame and reports what it is told, or what its script says.
 */
export function createFakeMeetingClient(
  host: HTMLElement,
  options: FakeMeetingClientOptions = {},
): FakeMeetingClient {
  const listeners = new Set<(status: MeetingStatus) => void>();
  const timers: ReturnType<typeof setTimeout>[] = [];
  let stand: HTMLElement | null = null;
  let joins = 0;
  let leaves = 0;
  let over = false;

  const stop = (): void => {
    over = true;
    for (const timer of timers.splice(0)) {
      clearTimeout(timer);
    }
    stand?.remove();
    stand = null;
  };

  const emit = (status: MeetingStatus): void => {
    if (over || stand === null) {
      return;
    }
    if (isFinalStatus(status)) {
      stop();
    }
    for (const listener of [...listeners]) {
      listener(status);
    }
  };

  const leave = (): void => {
    if (over) {
      return;
    }
    if (stand !== null) {
      leaves += 1;
    }
    stop();
  };

  return {
    join(request, { focus }) {
      if (over || stand !== null) {
        return;
      }
      joins += 1;
      stand = host.ownerDocument.createElement('div');
      stand.tabIndex = -1;
      stand.dataset['fakeRoom'] = options.script ?? 'manual';
      stand.className = 'flex h-full items-center justify-center p-6 text-green-gray';
      stand.textContent = 'Sala simulada (desenvolvimento)';
      host.append(stand);
      if (focus) {
        stand.focus({ preventScroll: true });
      }
      options.onJoin?.(request);

      const script = options.script === undefined ? [] : scripts[options.script];

      script.forEach((status, index) => {
        timers.push(
          setTimeout(() => {
            emit(status);
          }, scriptStepMs * (index + 1)),
        );
      });
    },
    leave,
    onStatus(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    dispose() {
      leave();
      listeners.clear();
    },
    emit,
    joinCount: () => joins,
    leaveCount: () => leaves,
  };
}
