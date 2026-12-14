import { type RefObject, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import { HttpError } from '../../lib/http';
import type { JoinRefusal } from './joinEntrance';
import {
  type MeetingClient,
  type MeetingEntry,
  type MeetingStatus,
  type MeetingView,
  type RoomPresence,
  isFinalStatus,
} from './meetingClient';
import { useMeetingClientFactory } from './meetingClientContext';
import { pickMeetingView } from './meetingView';
import { revealRoom } from './revealRoom';
import { type RoomEntrance, useRoomEntry } from './roomEntrance';

/** `room` is state 9; `join-failed` and `expired` are state 10, and the last is only a teacher's. */
export type RoomFailure = 'room' | 'join-failed' | 'expired' | 'other-meeting-running';

/**
 * Where the person's attempt to enter stands; the class list decides the rest. `refused` is the
 * API's refusal, where a 404 is `not-found` and a 401 goes to the session.
 */
export type LiveAttempt<Refusal extends string = JoinRefusal> =
  | { readonly kind: 'idle' }
  | { readonly kind: 'sending' }
  | { readonly kind: 'refused'; readonly reason: Refusal }
  | { readonly kind: 'not-found' }
  | { readonly kind: 'room'; readonly view: MeetingView; readonly presence: RoomPresence }
  | { readonly kind: 'failed'; readonly reason: RoomFailure }
  | { readonly kind: 'closed' };

interface Session {
  readonly client: MeetingClient;
  readonly controller: AbortController;
  readonly view: MeetingView;
  readonly host: HTMLElement;
}

export interface LiveRoomOptions<Refusal extends string> {
  readonly entrance: RoomEntrance<Refusal>;
  /** Reads the class list again: after a refusal that outdates it, and once the room closes. */
  readonly refreshList: () => void;
  /** Where the meeting client mounts the frame. */
  readonly hostRef: RefObject<HTMLElement | null>;
  /** The panel's h2, which takes focus when the frame goes or before a retry. */
  readonly headingRef: RefObject<HTMLElement | null>;
  /** The panel's own button: while focus is there, the frame may take it (A11Y-L1). */
  readonly actionRef: RefObject<HTMLElement | null>;
}

/** Focus dropped to the page: the element that held it went away. */
export function focusIsLost(): boolean {
  return document.activeElement === null || document.activeElement === document.body;
}

/**
 * One attempt at a time: the click picks the view, builds the meeting client around the
 * frame host and asks for the entry; the answer goes straight to the client, whose statuses drive
 * the page. Leaving the page aborts a pending join and leaves the room once, before React
 * removes the frame (a layout effect's cleanup runs before its DOM goes).
 */
export function useLiveRoom<Refusal extends string>({
  entrance,
  refreshList,
  hostRef,
  headingRef,
  actionRef,
}: LiveRoomOptions<Refusal>) {
  const factory = useMeetingClientFactory();
  const sessionRef = useRef<Session | null>(null);
  const [attempt, setAttempt] = useState<LiveAttempt<Refusal>>({ kind: 'idle' });

  const endSession = (): void => {
    const session = sessionRef.current;

    sessionRef.current = null;
    session?.controller.abort();
    session?.client.dispose();
  };

  const handOff = (entry: MeetingEntry): void => {
    const session = sessionRef.current;

    if (session === null) {
      return;
    }

    // Read before the panel shrinks: the frame takes focus only from the panel or from nowhere,
    // never from wherever the person moved it while waiting. Client View covers the page, whose
    // rest turns inert, so it always takes focus.
    const active = document.activeElement;
    const focus =
      session.view === 'client' ||
      focusIsLost() ||
      active === actionRef.current ||
      active === headingRef.current;

    // The host must be shown before the client mounts the frame and moves focus into it.
    flushSync(() => {
      setAttempt({ kind: 'room', view: session.view, presence: 'connecting' });
    });
    session.client.join({ view: session.view, ...entry }, { focus });
    // Once per entry, and only with focus: whoever moved elsewhere keeps their view too. Client
    // View already covers the viewport.
    if (focus && session.view === 'component') {
      revealRoom(session.host, window);
    }
  };

  const mutation = useRoomEntry(handOff);

  /**
   * The room is gone: the frame is removed, then the new state is committed at once, so the
   * Client View band and the page's `inert` are gone too before focus moves. Focus goes to the
   * panel's h2 whenever it dropped to the page, never to <body>.
   */
  const closeRoom = (next: LiveAttempt<Refusal>): void => {
    endSession();
    flushSync(() => {
      setAttempt(next);
    });
    if (focusIsLost()) {
      headingRef.current?.focus();
    }
    if (next.kind === 'closed') {
      refreshList();
    }
  };

  const onStatus = (session: Session, status: MeetingStatus): void => {
    if (sessionRef.current !== session || status === 'connecting') {
      return;
    }
    if (!isFinalStatus(status)) {
      setAttempt({ kind: 'room', view: session.view, presence: status });
      return;
    }
    closeRoom(
      status === 'closed'
        ? { kind: 'closed' }
        : { kind: 'failed', reason: status === 'load-failed' ? 'room' : status },
    );
  };

  const onEntryError = (session: Session, error: Error): void => {
    if (sessionRef.current !== session) {
      return;
    }
    endSession();

    const status = error instanceof HttpError ? error.status : undefined;

    if (status === 401) {
      // The 401 runs one refresh of the session: either it ends and the guard takes the person
      // to /entrar, or the token is renewed and the button is there to try again.
      setAttempt({ kind: 'idle' });
    } else if (status === 404) {
      setAttempt({ kind: 'not-found' });
    } else {
      const reason = entrance.refusalOf(error);

      setAttempt({ kind: 'refused', reason });
      if (entrance.outdates(reason)) {
        refreshList();
      }
    }
  };

  /** Asks to enter once; a second activation while one is under way does nothing. */
  const join = (): void => {
    if (sessionRef.current !== null) {
      return;
    }

    const host = hostRef.current;

    if (factory === null || host === null) {
      setAttempt({ kind: 'failed', reason: 'room' });
      return;
    }

    const view = pickMeetingView(window);
    const session: Session = { client: factory(host), controller: new AbortController(), view, host };

    sessionRef.current = session;
    session.client.onStatus((status) => {
      onStatus(session, status);
    });
    setAttempt({ kind: 'sending' });
    mutation.mutate(
      { request: entrance.request, signal: session.controller.signal },
      {
        onError: (error) => {
          onEntryError(session, error);
        },
      },
    );
  };

  /** «Tentar novamente» goes with its alert, so focus goes to the panel first. */
  const retry = (): void => {
    headingRef.current?.focus();
    join();
  };

  /** «Sair da sala» on the Client View band: leaves the room as a close would (state 13). */
  const exit = (): void => {
    if (sessionRef.current !== null) {
      closeRoom({ kind: 'closed' });
    }
  };

  const reset = (): void => {
    setAttempt({ kind: 'idle' });
  };

  useLayoutEffect(
    () => () => {
      const session = sessionRef.current;

      sessionRef.current = null;
      session?.controller.abort();
      session?.client.dispose();
    },
    [],
  );

  return { attempt, join, retry, exit, reset };
}
