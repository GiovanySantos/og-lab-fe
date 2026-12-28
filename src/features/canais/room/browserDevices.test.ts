import { afterEach, describe, expect, it, vi } from 'vitest';

import { FakeTrack } from '../../../test/fakeVoiceDevices';
import { browserDevices, iceServers, meterMs, speakingHoldMs, speakingLevel } from './browserDevices';

class StubSocket {
  static last: StubSocket | null = null;
  readonly sent: string[] = [];
  closedWith: number | undefined;
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onclose: ((event: { code: number }) => void) | null = null;

  constructor(readonly url: string) {
    StubSocket.last = this;
  }

  send(data: string) {
    this.sent.push(data);
  }

  close(code?: number) {
    this.closedWith = code;
  }
}

class StubPeer {
  static last: StubPeer | null = null;
  readonly calls: string[] = [];
  ontrack: ((event: { track: unknown; transceiver: { mid: string | null } }) => void) | null = null;

  constructor(readonly config: RTCConfiguration) {
    StubPeer.last = this;
  }

  addTransceiver(_track: unknown, init: RTCRtpTransceiverInit) {
    this.calls.push(`add ${String(init.direction)}`);
    return { mid: '0' };
  }

  createOffer() {
    this.calls.push('offer');
    return Promise.resolve({ type: 'offer', sdp: 'o' });
  }

  createAnswer() {
    this.calls.push('answer');
    return Promise.resolve({ type: 'answer', sdp: 'a' });
  }

  setLocalDescription(description: RTCSessionDescriptionInit) {
    this.calls.push(`local ${description.type}`);
    return Promise.resolve();
  }

  setRemoteDescription(description: RTCSessionDescriptionInit) {
    this.calls.push(`remote ${description.type}`);
    return Promise.resolve();
  }

  close() {
    this.calls.push('close');
  }
}

class StubStream {
  constructor(readonly tracks: readonly MediaStreamTrack[]) {}

  getAudioTracks() {
    return this.tracks;
  }

  getTracks() {
    return this.tracks;
  }
}

class StubAudio {
  static last: StubAudio | null = null;
  autoplay = false;
  srcObject: unknown = null;
  paused = false;

  constructor() {
    StubAudio.last = this;
  }

  play() {
    return Promise.reject(new Error('autoplay blocked'));
  }

  pause() {
    this.paused = true;
  }
}

/** One analyser whose level the test sets. */
const meter = { level: 128, connected: 0, disconnected: 0, contexts: 0, resumed: 0 };

class StubAudioContext {
  constructor() {
    meter.contexts += 1;
  }

  createMediaStreamSource() {
    return {
      connect: () => {
        meter.connected += 1;
      },
      disconnect: () => {
        meter.disconnected += 1;
      },
    };
  }

  createAnalyser() {
    return {
      fftSize: 2048,
      getByteTimeDomainData: (levels: Uint8Array) => {
        levels.fill(meter.level);
      },
    };
  }

  resume() {
    meter.resumed += 1;
    return Promise.reject(new Error('needs a gesture'));
  }
}

function stubBrowser(audioTracks: readonly MediaStreamTrack[] = [new FakeTrack()]) {
  vi.stubGlobal('WebSocket', StubSocket);
  vi.stubGlobal('RTCPeerConnection', StubPeer);
  vi.stubGlobal('MediaStream', StubStream);
  vi.stubGlobal('Audio', StubAudio);
  vi.stubGlobal('AudioContext', StubAudioContext);

  const getUserMedia = vi.fn(() => Promise.resolve(new StubStream(audioTracks)));

  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } });
  return { getUserMedia };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('browserDevices', () => {
  it('hands the WebSocket’s events on and sends and closes through it', () => {
    stubBrowser();

    const socket = browserDevices.socket('wss://app.test/voice/socket');
    const events: string[] = [];

    socket.onopen = () => events.push('open');
    socket.onmessage = ({ data }) => events.push(`message ${String(data)}`);
    socket.onclose = ({ code }) => events.push(`close ${String(code)}`);
    StubSocket.last?.onopen?.();
    StubSocket.last?.onmessage?.({ data: 'hi' });
    StubSocket.last?.onclose?.({ code: 4001 });
    socket.send('ping');
    socket.close(1000);
    expect(events).toEqual(['open', 'message hi', 'close 4001']);
    expect(StubSocket.last?.url).toBe('wss://app.test/voice/socket');
    expect(StubSocket.last?.sent).toEqual(['ping']);
    expect(StubSocket.last?.closedWith).toBe(1000);

    // With no listener set, the events go nowhere.
    const quiet = browserDevices.socket('wss://app.test/voice/socket');
    StubSocket.last?.onopen?.();
    StubSocket.last?.onmessage?.({ data: 'x' });
    StubSocket.last?.onclose?.({ code: 1000 });
    expect(quiet.onopen).toBeNull();
  });

  it('makes the peer with Cloudflare’s STUN server in one bundle, and hands its tracks on', async () => {
    stubBrowser();

    const peer = browserDevices.peer();
    const track = new FakeTrack();
    const received: unknown[] = [];

    expect(StubPeer.last?.config).toEqual({ iceServers: [...iceServers], bundlePolicy: 'max-bundle' });
    expect(peer.addTransceiver(track, { direction: 'sendonly' })).toEqual({ mid: '0' });
    await peer.createOffer();
    await peer.createAnswer();
    await peer.setLocalDescription({ type: 'offer', sdp: 'o' });
    await peer.setRemoteDescription({ type: 'answer', sdp: 'a' });
    StubPeer.last?.ontrack?.({ track, transceiver: { mid: '1' } });
    peer.ontrack = (event) => received.push(event.transceiver.mid);
    StubPeer.last?.ontrack?.({ track, transceiver: { mid: '1' } });
    peer.close();
    expect(received).toEqual(['1']);
    expect(StubPeer.last?.calls).toEqual(['add sendonly', 'offer', 'answer', 'local offer', 'remote answer', 'close']);
  });

  it('asks for the microphone with the voice filters on, and stops every track of it', async () => {
    const track = new FakeTrack();
    const { getUserMedia } = stubBrowser([track]);

    const microphone = await browserDevices.microphone();

    expect(getUserMedia).toHaveBeenCalledWith({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      video: false,
    });
    expect(microphone.track).toBe(track);
    microphone.stop();
    expect(track.readyState).toBe('ended');
  });

  it('refuses a stream with no audio track', async () => {
    stubBrowser([]);

    await expect(browserDevices.microphone()).rejects.toThrow('No audio track');
  });

  it('plays a voice on an audio element, and stops it', async () => {
    stubBrowser();

    const stop = browserDevices.play(new FakeTrack());
    const audio = StubAudio.last;

    await Promise.resolve();
    expect(audio?.autoplay).toBe(true);
    expect(audio?.srcObject).toBeInstanceOf(StubStream);
    stop();
    expect(audio?.paused).toBe(true);
    expect(audio?.srcObject).toBeNull();
  });

  it('tells when a voice starts and stops speaking, holding it a moment, on one audio context', () => {
    vi.useFakeTimers();
    stubBrowser();

    const changes: boolean[] = [];
    const stop = browserDevices.detectSpeaking(new FakeTrack(), (speaking) => changes.push(speaking));
    const other = browserDevices.detectSpeaking(new FakeTrack(), () => undefined);

    meter.level = 128 + speakingLevel;
    vi.advanceTimersByTime(meterMs);
    expect(changes).toEqual([true]);
    meter.level = 128;
    vi.advanceTimersByTime(meterMs);
    expect(changes).toEqual([true]);
    vi.advanceTimersByTime(speakingHoldMs);
    expect(changes).toEqual([true, false]);
    stop();
    other();
    expect(meter.disconnected).toBe(2);
    expect(meter.connected).toBe(2);
    expect(meter.contexts).toBeLessThanOrEqual(1);
  });

  it('runs and stops an interval', () => {
    vi.useFakeTimers();

    const run = vi.fn();
    const stop = browserDevices.setInterval(run, 1000);

    vi.advanceTimersByTime(2000);
    stop();
    vi.advanceTimersByTime(2000);
    expect(run).toHaveBeenCalledTimes(2);
  });
});
