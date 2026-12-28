import type { Microphone, PeerLike, SocketLike, VoiceDevices } from './voiceConnection';

/*
 * The browser's side of the room (voiceConnection.ts): the WebSocket, the one RTCPeerConnection
 * to Cloudflare Realtime SFU, the microphone, the playing of each voice and a level meter that
 * tells when someone speaks. Nothing here leaves the browser but the audio the reader turns on.
 */

/** Cloudflare's STUN server, the one Realtime SFU's guides use; no TURN, no credential. */
export const iceServers: readonly RTCIceServer[] = [{ urls: 'stun:stun.cloudflare.com:3478' }];

/** The level, 0 to 255, above which a voice counts as speaking, and how long it stays so. */
export const speakingLevel = 28;
export const speakingHoldMs = 400;
export const meterMs = 100;

function microphone(): Promise<Microphone> {
  return navigator.mediaDevices
    .getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false })
    .then((stream) => {
      const [track] = stream.getAudioTracks();

      if (track === undefined) {
        throw new Error('No audio track');
      }
      return {
        track,
        stop: () => {
          for (const each of stream.getTracks()) {
            each.stop();
          }
        },
      };
    });
}

function play(track: MediaStreamTrack): () => void {
  const audio = new Audio();

  audio.autoplay = true;
  audio.srcObject = new MediaStream([track]);
  audio.play().catch(() => undefined);
  return () => {
    audio.pause();
    audio.srcObject = null;
  };
}

/** One audio context for every meter of the page, made on first use. */
let context: AudioContext | null = null;

function audioContext(): AudioContext {
  context ??= new AudioContext();
  return context;
}

function detectSpeaking(track: MediaStreamTrack, onChange: (speaking: boolean) => void): () => void {
  const audio = audioContext();
  const source = audio.createMediaStreamSource(new MediaStream([track]));
  const analyser = audio.createAnalyser();
  const levels = new Uint8Array(analyser.fftSize);
  let speaking = false;
  let lastLoud = 0;

  analyser.fftSize = 512;
  source.connect(analyser);
  audio.resume().catch(() => undefined);

  const timer = window.setInterval(() => {
    analyser.getByteTimeDomainData(levels);

    const peak = levels.reduce((highest, level) => Math.max(highest, Math.abs(level - 128)), 0);
    const now = Date.now();

    if (peak >= speakingLevel) {
      lastLoud = now;
    }

    const loud = now - lastLoud < speakingHoldMs;

    if (loud !== speaking) {
      speaking = loud;
      onChange(loud);
    }
  }, meterMs);

  return () => {
    window.clearInterval(timer);
    source.disconnect();
  };
}

/** A WebSocket behind `SocketLike`: its events handed on as the connection reads them. */
function socket(url: string): SocketLike {
  const ws = new WebSocket(url);
  const like: SocketLike = {
    send: (data) => {
      ws.send(data);
    },
    close: (code) => {
      ws.close(code);
    },
    onopen: null,
    onmessage: null,
    onclose: null,
  };

  ws.onopen = () => {
    like.onopen?.();
  };
  ws.onmessage = (event: MessageEvent<unknown>) => {
    like.onmessage?.({ data: event.data });
  };
  ws.onclose = (event) => {
    like.onclose?.({ code: event.code });
  };
  return like;
}

/** The peer behind `PeerLike`, with Cloudflare's STUN server and one bundle. */
function peer(): PeerLike {
  const connection = new RTCPeerConnection({ iceServers: [...iceServers], bundlePolicy: 'max-bundle' });
  const like: PeerLike = {
    addTransceiver: (track, init) => connection.addTransceiver(track, init),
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

export const browserDevices: VoiceDevices = {
  socket,
  peer,
  microphone,
  play,
  detectSpeaking,
  setInterval: (run, ms) => {
    const timer = window.setInterval(run, ms);

    return () => {
      window.clearInterval(timer);
    };
  },
};
