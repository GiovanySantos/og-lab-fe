import type { LiveJoin } from './liveContract';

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
  | 'expired';

export const meetingStatuses: readonly MeetingStatus[] = [
  'connecting',
  'waiting',
  'connected',
  'reconnecting',
  'closed',
  'load-failed',
  'join-failed',
  'expired',
];

export type FinalMeetingStatus = Extract<MeetingStatus, 'closed' | 'load-failed' | 'join-failed' | 'expired'>;

const finalStatuses: readonly MeetingStatus[] = ['closed', 'load-failed', 'join-failed', 'expired'];

export function isFinalStatus(status: MeetingStatus): status is FinalMeetingStatus {
  return finalStatuses.includes(status);
}

export interface MeetingJoinRequest {
  readonly view: MeetingView;
  /** The join body as the API sent it; the client hands it on and keeps no reference. */
  readonly join: LiveJoin;
}

/**
 * The port between the live class page and whatever runs the meeting. One client serves one
 * attempt: after its single final status, or after `leave`, it reports nothing more.
 */
export interface MeetingClient {
  /** Mounts the room in the host, gives it focus and hands it the request; only the first call counts. */
  join(request: MeetingJoinRequest): void;
  /** Tells the room to leave, when it has joined, and removes it; only the first call counts. */
  leave(): void;
  onStatus(listener: (status: MeetingStatus) => void): () => void;
  /** `leave`, then forgets every listener. */
  dispose(): void;
}

/** Builds the client of one attempt around the page's frame host. */
export type MeetingClientFactory = (host: HTMLElement) => MeetingClient;
