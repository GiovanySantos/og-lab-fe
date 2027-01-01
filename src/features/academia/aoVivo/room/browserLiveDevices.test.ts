import { afterEach, describe, expect, it, vi } from 'vitest';

import { browserDevices, iceServers } from '../../../canais/room/browserDevices';
import { FakeTrack } from '../../../../test/fakeVoiceDevices';
import { browserLiveDevices, canShareScreen } from './browserLiveDevices';

class StubTransceiver {
  mid: string | null = null;
  stopped = false;
  readonly sender = {
    replaced: new Array<MediaStreamTrack | null>(),
    replaceTrack: (track: MediaStreamTrack | null) => {
      this.sender.replaced.push(track);
      return Promise.resolve();
    },
  };

  stop() {
    this.stopped = true;
  }
}

class StubPeer {
  static last: StubPeer | null = null;
  readonly calls: string[] = [];
  readonly transceivers: StubTransceiver[] = [];
  ontrack: ((event: { track: unknown; transceiver: { mid: string | null } }) => void) | null = null;

  constructor(readonly config: RTCConfiguration) {
    StubPeer.last = this;
  }

  addTransceiver(_track: unknown, init: RTCRtpTransceiverInit) {
    this.calls.push(`add ${String(init.sendEncodings?.length ?? 0)}`);
    const transceiver = new StubTransceiver();

    this.transceivers.push(transceiver);
    return transceiver;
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

  getVideoTracks() {
    return this.tracks;
  }

  getTracks() {
    return this.tracks;
  }
}

function stubBrowser(tracks: readonly MediaStreamTrack[] = [new FakeTrack()]) {
  vi.stubGlobal('RTCPeerConnection', StubPeer);
  vi.stubGlobal('MediaStream', StubStream);

  const getUserMedia = vi.fn<(constraints: MediaStreamConstraints) => Promise<StubStream>>(() => Promise.resolve(new StubStream(tracks)));
  const getDisplayMedia = vi.fn<(options: DisplayMediaStreamOptions) => Promise<StubStream>>(() => Promise.resolve(new StubStream(tracks)));

  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia, getDisplayMedia } });
  return { getUserMedia, getDisplayMedia };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('browserLiveDevices', () => {
  it('takes «Canais»’ socket, voice playing, meter and timer as they are', () => {
    expect(browserLiveDevices.socket).toBe(browserDevices.socket);
    expect(browserLiveDevices.play).toBe(browserDevices.play);
    expect(browserLiveDevices.detectSpeaking).toBe(browserDevices.detectSpeaking);
    expect(browserLiveDevices.setInterval).toBe(browserDevices.setInterval);
  });

  it('makes the peer as «Canais»’, with senders it can replace and stop, and hands its tracks on', async () => {
    stubBrowser();

    const peer = browserLiveDevices.peer();
    const track = new FakeTrack();
    const received: unknown[] = [];
    const sender = peer.addTransceiver(track, { direction: 'sendonly', sendEncodings: [{ rid: 'h' }, { rid: 'm' }] });
    const transceiver = StubPeer.last?.transceivers[0];

    expect(StubPeer.last?.config).toEqual({ iceServers: [...iceServers], bundlePolicy: 'max-bundle' });
    expect(sender.mid).toBeNull();
    if (transceiver !== undefined) {
      transceiver.mid = '2';
    }
    expect(sender.mid).toBe('2');
    await sender.replaceTrack(null);
    sender.stop();
    expect(transceiver?.sender.replaced).toEqual([null]);
    expect(transceiver?.stopped).toBe(true);
    await peer.createOffer();
    await peer.createAnswer();
    await peer.setLocalDescription({ type: 'offer', sdp: 'o' });
    await peer.setRemoteDescription({ type: 'answer', sdp: 'a' });
    StubPeer.last?.ontrack?.({ track, transceiver: { mid: '1' } });
    peer.ontrack = (event) => received.push(event.transceiver.mid);
    StubPeer.last?.ontrack?.({ track, transceiver: { mid: '1' } });
    peer.close();
    expect(received).toEqual(['1']);
    expect(StubPeer.last?.calls).toEqual(['add 2', 'offer', 'answer', 'local offer', 'remote answer', 'close']);
  });

  it('asks for the microphone, the camera at 720p and a screen for detail, and stops every track of each', async () => {
    const track = new FakeTrack();
    const { getUserMedia, getDisplayMedia } = stubBrowser([track]);

    const mic = await browserLiveDevices.microphone();
    const camera = await browserLiveDevices.camera();
    const screen = await browserLiveDevices.screen();

    expect(getUserMedia.mock.calls[0]?.[0]).toMatchObject({ audio: { echoCancellation: true }, video: false });
    expect(getUserMedia.mock.calls[1]?.[0]).toMatchObject({ audio: false, video: { width: { ideal: 1280 }, height: { ideal: 720 } } });
    expect(getDisplayMedia.mock.calls[0]?.[0]).toMatchObject({ audio: false });
    expect(track.contentHint).toBe('detail');
    expect([mic.track, camera.track, screen.track]).toEqual([track, track, track]);
    camera.stop();
    expect(track.readyState).toBe('ended');
  });

  it('refuses a device that hands no track', async () => {
    stubBrowser([]);

    await expect(browserLiveDevices.camera()).rejects.toThrow('No track');
    await expect(browserLiveDevices.screen()).rejects.toThrow('No track');
  });

  it('shows a video in its element, and takes it away', () => {
    stubBrowser();

    const element = document.createElement('video');
    const play = vi.spyOn(element, 'play').mockRejectedValue(new Error('autoplay blocked'));
    const track = new FakeTrack();
    const hide = browserLiveDevices.showVideo(element, track);

    expect(element.srcObject).toEqual(new StubStream([track]));
    expect(play).toHaveBeenCalled();
    hide();
    expect(element.srcObject).toBeNull();
  });

  it('tells whether the browser can share a screen', () => {
    stubBrowser();
    expect(canShareScreen()).toBe(true);
    expect(browserLiveDevices.canShareScreen).toBe(true);
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: () => undefined } });
    expect(canShareScreen()).toBe(false);
    vi.stubGlobal('navigator', {});
    expect(canShareScreen()).toBe(false);
  });
});
