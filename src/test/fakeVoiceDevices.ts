import type { Microphone, PeerLike, SocketLike, VoiceDevices } from '../features/canais/room/voiceConnection';

/*
 * Stand-ins for the browser's socket, peer connection, microphone and audio, so the room's tests
 * play the room's side of the conversation and see every message the app sends. Test-only.
 */

export class FakeSocket implements SocketLike {
  readonly sent: string[] = [];
  closedWith: number | null = null;
  onopen: (() => void) | null = null;
  onmessage: ((event: { readonly data: unknown }) => void) | null = null;
  onclose: ((event: { readonly code: number }) => void) | null = null;

  constructor(readonly url: string) {}

  send(data: string): void {
    this.sent.push(data);
  }

  close(code?: number): void {
    this.closedWith = code ?? 1000;
  }

  /** The messages sent, read back, the pings left out. */
  messages(): unknown[] {
    return this.sent.filter((data) => data !== 'ping').map((data): unknown => JSON.parse(data));
  }

  open(): void {
    this.onopen?.();
  }

  receive(message: unknown): void {
    this.onmessage?.({ data: typeof message === 'string' ? message : JSON.stringify(message) });
  }

  drop(code: number): void {
    this.onclose?.({ code });
  }
}

export class FakePeer implements PeerLike {
  readonly remote: RTCSessionDescriptionInit[] = [];
  readonly local: RTCSessionDescriptionInit[] = [];
  closed = false;
  ontrack: PeerLike['ontrack'] = null;

  addTransceiver(): { readonly mid: string | null } {
    return { mid: '0' };
  }

  createOffer(): Promise<RTCSessionDescriptionInit> {
    return Promise.resolve({ type: 'offer', sdp: 'local-offer' });
  }

  createAnswer(): Promise<RTCSessionDescriptionInit> {
    return Promise.resolve({ type: 'answer', sdp: 'local-answer' });
  }

  setLocalDescription(description: RTCSessionDescriptionInit): Promise<void> {
    this.local.push(description);
    return Promise.resolve();
  }

  setRemoteDescription(description: RTCSessionDescriptionInit): Promise<void> {
    this.remote.push(description);
    return Promise.resolve();
  }

  close(): void {
    this.closed = true;
  }

  /** The SFU's track for `mid` arrives. */
  track(mid: string | null, track: MediaStreamTrack = fakeTrack()): void {
    this.ontrack?.({ track, transceiver: { mid } });
  }
}

/** A track with the shape of the browser's, of which the room touches only `enabled`. */
export class FakeTrack extends EventTarget implements MediaStreamTrack {
  contentHint = '';
  enabled = true;
  readonly id = crypto.randomUUID();
  readonly kind = 'audio';
  readonly label = 'fake';
  readonly muted = false;
  readyState: MediaStreamTrackState = 'live';
  onended: MediaStreamTrack['onended'] = null;
  onmute: MediaStreamTrack['onmute'] = null;
  onunmute: MediaStreamTrack['onunmute'] = null;

  applyConstraints(): Promise<void> {
    return Promise.resolve();
  }

  clone(): MediaStreamTrack {
    return new FakeTrack();
  }

  getCapabilities(): MediaTrackCapabilities {
    return {};
  }

  getConstraints(): MediaTrackConstraints {
    return {};
  }

  getSettings(): MediaTrackSettings {
    return {};
  }

  stop(): void {
    this.readyState = 'ended';
  }
}

export function fakeTrack(): MediaStreamTrack {
  return new FakeTrack();
}

export interface FakeDevices extends VoiceDevices {
  readonly sockets: FakeSocket[];
  readonly peers: FakePeer[];
  readonly microphones: { readonly track: MediaStreamTrack; stopped: boolean }[];
  readonly playing: Set<MediaStreamTrack>;
  /** The speaking callbacks of the tracks watched now. */
  readonly watching: Map<MediaStreamTrack, (speaking: boolean) => void>;
  readonly intervals: { readonly run: () => void; readonly ms: number; stopped: boolean }[];
  denyMicrophone: boolean;
  /** The last socket opened. */
  socket(url: string): FakeSocket;
  lastSocket(): FakeSocket;
  lastPeer(): FakePeer;
}

export function fakeDevices(): FakeDevices {
  const devices: FakeDevices = {
    sockets: [],
    peers: [],
    microphones: [],
    playing: new Set(),
    watching: new Map(),
    intervals: [],
    denyMicrophone: false,
    socket: (url) => {
      const socket = new FakeSocket(url);
      devices.sockets.push(socket);
      return socket;
    },
    peer: () => {
      const peer = new FakePeer();
      devices.peers.push(peer);
      return peer;
    },
    microphone: () => {
      if (devices.denyMicrophone) {
        return Promise.reject(new DOMException('denied', 'NotAllowedError'));
      }

      const entry = { track: fakeTrack(), stopped: false };
      const microphone: Microphone = {
        track: entry.track,
        stop: () => {
          entry.stopped = true;
        },
      };

      devices.microphones.push(entry);
      return Promise.resolve(microphone);
    },
    play: (track) => {
      devices.playing.add(track);
      return () => {
        devices.playing.delete(track);
      };
    },
    detectSpeaking: (track, onChange) => {
      devices.watching.set(track, onChange);
      return () => {
        devices.watching.delete(track);
      };
    },
    setInterval: (run, ms) => {
      const entry = { run, ms, stopped: false };
      devices.intervals.push(entry);
      return () => {
        entry.stopped = true;
      };
    },
    lastSocket: () => {
      const socket = devices.sockets.at(-1);
      if (socket === undefined) {
        throw new Error('No socket was opened');
      }
      return socket;
    },
    lastPeer: () => {
      const peer = devices.peers.at(-1);
      if (peer === undefined) {
        throw new Error('No peer was made');
      }
      return peer;
    },
  };

  return devices;
}

/** Lets the room's awaited steps run. */
export async function settle(): Promise<void> {
  for (let turn = 0; turn < 10; turn += 1) {
    await Promise.resolve();
  }
}
