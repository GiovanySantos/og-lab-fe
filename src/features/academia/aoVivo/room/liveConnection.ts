import {
  type CameraLayer,
  type Forwarded,
  type LiveClientMessage,
  type LivePerson,
  type LiveRole,
  type LiveServerMessage,
  type LiveTicket,
  type LiveTicketFailure,
  type MediaKind,
  liveClientFrame,
  liveCloseCodes,
  liveTicketFailure,
  parseLiveServerMessage,
} from '../api/liveSocketContract';
import { type LiveDevices, type LivePeer, type LiveSender, type LocalMedia, type SocketLike, cameraEncodings } from './liveDevices';

/*
 * The live class room's connection (contracts/academy-live/v1, «The socket»): the socket to
 * og-lab-be, which negotiates every track with Cloudflare Realtime SFU, and the browser's one
 * RTCPeerConnection to the SFU. The reader enters with the microphone, the camera and the screen
 * off; each is asked of the browser only when turned on, then published (the camera in three
 * simulcast layers) and turned on with `media`. The tracks the room forwards are pulled, each
 * camera at the layer its tile asks for (`setLayers`), and a track no longer forwarded is
 * dropped. One negotiation runs at a time, as the room requires.
 */

export type LiveRoomStatus = 'connecting' | 'open' | 'reconnecting' | 'closed';

/** Why the room closed, for the screen's text. */
export type LiveCloseReason = 'left' | 'elsewhere' | 'removed' | 'closed' | 'ended' | 'failed';

/** A video the screen shows: `participantId:camera` or `participantId:screen`, the reader's own included. */
export function videoKey(participantId: string, kind: 'camera' | 'screen'): string {
  return `${participantId}:${kind}`;
}

export interface LiveSnapshot {
  readonly status: LiveRoomStatus;
  readonly me: string | null;
  readonly role: LiveRole | null;
  readonly title: string | null;
  readonly capacity: number | null;
  readonly openedAt: string | null;
  readonly endsAt: string | null;
  readonly people: readonly LivePerson[];
  readonly forwarded: Forwarded;
  /** What the reader sends now, as this browser knows it at once. */
  readonly local: Readonly<Record<MediaKind, boolean>>;
  /** The browser refused the microphone or the camera. */
  readonly denied: Readonly<Record<'mic' | 'camera', boolean>>;
  /** The videos received, and the reader's own camera and screen, by `videoKey`. */
  readonly videos: ReadonlyMap<string, MediaStreamTrack>;
  /** The participants speaking now, the reader included, as heard here. */
  readonly speaking: ReadonlySet<string>;
  /** Who began speaking last, as heard here. */
  readonly lastSpeaker: string | null;
  readonly closeReason: LiveCloseReason | null;
  /** Why the ticket was refused, when that closed the room. */
  readonly ticketFailure: LiveTicketFailure | null;
  /** The room turned off one of the reader's tracks since the last `acknowledge`. */
  readonly stopped: MediaKind | null;
}

export interface LiveConnectionOptions {
  readonly classId: string;
  readonly origin: string;
  readonly ticket: (classId: string) => Promise<LiveTicket>;
  readonly socketUrl: (origin: string, classId: string, ticketId: string) => string;
  readonly devices: LiveDevices;
}

/** The app pings this often; og-lab-be closes a socket silent for 60 seconds. */
export const pingMs = 20_000;

/** How many times a dropped socket is opened again before the room gives up. */
export const maxReconnects = 3;

/** A track the reader receives: one transceiver of the peer each. */
interface Pulled {
  readonly key: string;
  readonly participantId: string;
  readonly kind: MediaKind;
  readonly mid: string;
  layer: CameraLayer | null;
  stop: () => void;
}

type Step =
  | { readonly kind: 'publish'; readonly media: MediaKind }
  | { readonly kind: 'pull'; readonly participantId: string; readonly media: MediaKind; layer: CameraLayer | null }
  | { readonly kind: 'drop'; readonly key: string }
  | { readonly kind: 'layer'; readonly key: string };

const off: Readonly<Record<MediaKind, boolean>> = { mic: false, camera: false, screen: false };

const initial: LiveSnapshot = {
  status: 'connecting',
  me: null,
  role: null,
  title: null,
  capacity: null,
  openedAt: null,
  endsAt: null,
  people: [],
  forwarded: { mic: [], camera: [], screen: null },
  local: off,
  denied: { mic: false, camera: false },
  videos: new Map(),
  speaking: new Set(),
  lastSpeaker: null,
  closeReason: null,
  ticketFailure: null,
  stopped: null,
};

const pullKey = (participantId: string, kind: MediaKind) => `${participantId}:${kind}`;

/** The close codes after which the room never opens again by itself. */
const finalCodes: Partial<Record<number, LiveCloseReason>> = {
  [liveCloseCodes.elsewhere]: 'elsewhere',
  [liveCloseCodes.removed]: 'removed',
  [liveCloseCodes.closed]: 'closed',
  [liveCloseCodes.tooManyRefusals]: 'failed',
  [liveCloseCodes.ended]: 'ended',
};

export class LiveConnection {
  private snapshot: LiveSnapshot = initial;
  private readonly listeners = new Set<() => void>();
  private socket: SocketLike | null = null;
  private peer: LivePeer | null = null;
  private stopPing: (() => void) | null = null;
  private stopLocalSpeaking: (() => void) | null = null;
  /** The reader's own microphone, camera and screen, while held. */
  private readonly media = new Map<MediaKind, LocalMedia>();
  private readonly senders = new Map<MediaKind, LiveSender>();
  private readonly published = new Set<MediaKind>();
  /** Turned on before its track was published: `media` goes once `published` lands. */
  private readonly pendingOn = new Set<MediaKind>();
  private readonly acquiring = new Set<MediaKind>();
  private readonly pulled = new Map<string, Pulled>();
  private layers: ReadonlyMap<string, CameraLayer> = new Map();
  private readonly steps: Step[] = [];
  private current: Step | null = null;
  private reconnects = 0;
  private ended = false;
  /** Counts the entries: an answer that lands after `leave` (or a new entry) is ignored. */
  private run = 0;

  constructor(private readonly options: LiveConnectionOptions) {}

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): LiveSnapshot => this.snapshot;

  /**
   * Spends a ticket and opens the socket; a refused ticket closes the room with its reason. After
   * `leave` it enters anew (React's StrictMode leaves and enters again once in development).
   */
  async open(): Promise<void> {
    if (this.ended) {
      this.ended = false;
      this.reconnects = 0;
      this.update(initial);
    }

    const run = this.run;
    let ticket: LiveTicket;

    try {
      ticket = await this.options.ticket(this.options.classId);
    } catch (error) {
      if (run === this.run) {
        this.update({ ticketFailure: liveTicketFailure(error) });
        this.finish('failed');
      }
      return;
    }
    if (run !== this.run) {
      return;
    }

    const socket = this.options.devices.socket(this.options.socketUrl(this.options.origin, this.options.classId, ticket.id));

    this.socket = socket;
    socket.onopen = () => {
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
  async setMic(on: boolean): Promise<void> {
    if (this.snapshot.status !== 'open' || this.snapshot.local.mic === on) {
      return;
    }
    if (!on) {
      this.turnOff('mic', true);
      return;
    }

    const mic = await this.acquire('mic');

    if (mic === null) {
      return;
    }
    mic.track.enabled = true;
    this.setLocal('mic', true);
    this.watchLocalSpeaking(mic.track);
    this.turnOn('mic');
  }

  /** Turns the camera on or off; off, the camera itself is released, so its light goes out. */
  async setCamera(on: boolean): Promise<void> {
    if (this.snapshot.status !== 'open' || this.snapshot.local.camera === on) {
      return;
    }
    if (!on) {
      this.turnOff('camera', true);
      return;
    }

    const camera = await this.acquire('camera');
    const sender = this.senders.get('camera');

    if (camera === null) {
      return;
    }
    this.setLocal('camera', true);
    this.showOwn('camera', camera.track);
    if (sender !== undefined) {
      await sender.replaceTrack(camera.track);
    }
    this.turnOn('camera');
  }

  /** Shares a screen (published anew each time) or stops sharing it. */
  async setScreen(on: boolean): Promise<void> {
    if (this.snapshot.status !== 'open' || this.snapshot.local.screen === on) {
      return;
    }
    if (!on) {
      this.turnOff('screen', true);
      return;
    }

    const screen = await this.acquire('screen');

    if (screen === null) {
      return;
    }
    // The browser's own «Parar de compartilhar».
    screen.track.addEventListener('ended', () => {
      if (this.media.get('screen') === screen) {
        this.turnOff('screen', true);
      }
    });
    this.setLocal('screen', true);
    this.showOwn('screen', screen.track);
    this.turnOn('screen');
  }

  raiseHand(up: boolean): void {
    this.send({ type: 'hand', up });
  }

  /** The camera layer each person's tile asks for; anyone not named gets `l`. */
  setLayers(layers: ReadonlyMap<string, CameraLayer>): void {
    this.layers = layers;
    this.plan();
  }

  stop(participantId: string, kind: MediaKind): void {
    this.send({ type: 'stop', participantId, kind });
  }

  lower(participantId: string): void {
    this.send({ type: 'lower', participantId });
  }

  remove(participantId: string): void {
    this.send({ type: 'remove', participantId });
  }

  /** Ends the class for everyone (host and admins). */
  end(): void {
    this.send({ type: 'end' });
  }

  /** The screen showed that the room turned a track off. */
  acknowledge(): void {
    this.update({ stopped: null });
  }

  /** Leaves the room: the socket, the devices and every track close. */
  leave(): void {
    this.finish('left');
  }

  private async receive(text: string): Promise<void> {
    let message: LiveServerMessage;

    try {
      message = parseLiveServerMessage(text);
    } catch {
      return;
    }

    switch (message.type) {
      case 'welcome':
        this.reconnects = 0;
        this.update({
          status: 'open',
          me: message.participantId,
          role: message.role,
          title: message.title,
          capacity: message.capacity,
          openedAt: message.openedAt,
          endsAt: message.endsAt,
        });
        this.startPeer();
        return;
      case 'state':
        this.update({ people: message.people, forwarded: message.forwarded });
        this.plan();
        return;
      case 'published':
        await this.onPublished(message.kind, message.sdp);
        return;
      case 'pulled':
        await this.onPulled(message.participantId, message.kind, message.mid, message.sdp);
        return;
      case 'renegotiated':
      case 'dropped':
        this.next();
        return;
      case 'stopped':
        this.turnOff(message.kind, false);
        this.update({ stopped: message.kind });
        return;
      case 'refused':
        this.onRefused(message.request);
        return;
    }
  }

  private startPeer(): void {
    if (this.peer !== null) {
      return;
    }

    const peer = this.options.devices.peer();

    this.peer = peer;
    peer.ontrack = ({ track, transceiver }) => {
      const entry = [...this.pulled.values()].find((each) => each.mid === transceiver.mid);

      if (entry !== undefined) {
        this.attach(entry, track);
      }
    };
    this.plan();
  }

  /** Asks the browser for a device once at a time; `null` when it refuses or the room closed meanwhile. */
  private async acquire(kind: MediaKind): Promise<LocalMedia | null> {
    const held = this.media.get(kind);

    if (held !== undefined) {
      return held;
    }
    if (this.acquiring.has(kind)) {
      return null;
    }
    this.acquiring.add(kind);

    const ask = { mic: this.options.devices.microphone, camera: this.options.devices.camera, screen: this.options.devices.screen }[kind];
    let media: LocalMedia;

    try {
      media = await ask();
    } catch {
      this.acquiring.delete(kind);
      if (kind !== 'screen') {
        this.update({ denied: { ...this.snapshot.denied, [kind]: true } });
      }
      return null;
    }
    this.acquiring.delete(kind);
    if (this.ended || this.snapshot.status !== 'open') {
      media.stop();
      return null;
    }
    this.media.set(kind, media);
    if (kind !== 'screen') {
      this.update({ denied: { ...this.snapshot.denied, [kind]: false } });
    }
    return media;
  }

  /** Tells the room a track is on, or publishes it first and tells it once published. */
  private turnOn(kind: MediaKind): void {
    if (this.published.has(kind)) {
      this.send({ type: 'media', kind, on: true });
      return;
    }
    this.pendingOn.add(kind);
    if (!this.queued((step) => step.kind === 'publish' && step.media === kind)) {
      this.steps.push({ kind: 'publish', media: kind });
      if (this.current === null) {
        this.next();
      }
    }
  }

  /**
   * Turns one of the reader's tracks off: `tell` the room, unless the room itself turned it off
   * (`stopped`). The microphone stays held, muted; the camera and the screen are released, and
   * a screen's transceiver closes, since the next share publishes a new one.
   */
  private turnOff(kind: MediaKind, tell: boolean): void {
    const wasOn = this.snapshot.local[kind] || this.pendingOn.has(kind);

    this.pendingOn.delete(kind);
    if (tell && wasOn && this.published.has(kind)) {
      this.send({ type: 'media', kind, on: false });
    }
    this.setLocal(kind, false);
    if (kind === 'mic') {
      const mic = this.media.get('mic');

      if (mic !== undefined) {
        mic.track.enabled = false;
      }
      this.stopLocal();
      return;
    }
    this.media.get(kind)?.stop();
    this.media.delete(kind);
    this.hideOwn(kind);
    if (kind === 'camera') {
      void this.senders.get('camera')?.replaceTrack(null);
      return;
    }
    this.senders.get('screen')?.stop();
    this.senders.delete('screen');
    this.published.delete('screen');
  }

  /** Lines up the pulls, drops and layer changes that bring what the reader receives to `forwarded`. */
  private plan(): void {
    if (this.peer === null || this.snapshot.status !== 'open') {
      return;
    }

    const wanted = this.wanted();

    for (const [key, { participantId, kind }] of wanted) {
      if (!this.pulled.has(key) && !this.queued((step) => step.kind === 'pull' && pullKey(step.participantId, step.media) === key)) {
        this.steps.push({ kind: 'pull', participantId, media: kind, layer: null });
      }
    }
    for (const [key, entry] of this.pulled) {
      if (!wanted.has(key)) {
        if (!this.queued((step) => step.kind === 'drop' && step.key === key)) {
          this.steps.push({ kind: 'drop', key });
        }
      } else if (
        entry.kind === 'camera' &&
        entry.layer !== this.layerOf(entry.participantId) &&
        // Against the waiting steps only: a change asked while one runs goes after it.
        !this.steps.some((step) => step.kind === 'layer' && step.key === key)
      ) {
        this.steps.push({ kind: 'layer', key });
      }
    }
    if (this.current === null) {
      this.next();
    }
  }

  /** The tracks the reader should receive now: the forwarded ones of others, cameras and screens while on. */
  private wanted(): Map<string, { readonly participantId: string; readonly kind: MediaKind }> {
    const { forwarded, people, me } = this.snapshot;
    const isOn = (participantId: string, kind: 'cameraOn' | 'screenOn') => people.some((person) => person.participantId === participantId && person[kind]);
    const wanted = new Map<string, { readonly participantId: string; readonly kind: MediaKind }>();
    const add = (participantId: string, kind: MediaKind) => {
      if (participantId !== me) {
        wanted.set(pullKey(participantId, kind), { participantId, kind });
      }
    };

    forwarded.mic.forEach((participantId) => {
      add(participantId, 'mic');
    });
    forwarded.camera.filter((participantId) => isOn(participantId, 'cameraOn')).forEach((participantId) => {
      add(participantId, 'camera');
    });
    if (forwarded.screen !== null && isOn(forwarded.screen, 'screenOn')) {
      add(forwarded.screen, 'screen');
    }
    return wanted;
  }

  private layerOf(participantId: string): CameraLayer {
    return this.layers.get(participantId) ?? 'l';
  }

  private queued(match: (step: Step) => boolean): boolean {
    return [this.current, ...this.steps].some((step) => step !== null && match(step));
  }

  /** Runs the next step: one negotiation at a time. */
  private next(): void {
    this.current = null;

    const step = this.steps.shift();

    if (step === undefined || this.peer === null) {
      return;
    }

    const wanted = this.wanted();

    switch (step.kind) {
      case 'publish':
        this.current = step;
        void this.publish(step.media);
        return;
      case 'pull': {
        const key = pullKey(step.participantId, step.media);

        if (!wanted.has(key) || this.pulled.has(key)) {
          this.next();
          return;
        }
        step.layer = step.media === 'camera' ? this.layerOf(step.participantId) : null;
        this.current = step;
        this.send({ type: 'pull', participantId: step.participantId, kind: step.media, layer: step.layer });
        return;
      }
      case 'drop': {
        const entry = this.pulled.get(step.key);

        if (entry === undefined || wanted.has(step.key)) {
          this.next();
          return;
        }
        entry.stop();
        this.pulled.delete(step.key);
        this.current = step;
        this.send({ type: 'drop', mids: [entry.mid] });
        return;
      }
      case 'layer': {
        const entry = this.pulled.get(step.key);
        const layer = entry === undefined ? null : this.layerOf(entry.participantId);

        if (entry === undefined || layer === null || entry.layer === layer) {
          this.next();
          return;
        }
        entry.layer = layer;
        this.current = step;
        this.send({ type: 'layer', mid: entry.mid, layer });
        return;
      }
    }
  }

  private async publish(kind: MediaKind): Promise<void> {
    const { peer } = this;
    const media = this.media.get(kind);

    if (peer === null || media === undefined || this.published.has(kind)) {
      this.next();
      return;
    }

    const sender =
      this.senders.get(kind) ??
      peer.addTransceiver(media.track, kind === 'camera' ? { direction: 'sendonly', sendEncodings: [...cameraEncodings] } : { direction: 'sendonly' });

    this.senders.set(kind, sender);

    const offer = await peer.createOffer();

    await peer.setLocalDescription(offer);
    this.send({ type: 'publish', kind, sdp: offer.sdp ?? '', mid: sender.mid ?? '0' });
  }

  private async onPublished(kind: MediaKind, sdp: string): Promise<void> {
    await this.peer?.setRemoteDescription({ type: 'answer', sdp });
    this.published.add(kind);
    if (this.pendingOn.delete(kind)) {
      this.send({ type: 'media', kind, on: true });
    }
    this.next();
  }

  private async onPulled(participantId: string, kind: MediaKind, mid: string, sdp: string | null): Promise<void> {
    const { peer, current } = this;
    const key = pullKey(participantId, kind);

    if (peer === null) {
      return;
    }
    this.pulled.set(key, {
      key,
      participantId,
      kind,
      mid,
      layer: current?.kind === 'pull' && pullKey(current.participantId, current.media) === key ? current.layer : null,
      stop: () => undefined,
    });
    if (sdp === null) {
      this.next();
      return;
    }
    await peer.setRemoteDescription({ type: 'offer', sdp });

    const answer = await peer.createAnswer();

    await peer.setLocalDescription(answer);
    this.send({ type: 'answer', sdp: answer.sdp ?? '' });
  }

  /** A received track: a voice plays and is watched for speaking; a video goes to the screen. */
  private attach(entry: Pulled, track: MediaStreamTrack): void {
    if (entry.kind === 'mic') {
      const stopPlaying = this.options.devices.play(track);
      const stopWatching = this.options.devices.detectSpeaking(track, (speaking) => {
        this.setSpeaking(entry.participantId, speaking);
      });

      entry.stop = () => {
        stopPlaying();
        stopWatching();
        this.forgetSpeaker(entry.participantId);
      };
      return;
    }

    const key = videoKey(entry.participantId, entry.kind);

    this.update({ videos: new Map(this.snapshot.videos).set(key, track) });
    entry.stop = () => {
      this.removeVideo(key);
    };
  }

  private onRefused(request: LiveClientMessage['type']): void {
    const step = this.current;

    if (request === 'publish' && step?.kind === 'publish') {
      // The room would not take the track: it is off again.
      this.turnOff(step.media, false);
      this.senders.get(step.media)?.stop();
      this.senders.delete(step.media);
    }
    if (['publish', 'pull', 'answer', 'drop', 'layer'].includes(request)) {
      this.next();
    }
  }

  private watchLocalSpeaking(track: MediaStreamTrack): void {
    const me = this.snapshot.me;

    if (me === null || this.stopLocalSpeaking !== null) {
      return;
    }
    this.stopLocalSpeaking = this.options.devices.detectSpeaking(track, (speaking) => {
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
      this.update({ speaking: next, lastSpeaker: participantId });
      return;
    }
    next.delete(participantId);
    this.update({ speaking: next });
  }

  private forgetSpeaker(participantId: string): void {
    if (this.snapshot.speaking.has(participantId)) {
      this.setSpeaking(participantId, false);
    }
  }

  private setLocal(kind: MediaKind, on: boolean): void {
    if (this.snapshot.local[kind] !== on) {
      this.update({ local: { ...this.snapshot.local, [kind]: on } });
    }
  }

  private showOwn(kind: 'camera' | 'screen', track: MediaStreamTrack): void {
    const { me } = this.snapshot;

    if (me !== null) {
      this.update({ videos: new Map(this.snapshot.videos).set(videoKey(me, kind), track) });
    }
  }

  private hideOwn(kind: 'camera' | 'screen'): void {
    const { me } = this.snapshot;

    if (me !== null) {
      this.removeVideo(videoKey(me, kind));
    }
  }

  private removeVideo(key: string): void {
    if (this.snapshot.videos.has(key)) {
      const videos = new Map(this.snapshot.videos);

      videos.delete(key);
      this.update({ videos });
    }
  }

  private onSocketClosed(socket: SocketLike, code: number): void {
    if (socket !== this.socket || this.ended) {
      return;
    }
    this.teardown();

    const reason = finalCodes[code];

    if (reason !== undefined || this.reconnects >= maxReconnects) {
      this.finish(reason ?? 'failed');
      return;
    }
    this.reconnects += 1;
    this.update({ status: 'reconnecting', people: [], forwarded: initial.forwarded, speaking: new Set(), videos: new Map(), local: off });
    void this.open();
  }

  private send(message: LiveClientMessage): void {
    this.socket?.send(liveClientFrame(message));
  }

  /** Closes the peer, every device and every track, keeping the room's state for a reconnection. */
  private teardown(): void {
    this.stopPing?.();
    this.stopPing = null;
    this.stopLocal();
    for (const entry of this.pulled.values()) {
      entry.stop();
    }
    this.pulled.clear();
    for (const media of this.media.values()) {
      media.stop();
    }
    this.media.clear();
    this.senders.clear();
    this.published.clear();
    this.pendingOn.clear();
    this.steps.length = 0;
    this.current = null;
    this.peer?.close();
    this.peer = null;
  }

  private finish(reason: LiveCloseReason): void {
    if (this.ended) {
      return;
    }
    this.ended = true;
    this.run += 1;

    const { socket } = this;

    this.socket = null;
    this.teardown();
    socket?.close(1000);
    this.update({ status: 'closed', closeReason: reason, local: off, speaking: new Set(), videos: new Map() });
  }

  private update(change: Partial<LiveSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...change };
    for (const listener of this.listeners) {
      listener();
    }
  }
}
