import {
  clientFrame,
  type ClientMessage,
  closeCodes,
  parseServerMessage,
  type RoomPerson,
  type ServerMessage,
  type VoiceTicket,
} from '../api/voiceContract';

/*
 * The room's connection (contracts/voice/v1, «The socket»): the socket to og-lab-be, which
 * negotiates every track with Cloudflare Realtime SFU, and the browser's one RTCPeerConnection
 * to the SFU. The reader enters muted; the microphone is published once, muted, and turned on
 * and off with `mic`. Only the voices in `audible` (at most 6) are pulled, and one that leaves it
 * is dropped. Every browser API comes in through `VoiceDevices`, so the tests play them.
 */

/** The part of a WebSocket the connection uses. */
export interface SocketLike {
  send(data: string): void;
  close(code?: number): void;
  onopen: (() => void) | null;
  onmessage: ((event: { readonly data: unknown }) => void) | null;
  onclose: ((event: { readonly code: number }) => void) | null;
}

/** The part of an RTCPeerConnection the connection uses. */
export interface PeerLike {
  addTransceiver(track: MediaStreamTrack, init: RTCRtpTransceiverInit): { readonly mid: string | null };
  createOffer(): Promise<RTCSessionDescriptionInit>;
  createAnswer(): Promise<RTCSessionDescriptionInit>;
  setLocalDescription(description: RTCSessionDescriptionInit): Promise<void>;
  setRemoteDescription(description: RTCSessionDescriptionInit): Promise<void>;
  close(): void;
  ontrack: ((event: { readonly track: MediaStreamTrack; readonly transceiver: { readonly mid: string | null } }) => void) | null;
}

/** The microphone, as the connection holds it. */
export interface Microphone {
  readonly track: MediaStreamTrack;
  stop(): void;
}

export interface VoiceDevices {
  readonly socket: (url: string) => SocketLike;
  readonly peer: () => PeerLike;
  /** Asks the browser for the microphone; rejects when it refuses. */
  readonly microphone: () => Promise<Microphone>;
  /** Plays a received voice; answers what stops it. */
  readonly play: (track: MediaStreamTrack) => () => void;
  /** Watches a track's level and calls back each time speaking starts or stops; answers what stops it. */
  readonly detectSpeaking: (track: MediaStreamTrack, onChange: (speaking: boolean) => void) => () => void;
  readonly setInterval: (run: () => void, ms: number) => () => void;
}

export type RoomStatus = 'connecting' | 'open' | 'reconnecting' | 'closed';

/** Why the room closed, for the screen's text. */
export type CloseReason = 'left' | 'elsewhere' | 'removed' | 'closed' | 'deleted' | 'failed';

export interface RoomSnapshot {
  readonly status: RoomStatus;
  readonly me: string | null;
  readonly moderator: boolean;
  readonly capacity: number | null;
  readonly people: readonly RoomPerson[];
  readonly micOn: boolean;
  /** The browser refused the microphone: the reader still hears. */
  readonly micDenied: boolean;
  /** The participants speaking now, the reader included, as heard here. */
  readonly speaking: ReadonlySet<string>;
  readonly closeReason: CloseReason | null;
  /** A moderator turned the reader's microphone off since the last `acknowledge`. */
  readonly mutedByModerator: boolean;
}

export interface VoiceConnectionOptions {
  readonly channelId: string;
  readonly origin: string;
  readonly ticket: (channelId: string) => Promise<VoiceTicket>;
  readonly socketUrl: (origin: string, channelId: string, ticketId: string) => string;
  readonly devices: VoiceDevices;
}

/** The app pings this often; og-lab-be closes a socket silent for 60 seconds. */
export const pingMs = 20_000;

/** How many times a dropped socket is opened again before the room gives up. */
export const maxReconnects = 3;

/** The voices the reader hears: one transceiver of the peer each. */
interface Pulled {
  readonly mid: string;
  readonly stop: () => void;
}

type Step =
  | { readonly kind: 'publish' }
  | { readonly kind: 'pull'; readonly participantId: string }
  | { readonly kind: 'drop'; readonly participantId: string; readonly mid: string };

const initial: RoomSnapshot = {
  status: 'connecting',
  me: null,
  moderator: false,
  capacity: null,
  people: [],
  micOn: false,
  micDenied: false,
  speaking: new Set(),
  closeReason: null,
  mutedByModerator: false,
};

export class VoiceConnection {
  private snapshot: RoomSnapshot = initial;
  private readonly listeners = new Set<() => void>();
  private socket: SocketLike | null = null;
  private peer: PeerLike | null = null;
  private microphone: Microphone | null = null;
  private stopLocalSpeaking: (() => void) | null = null;
  private stopPing: (() => void) | null = null;
  private audible: readonly string[] = [];
  private readonly pulled = new Map<string, Pulled>();
  private readonly pulling = new Map<string, string>();
  /** The participant each incoming track belongs to, by its mid, until `ontrack` fires. */
  private readonly trackOwners = new Map<string, string>();
  private readonly steps: Step[] = [];
  private current: Step | null = null;
  private published = false;
  private reconnects = 0;
  private ended = false;

  constructor(private readonly options: VoiceConnectionOptions) {}

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): RoomSnapshot => this.snapshot;

  /** Spends a ticket and opens the socket. */
  async open(): Promise<void> {
    let ticket: VoiceTicket;

    try {
      ticket = await this.options.ticket(this.options.channelId);
    } catch (error) {
      this.finish('failed');
      throw error;
    }
    if (this.ended) {
      return;
    }

    const socket = this.options.devices.socket(this.options.socketUrl(this.options.origin, this.options.channelId, ticket.id));

    this.socket = socket;
    socket.onopen = () => {
      this.reconnects = 0;
      this.stopPing = this.options.devices.setInterval(() => {
        socket.send('ping');
      }, pingMs);
    };
    socket.onmessage = (event) => {
      if (typeof event.data === 'string' && event.data !== 'pong') {
        void this.receive(event.data);
      }
    };
    socket.onclose = (event) => {
      this.onSocketClosed(socket, event.code);
    };
  }

  /** Turns the microphone on or off for the room. */
  setMic(on: boolean): void {
    if (this.microphone === null || this.snapshot.micOn === on || this.snapshot.status !== 'open') {
      return;
    }
    this.microphone.track.enabled = on;
    this.send({ type: 'mic', on });
    this.update({ micOn: on });
    if (on) {
      this.watchLocalSpeaking();
    } else {
      this.stopLocal();
    }
  }

  mute(participantId: string): void {
    this.send({ type: 'mute', participantId });
  }

  remove(participantId: string): void {
    this.send({ type: 'remove', participantId });
  }

  /** The screen showed the moderator's mute. */
  acknowledge(): void {
    this.update({ mutedByModerator: false });
  }

  /** Leaves the room: the socket, the microphone and every voice close. */
  leave(): void {
    this.finish('left');
  }

  private async receive(text: string): Promise<void> {
    let message: ServerMessage;

    try {
      message = parseServerMessage(text);
    } catch {
      return;
    }

    switch (message.type) {
      case 'welcome':
        this.update({ status: 'open', me: message.participantId, moderator: message.moderator, capacity: message.capacity });
        await this.startMedia();
        return;
      case 'state':
        this.update({ people: message.people });
        this.audible = message.audible;
        this.plan();
        return;
      case 'published':
        await this.peer?.setRemoteDescription({ type: 'answer', sdp: message.sdp });
        this.published = true;
        this.next();
        return;
      case 'pulled':
        await this.onPulled(message.participantId, message.mid, message.sdp);
        return;
      case 'renegotiated':
        this.next();
        return;
      case 'dropped':
        this.next();
        return;
      case 'muted':
        if (this.microphone !== null) {
          this.microphone.track.enabled = false;
        }
        this.stopLocal();
        this.update({ micOn: false, mutedByModerator: true });
        return;
      case 'refused':
        this.onRefused(message.request);
        return;
    }
  }

  /** The peer, then the microphone (muted) when the browser allows it; the room is heard either way. */
  private async startMedia(): Promise<void> {
    if (this.peer !== null) {
      return;
    }

    const peer = this.options.devices.peer();

    this.peer = peer;
    peer.ontrack = ({ track, transceiver }) => {
      const owner = transceiver.mid === null ? undefined : this.trackOwners.get(transceiver.mid);

      if (owner !== undefined && transceiver.mid !== null) {
        this.trackOwners.delete(transceiver.mid);
        this.attach(owner, transceiver.mid, track);
      }
    };

    try {
      this.microphone = await this.options.devices.microphone();
    } catch {
      this.update({ micDenied: true });
      this.plan();
      return;
    }
    if (this.ended) {
      this.microphone.stop();
      return;
    }
    this.microphone.track.enabled = false;
    this.steps.unshift({ kind: 'publish' });
    this.plan();
  }

  /** Lines up the pulls and drops that bring the voices heard to `audible`. */
  private plan(): void {
    if (this.peer === null || this.snapshot.status !== 'open') {
      return;
    }

    const wanted = new Set(this.audible.filter((id) => id !== this.snapshot.me));
    const queued = (kind: Step['kind'], participantId: string) =>
      [this.current, ...this.steps].some((step) => step !== null && step.kind === kind && 'participantId' in step && step.participantId === participantId);

    for (const participantId of wanted) {
      if (!this.pulled.has(participantId) && !this.pulling.has(participantId) && !queued('pull', participantId)) {
        this.steps.push({ kind: 'pull', participantId });
      }
    }
    for (const [participantId, voice] of this.pulled) {
      if (!wanted.has(participantId) && !queued('drop', participantId)) {
        this.steps.push({ kind: 'drop', participantId, mid: voice.mid });
      }
    }
    if (this.current === null) {
      this.next();
    }
  }

  /** Runs the next step: one negotiation at a time, as the room requires. */
  private next(): void {
    this.current = null;

    const step = this.steps.shift();

    if (step === undefined || this.peer === null) {
      return;
    }

    switch (step.kind) {
      case 'publish':
        this.current = step;
        void this.publish();
        return;
      case 'pull':
        if (!this.audible.includes(step.participantId)) {
          this.next();
          return;
        }
        this.current = step;
        this.send({ type: 'pull', participantId: step.participantId });
        return;
      case 'drop': {
        const voice = this.pulled.get(step.participantId);

        if (voice === undefined || this.audible.includes(step.participantId)) {
          this.next();
          return;
        }
        voice.stop();
        this.pulled.delete(step.participantId);
        this.forgetSpeaker(step.participantId);
        this.current = step;
        this.send({ type: 'drop', mids: [step.mid] });
        return;
      }
    }
  }

  private async publish(): Promise<void> {
    const { peer, microphone } = this;

    if (peer === null || microphone === null || this.published) {
      this.next();
      return;
    }

    const transceiver = peer.addTransceiver(microphone.track, { direction: 'sendonly' });
    const offer = await peer.createOffer();

    await peer.setLocalDescription(offer);
    this.send({ type: 'publish', sdp: offer.sdp ?? '', mid: transceiver.mid ?? '0' });
  }

  private async onPulled(participantId: string, mid: string, sdp: string | null): Promise<void> {
    const { peer } = this;

    if (peer === null) {
      return;
    }
    this.trackOwners.set(mid, participantId);
    this.pulling.set(participantId, mid);
    if (sdp === null) {
      this.next();
      return;
    }
    await peer.setRemoteDescription({ type: 'offer', sdp });

    const answer = await peer.createAnswer();

    await peer.setLocalDescription(answer);
    this.send({ type: 'answer', sdp: answer.sdp ?? '' });
  }

  private attach(participantId: string, mid: string, track: MediaStreamTrack): void {
    this.pulling.delete(participantId);

    const stopPlaying = this.options.devices.play(track);
    const stopWatching = this.options.devices.detectSpeaking(track, (speaking) => {
      this.setSpeaking(participantId, speaking);
    });

    this.pulled.set(participantId, {
      mid,
      stop: () => {
        stopPlaying();
        stopWatching();
      },
    });
  }

  private onRefused(request: ClientMessage['type']): void {
    if (request === 'publish' || request === 'pull' || request === 'answer' || request === 'drop') {
      this.next();
    }
  }

  private watchLocalSpeaking(): void {
    const { microphone } = this;
    const me = this.snapshot.me;

    if (microphone === null || me === null || this.stopLocalSpeaking !== null) {
      return;
    }
    this.stopLocalSpeaking = this.options.devices.detectSpeaking(microphone.track, (speaking) => {
      this.send({ type: 'speaking', on: speaking });
      this.setSpeaking(me, speaking);
    });
  }

  private stopLocal(): void {
    this.stopLocalSpeaking?.();
    this.stopLocalSpeaking = null;
    if (this.snapshot.me !== null) {
      this.forgetSpeaker(this.snapshot.me);
    }
  }

  private setSpeaking(participantId: string, speaking: boolean): void {
    const next = new Set(this.snapshot.speaking);

    if (speaking) {
      next.add(participantId);
    } else {
      next.delete(participantId);
    }
    this.update({ speaking: next });
  }

  private forgetSpeaker(participantId: string): void {
    if (this.snapshot.speaking.has(participantId)) {
      this.setSpeaking(participantId, false);
    }
  }

  private onSocketClosed(socket: SocketLike, code: number): void {
    if (socket !== this.socket || this.ended) {
      return;
    }
    this.teardown();

    const final: Partial<Record<number, CloseReason>> = {
      [closeCodes.elsewhere]: 'elsewhere',
      [closeCodes.removed]: 'removed',
      [closeCodes.closed]: 'closed',
      [closeCodes.deleted]: 'deleted',
    };
    const reason = final[code];

    if (reason !== undefined || this.reconnects >= maxReconnects) {
      this.finish(reason ?? 'failed');
      return;
    }
    this.reconnects += 1;
    this.update({ status: 'reconnecting', people: [], speaking: new Set(), micOn: false });
    this.open().catch(() => undefined);
  }

  private send(message: ClientMessage): void {
    this.socket?.send(clientFrame(message));
  }

  /** Closes the socket, the peer and every voice, keeping the reader's state for a reconnection. */
  private teardown(): void {
    this.stopPing?.();
    this.stopPing = null;
    this.stopLocal();
    for (const voice of this.pulled.values()) {
      voice.stop();
    }
    this.pulled.clear();
    this.pulling.clear();
    this.trackOwners.clear();
    this.steps.length = 0;
    this.current = null;
    this.published = false;
    this.microphone?.stop();
    this.microphone = null;
    this.peer?.close();
    this.peer = null;
  }

  private finish(reason: CloseReason): void {
    if (this.ended) {
      return;
    }
    this.ended = true;

    const { socket } = this;

    this.socket = null;
    this.teardown();
    socket?.close(1000);
    this.update({ status: 'closed', closeReason: reason, micOn: false, speaking: new Set() });
  }

  private update(change: Partial<RoomSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...change };
    for (const listener of this.listeners) {
      listener();
    }
  }
}
