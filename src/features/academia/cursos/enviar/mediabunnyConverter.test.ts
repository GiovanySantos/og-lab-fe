import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ConversionError, conversionFailureMessage, loadMediabunnyConverter } from './videoConverter';

interface FakeTrack {
  readonly id: number;
  readonly type: 'video' | 'audio';
}

interface FakeState {
  video: boolean;
  audio: boolean;
  videoFails: boolean;
  duration: number;
  width: number;
  height: number;
  channels: number;
  videoDecodes: boolean;
  audioDecodes: boolean;
  encodesVideo: boolean;
  encodesAudio: boolean;
  valid: boolean;
  discarded: { track: FakeTrack }[];
  execute: () => Promise<void>;
  initOptions: unknown;
  outputOptions: unknown;
  formatOptions: unknown;
  targetOptions: unknown;
  disposed: number;
  cancelled: number;
  progress: ((fraction: number) => void) | null;
}

interface FakeConversion {
  isValid: boolean;
  discardedTracks: { track: FakeTrack }[];
  onProgress?: (fraction: number) => void;
  execute: () => Promise<void>;
  cancel: () => Promise<void>;
}

/** What the fake Mediabunny answers, set by each test. */
const fake = vi.hoisted((): FakeState => ({
  video: true,
  audio: true,
  videoFails: false,
  duration: 905.4,
  width: 1920,
  height: 1080,
  channels: 6,
  videoDecodes: true,
  audioDecodes: true,
  encodesVideo: true,
  encodesAudio: true,
  valid: true,
  discarded: [],
  execute: () => Promise.resolve(),
  initOptions: null,
  outputOptions: null,
  formatOptions: null,
  targetOptions: null,
  disposed: 0,
  cancelled: 0,
  progress: null,
}));

vi.mock('mediabunny', () => {
  class ConversionCanceledError extends Error {}
  const videoTrack = {
    id: 1,
    type: 'video',
    getDisplayWidth: () => Promise.resolve(fake.width),
    getDisplayHeight: () => Promise.resolve(fake.height),
    canDecode: () => Promise.resolve(fake.videoDecodes),
    computePacketStats: () => Promise.resolve({ packetCount: 100, averagePacketRate: 59.94, averageBitrate: 1 }),
  };
  const audioTrack = {
    id: 2,
    type: 'audio',
    getNumberOfChannels: () => Promise.resolve(fake.channels),
    canDecode: () => Promise.resolve(fake.audioDecodes),
  };
  return {
    ALL_FORMATS: [],
    BlobSource: class {
      readonly kind = 'blob';
    },
    Input: class {
      getPrimaryVideoTrack() {
        return fake.videoFails ? Promise.reject(new Error('bad')) : Promise.resolve(fake.video ? videoTrack : null);
      }
      getPrimaryAudioTrack() {
        return Promise.resolve(fake.audio ? audioTrack : null);
      }
      computeDuration() {
        return Promise.resolve(fake.duration);
      }
      dispose() {
        fake.disposed += 1;
      }
    },
    Output: class {
      readonly options: unknown;
      constructor(options: unknown) {
        this.options = options;
        fake.outputOptions = options;
      }
    },
    Mp4OutputFormat: class {
      readonly options: unknown;
      constructor(options: unknown) {
        this.options = options;
        fake.formatOptions = options;
      }
    },
    StreamTarget: class {
      readonly options: unknown;
      constructor(writable: unknown, options: unknown) {
        this.options = [writable, options];
        fake.targetOptions = options;
      }
    },
    Quality: class {
      readonly value: unknown;
      constructor(value: unknown) {
        this.value = value;
      }
    },
    ConversionCanceledError,
    canEncodeVideo: () => Promise.resolve(fake.encodesVideo),
    canEncodeAudio: () => Promise.resolve(fake.encodesAudio),
    Conversion: {
      init: (options: unknown) => {
        fake.initOptions = options;
        const conversion: FakeConversion = {
          isValid: fake.valid,
          discardedTracks: fake.discarded,
          execute: () => {
            fake.progress = conversion.onProgress ?? null;
            return fake.execute();
          },
          cancel: () => {
            fake.cancelled += 1;
            return Promise.resolve();
          },
        };
        return Promise.resolve(conversion);
      },
    },
  };
});

const file = new File([new Uint8Array(4)], 'aula.mov');
const target = new WritableStream();
const options = (signal = new AbortController().signal) => ({ target, signal, onProgress: vi.fn() });

async function converter() {
  return loadMediabunnyConverter();
}

async function failureOf(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    return error instanceof ConversionError ? error.failure : 'other';
  }
  return 'none';
}

class FakeEncoder {
  readonly kind = 'encoder';
}

beforeEach(() => {
  Object.assign(fake, {
    video: true,
    audio: true,
    videoFails: false,
    duration: 905.4,
    width: 1920,
    height: 1080,
    channels: 6,
    videoDecodes: true,
    audioDecodes: true,
    encodesVideo: true,
    encodesAudio: true,
    valid: true,
    discarded: [],
    execute: () => Promise.resolve(),
    disposed: 0,
    cancelled: 0,
  });
  vi.stubGlobal('VideoEncoder', FakeEncoder);
  vi.stubGlobal('AudioEncoder', FakeEncoder);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the Mediabunny converter', () => {
  it('reads the length, the picture size and the sound of a file', async () => {
    const { probe } = await converter();
    expect(await probe(file)).toEqual({ durationSeconds: 905, width: 1920, height: 1080, hasAudio: true });
    fake.audio = false;
    expect((await probe(file)).hasAudio).toBe(false);
    expect(fake.disposed).toBe(2);
  });

  it('refuses a file it cannot read, with no video or with no length', async () => {
    const { probe } = await converter();
    fake.videoFails = true;
    expect(await failureOf(probe(file))).toBe('unreadable');
    fake.videoFails = false;
    fake.video = false;
    expect(await failureOf(probe(file))).toBe('noVideo');
    fake.video = true;
    fake.duration = 0;
    expect(await failureOf(probe(file))).toBe('unreadable');
  });

  it('converts to 720p H.264 and AAC, faststart, with no metadata and every track transcoded', async () => {
    const { convert } = await converter();
    const run = options();
    fake.execute = () => {
      fake.progress?.(0.5);
      return Promise.resolve();
    };

    expect(await convert(file, run)).toEqual({ width: 1280, height: 720, durationSeconds: 905 });
    expect(run.onProgress).toHaveBeenCalledWith(0.5);
    expect(fake.formatOptions).toEqual({ fastStart: 'reserve' });
    expect(fake.targetOptions).toEqual({ chunked: true, chunkSize: 8 * 1024 * 1024 });
    expect(fake.initOptions).toMatchObject({
      tracks: 'primary',
      tags: {},
      copy: false,
      video: {
        codec: 'avc',
        width: 1280,
        height: 720,
        frameRate: 30,
        quality: { value: { bitrate: 1_300_000 } },
        allowTransformationMetadata: false,
        forceTranscode: true,
      },
      audio: { codec: 'aac', numberOfChannels: 2, sampleRate: 48_000, quality: { value: { bitrate: 96_000 } }, forceTranscode: true },
    });
  });

  it('drops no sound it cannot encode: a browser without AAC is refused before anything is written', async () => {
    const { convert } = await converter();
    fake.encodesAudio = false;
    expect(await failureOf(convert(file, options()))).toBe('noAudioEncoder');
    expect(conversionFailureMessage(new ConversionError('noAudioEncoder'))).toMatch(/sem som/);
  });

  it('converts a video with no sound into one with no audio track', async () => {
    const { convert } = await converter();
    fake.audio = false;
    fake.encodesAudio = false;
    await convert(file, options());
    expect(fake.initOptions).toMatchObject({ audio: { discard: true } });
  });

  it('refuses without WebCodecs, an H.264 encoder, or a decodable track', async () => {
    const { convert } = await converter();
    fake.encodesVideo = false;
    expect(await failureOf(convert(file, options()))).toBe('noVideoEncoder');
    fake.encodesVideo = true;
    fake.videoDecodes = false;
    expect(await failureOf(convert(file, options()))).toBe('unreadable');
    fake.videoDecodes = true;
    fake.audioDecodes = false;
    expect(await failureOf(convert(file, options()))).toBe('audioUnreadable');
    vi.stubGlobal('AudioEncoder', undefined);
    expect(await failureOf(convert(file, options()))).toBe('noWebCodecs');
  });

  it('refuses a conversion that would drop the picture or the sound', async () => {
    const { convert } = await converter();
    fake.discarded = [{ track: { id: 2, type: 'audio' } }];
    expect(await failureOf(convert(file, options()))).toBe('audioUnreadable');
    fake.discarded = [{ track: { id: 1, type: 'video' } }];
    expect(await failureOf(convert(file, options()))).toBe('unreadable');
    fake.discarded = [{ track: { id: 7, type: 'audio' } }];
    fake.valid = false;
    expect(await failureOf(convert(file, options()))).toBe('unreadable');
  });

  it('cancels when aborted, and reports a failure mid-way', async () => {
    const { convert } = await converter();
    const controller = new AbortController();
    fake.execute = () => {
      controller.abort(new Error('stop'));
      return Promise.reject(new Error('canceled'));
    };
    await expect(convert(file, options(controller.signal))).rejects.toThrow('stop');
    expect(fake.cancelled).toBe(1);

    const early = new AbortController();
    early.abort('no error');
    fake.execute = () => Promise.reject(new Error('canceled'));
    await expect(convert(file, options(early.signal))).rejects.toThrow('Aborted');

    fake.execute = () => Promise.reject(new Error('encoder crashed'));
    expect(await failureOf(convert(file, options()))).toBe('failed');
    expect(conversionFailureMessage(new Error('x'))).toMatch(/parou no meio/);
  });
});
