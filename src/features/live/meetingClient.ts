import type { LiveJoin, LiveStart } from './liveContract';

/** `client` is Zoom's full-screen Client View (phones and tablets), `component` the embedded one. */
export type MeetingView = 'component' | 'client';

/** What the room reports; none of them carries data. */
export type MeetingStatus =
  | 'connecting'
  | 'waiting'
  | 'connected'
  | 'reconnecting'
  | 'closed'
  | 'load-failed'
  | 'join-failed'
  | 'expired'
  /** Only a teacher's start: Zoom holds another meeting of theirs open. */
  | 'other-meeting-running';

export const meetingStatuses: readonly MeetingStatus[] = [
  'connecting',
  'waiting',
  'connected',
  'reconnecting',
  'closed',
  'load-failed',
  'join-failed',
  'expired',
  'other-meeting-running',
];

/** Where the room stands while it is open; the other statuses are final. */
export type RoomPresence = Extract<MeetingStatus, 'connecting' | 'waiting' | 'connected' | 'reconnecting'>;

export type FinalMeetingStatus = Exclude<MeetingStatus, RoomPresence>;

const finalStatuses: readonly MeetingStatus[] = [
  'closed',
  'load-failed',
  'join-failed',
  'expired',
  'other-meeting-running',
];

export function isFinalStatus(status: MeetingStatus): status is FinalMeetingStatus {
  return finalStatuses.includes(status);
}

/** A member's entry or the teacher's, as the API sent it; nobody but the room keeps a reference. */
export type MeetingEntry = { readonly join: LiveJoin } | { readonly start: LiveStart };

export type MeetingJoinRequest = MeetingEntry & { readonly view: MeetingView };

export interface MeetingJoinOptions {
  /**
   * Moves focus into the room once it is mounted, without scrolling: the page brings the room
   * into view itself, once (`revealRoom`). False when the person has moved focus away from the
   * panel while the join was under way, so the room never takes it back (A11Y-L1).
   */
  readonly focus: boolean;
}

/**
 * The port between the live class page and whatever runs the meeting. One client serves one
 * attempt: after its single final status, or after `leave`, it reports nothing more.
 */
export interface MeetingClient {
  /** Mounts the room in the host and hands it the request; only the first call counts. */
  join(request: MeetingJoinRequest, options: MeetingJoinOptions): void;
  /**
   * Tells the room to leave, when it has joined, and removes it; only the first call counts.
   * Removing the room is what ends the session: the `leave` message is best-effort, since the
   * room's document goes with the frame (CR-M3).
   */
  leave(): void;
  onStatus(listener: (status: MeetingStatus) => void): () => void;
  /** `leave`, then forgets every listener. */
  dispose(): void;
}

/** Builds the client of one attempt around the page's frame host. */
export type MeetingClientFactory = (host: HTMLElement) => MeetingClient;
