import type { SocketLike } from '../../../canais/room/voiceConnection';

/*
 * The browser's side of the live class room, as the connection (liveConnection.ts) uses it: the
 * socket, the one RTCPeerConnection to Cloudflare Realtime SFU, the microphone, the camera, the
 * screen, the playing of each voice and video, and the meter that tells when someone speaks. The
 * socket's shape is «Canais»'; the rest adds video. The tests play every piece.
 */

export type { SocketLike };

/** A sent track's transceiver: its media id once the offer is set, and what replaces or stops it. */
export interface LiveSender {
  readonly mid: string | null;
  replaceTrack(track: MediaStreamTrack | null): Promise<void>;
  stop(): void;
}

/** The part of an RTCPeerConnection the room uses. */
export interface LivePeer {
  addTransceiver(track: MediaStreamTrack, init: RTCRtpTransceiverInit): LiveSender;
  createOffer(): Promise<RTCSessionDescriptionInit>;
  createAnswer(): Promise<RTCSessionDescriptionInit>;
  setLocalDescription(description: RTCSessionDescriptionInit): Promise<void>;
  setRemoteDescription(description: RTCSessionDescriptionInit): Promise<void>;
  close(): void;
  ontrack: ((event: { readonly track: MediaStreamTrack; readonly transceiver: { readonly mid: string | null } }) => void) | null;
}

/** A microphone, a camera or a shared screen, as the room holds it. */
export interface LocalMedia {
  readonly track: MediaStreamTrack;
  stop(): void;
}

export interface LiveDevices {
  readonly socket: (url: string) => SocketLike;
  readonly peer: () => LivePeer;
  /** Ask the browser for the microphone, the camera or a screen; each rejects when refused. */
  readonly microphone: () => Promise<LocalMedia>;
  readonly camera: () => Promise<LocalMedia>;
  readonly screen: () => Promise<LocalMedia>;
  /** Whether the browser can share a screen at all (most phones cannot). */
  readonly canShareScreen: boolean;
  /** Plays a received voice; answers what stops it. */
  readonly play: (track: MediaStreamTrack) => () => void;
  /** Watches a voice's level and calls back each time speaking starts or stops; answers what stops it. */
  readonly detectSpeaking: (track: MediaStreamTrack, onChange: (speaking: boolean) => void) => () => void;
  /** Shows a video track in a `<video>`; answers what takes it away. */
  readonly showVideo: (element: HTMLVideoElement, track: MediaStreamTrack) => () => void;
  readonly setInterval: (run: () => void, ms: number) => () => void;
}

/**
 * The camera's three simulcast layers (contract, «The socket»): `h` as captured, `m` at half and
 * `l` at a quarter of its size, each with a ceiling that keeps a class of 50 light.
 */
export const cameraEncodings: readonly RTCRtpEncodingParameters[] = [
  { rid: 'h', maxBitrate: 1_200_000 },
  { rid: 'm', scaleResolutionDownBy: 2, maxBitrate: 450_000 },
  { rid: 'l', scaleResolutionDownBy: 4, maxBitrate: 150_000 },
];
