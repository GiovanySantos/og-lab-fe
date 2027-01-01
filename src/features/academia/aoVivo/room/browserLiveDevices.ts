import { browserDevices, iceServers } from '../../../canais/room/browserDevices';
import type { LiveDevices, LivePeer, LocalMedia } from './liveDevices';

/*
 * The browser's side of the live class room: «Canais»' socket, voice playing, speaking meter and
 * timer as they are, plus a peer whose senders can be replaced and stopped, the camera, the
 * screen and the showing of a video. Nothing leaves the browser but what the reader turns on.
 */

function held(stream: MediaStream, track: MediaStreamTrack | undefined): LocalMedia {
  if (track === undefined) {
    throw new Error('No track');
  }
  return {
    track,
    stop: () => {
      for (const each of stream.getTracks()) {
        each.stop();
      }
    },
  };
}

function microphone(): Promise<LocalMedia> {
  return navigator.mediaDevices
    .getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false })
    .then((stream) => held(stream, stream.getAudioTracks()[0]));
}

/** 720p at most: the top simulcast layer; `m` and `l` are scaled down from it. */
function camera(): Promise<LocalMedia> {
  return navigator.mediaDevices
    .getUserMedia({ audio: false, video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 24 } } })
    .then((stream) => held(stream, stream.getVideoTracks()[0]));
}

/** A screen, a window or a tab, without its audio. */
function screen(): Promise<LocalMedia> {
  return navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 15 } }, audio: false }).then((stream) => {
    const [track] = stream.getVideoTracks();

    if (track !== undefined) {
      // Text and slides: sharpness before motion.
      track.contentHint = 'detail';
    }
    return held(stream, track);
  });
}

function showVideo(element: HTMLVideoElement, track: MediaStreamTrack): () => void {
  element.srcObject = new MediaStream([track]);
  element.play().catch(() => undefined);
  return () => {
    element.srcObject = null;
  };
}

/** The peer with Cloudflare's STUN server and one bundle, as «Canais»'. */
function peer(): LivePeer {
  const connection = new RTCPeerConnection({ iceServers: [...iceServers], bundlePolicy: 'max-bundle' });
  const like: LivePeer = {
    addTransceiver: (track, init) => {
      const transceiver = connection.addTransceiver(track, init);

      return {
        get mid() {
          return transceiver.mid;
        },
        replaceTrack: (next) => transceiver.sender.replaceTrack(next),
        stop: () => {
          transceiver.stop();
        },
      };
    },
    createOffer: () => connection.createOffer(),
    createAnswer: () => connection.createAnswer(),
    setLocalDescription: (description) => connection.setLocalDescription(description),
    setRemoteDescription: (description) => connection.setRemoteDescription(description),
    close: () => {
      connection.close();
    },
    ontrack: null,
  };

  connection.ontrack = (event) => {
    like.ontrack?.({ track: event.track, transceiver: event.transceiver });
  };
  return like;
}

/** Whether this browser can share a screen: most phones' cannot. */
export function canShareScreen(): boolean {
  // Read as unknown: an insecure origin or an old browser has no `mediaDevices`, whatever the types say.
  const media: unknown = Reflect.get(navigator, 'mediaDevices');

  return typeof media === 'object' && media !== null && typeof Reflect.get(media, 'getDisplayMedia') === 'function';
}

export const browserLiveDevices: LiveDevices = {
  socket: browserDevices.socket,
  peer,
  microphone,
  camera,
  screen,
  get canShareScreen() {
    return canShareScreen();
  },
  play: browserDevices.play,
  detectSpeaking: browserDevices.detectSpeaking,
  showVideo,
  setInterval: browserDevices.setInterval,
};
