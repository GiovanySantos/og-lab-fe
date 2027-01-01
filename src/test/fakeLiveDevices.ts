import type { LiveDevices, LivePeer, LiveSender, LocalMedia } from '../features/academia/aoVivo/room/liveDevices';
import { FakeSocket, fakeTrack } from './fakeVoiceDevices';

/*
 * Stand-ins for the live class room's browser side: «Canais»' fake socket, a peer that records
 * its transceivers, and a microphone, camera and screen the test may refuse. Test-only.
 */

export class FakeSender implements LiveSender {
  readonly replaced: (MediaStreamTrack | null)[] = [];
  stopped = false;

  constructor(
    readonly mid: string | null,
    readonly track: MediaStreamTrack,
    readonly init: RTCRtpTransceiverInit,
  ) {}

  replaceTrack(track: MediaStreamTrack | null): Promise<void> {
    this.replaced.push(track);
    return Promise.resolve();
  }

  stop(): void {
    this.stopped = true;
  }
}

export class FakeLivePeer implements LivePeer {
  readonly senders: FakeSender[] = [];
  readonly remote: RTCSessionDescriptionInit[] = [];
  readonly local: RTCSessionDescriptionInit[] = [];
  closed = false;
  ontrack: LivePeer['ontrack'] = null;

  addTransceiver(track: MediaStreamTrack, init: RTCRtpTransceiverInit): FakeSender {
    const sender = new FakeSender(String(this.senders.length), track, init);

    this.senders.push(sender);
    return sender;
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
  track(mid: string | null, track: MediaStreamTrack = fakeTrack()): MediaStreamTrack {
    this.ontrack?.({ track, transceiver: { mid } });
    return track;
  }
}

type Device = 'mic' | 'camera' | 'screen';

export interface FakeLiveDevices extends LiveDevices {
  readonly sockets: FakeSocket[];
  readonly peers: FakeLivePeer[];
  /** Every device handed out, and whether it was stopped. */
  readonly held: { readonly device: Device; readonly track: MediaStreamTrack; stopped: boolean }[];
  readonly playing: Set<MediaStreamTrack>;
  readonly watching: Map<MediaStreamTrack, (speaking: boolean) => void>;
  /** The tracks shown in `<video>` elements now. */
  readonly shown: Map<HTMLVideoElement, MediaStreamTrack>;
  readonly intervals: { readonly run: () => void; readonly ms: number; stopped: boolean }[];
  readonly refuse: Set<Device>;
  canShareScreen: boolean;
  lastSocket(): FakeSocket;
  lastPeer(): FakeLivePeer;
  /** The last device of that kind handed out. */
  lastHeld(device: Device): { readonly track: MediaStreamTrack; stopped: boolean };
}

export function fakeLiveDevices(): FakeLiveDevices {
  const give = (device: Device) => (): Promise<LocalMedia> => {
    if (devices.refuse.has(device)) {
      return Promise.reject(new DOMException('denied', 'NotAllowedError'));
    }

    const entry = { device, track: fakeTrack(), stopped: false };

    devices.held.push(entry);
    return Promise.resolve({
      track: entry.track,
      stop: () => {
        entry.stopped = true;
      },
    });
  };
  const devices: FakeLiveDevices = {
    sockets: [],
    peers: [],
    held: [],
    playing: new Set(),
    watching: new Map(),
    shown: new Map(),
    intervals: [],
    refuse: new Set(),
    canShareScreen: true,
    socket: (url) => {
      const socket = new FakeSocket(url);

      devices.sockets.push(socket);
      return socket;
    },
    peer: () => {
      const peer = new FakeLivePeer();

      devices.peers.push(peer);
      return peer;
    },
    microphone: give('mic'),
    camera: give('camera'),
    screen: give('screen'),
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
    showVideo: (element, track) => {
      devices.shown.set(element, track);
      return () => {
        devices.shown.delete(element);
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
    lastHeld: (device) => {
      const entry = devices.held.findLast((each) => each.device === device);

      if (entry === undefined) {
        throw new Error(`No ${device} was handed out`);
      }
      return entry;
    },
  };

  return devices;
}
