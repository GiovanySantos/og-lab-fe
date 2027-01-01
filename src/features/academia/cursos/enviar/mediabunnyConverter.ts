import {
  ALL_FORMATS,
  BlobSource,
  Conversion,
  ConversionCanceledError,
  Input,
  type InputVideoTrack,
  Mp4OutputFormat,
  Output,
  Quality,
  StreamTarget,
  canEncodeAudio,
  canEncodeVideo,
} from 'mediabunny';

import { ConversionError, type ConvertOptions, type ConversionResult, type VideoConverter } from './videoConverter';
import { type VideoProbe, audioBitrate, outputDimensions, outputFrameRate, videoBitrate } from './videoRules';

/** AAC at 48 kHz, in stereo at most: what the lesson player and the server's check expect. */
const audioSampleRate = 48_000;
/** A key frame every 2 s keeps seeking in the lesson quick. */
const keyFrameIntervalSeconds = 2;
/** The packets read to tell the input's frame rate. */
const frameRateSample = 120;
/** The converted bytes are gathered in chunks of this size before each write to the file. */
const writeChunkBytes = 8 * 1024 * 1024;

function openInput(file: File): Input {
  return new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
}

async function primaryVideo(input: Input): Promise<InputVideoTrack> {
  const video = await input.getPrimaryVideoTrack().catch((error: unknown) => {
    throw new ConversionError('unreadable', { cause: error });
  });
  if (video === null) {
    throw new ConversionError('noVideo');
  }
  return video;
}

async function probe(file: File): Promise<VideoProbe> {
  const input = openInput(file);
  try {
    const video = await primaryVideo(input);
    const audio = await input.getPrimaryAudioTrack();
    const durationSeconds = Math.round(await input.computeDuration());
    if (!(durationSeconds > 0)) {
      throw new ConversionError('unreadable');
    }
    return {
      durationSeconds,
      width: await video.getDisplayWidth(),
      height: await video.getDisplayHeight(),
      hasAudio: audio !== null,
    };
  } catch (error) {
    throw error instanceof ConversionError ? error : new ConversionError('unreadable', { cause: error });
  } finally {
    input.dispose();
  }
}

function hasWebCodecs(): boolean {
  return typeof globalThis.VideoEncoder === 'function' && typeof globalThis.AudioEncoder === 'function';
}

/**
 * Converts `file` into the lesson MP4 and writes it to `options.target`, never holding it in
 * memory: `fastStart: 'reserve'` keeps room for the `moov` at the start and writes it there at the
 * end, so the file is faststart without being built in memory, and the whole index lands in the
 * first part the server cleans the file by. Every track is transcoded (no packet is copied from
 * the original), `tags: {}` writes no metadata, and only the primary video and audio tracks are
 * kept: belt and braces, since og-lab-be removes every video's metadata itself before storing it
 * (contract academy v1, reading 14), which is the guarantee. A browser that cannot encode AAC is
 * refused before anything is written, so no lesson goes up silent.
 */
async function convert(file: File, { target, onProgress, signal }: ConvertOptions): Promise<ConversionResult> {
  if (!hasWebCodecs()) {
    throw new ConversionError('noWebCodecs');
  }
  const input = openInput(file);
  try {
    const video = await primaryVideo(input);
    const audio = await input.getPrimaryAudioTrack();
    const size = outputDimensions(await video.getDisplayWidth(), await video.getDisplayHeight());
    const numberOfChannels = audio === null ? 0 : Math.min(2, Math.max(1, await audio.getNumberOfChannels()));

    if (!(await video.canDecode())) {
      throw new ConversionError('unreadable');
    }
    if (!(await canEncodeVideo('avc', { ...size, quality: new Quality({ bitrate: videoBitrate }) }))) {
      throw new ConversionError('noVideoEncoder');
    }
    if (audio !== null) {
      if (!(await canEncodeAudio('aac', { numberOfChannels, sampleRate: audioSampleRate, quality: new Quality({ bitrate: audioBitrate }) }))) {
        throw new ConversionError('noAudioEncoder');
      }
      if (!(await audio.canDecode())) {
        throw new ConversionError('audioUnreadable');
      }
    }

    const stats = await video.computePacketStats(frameRateSample);
    const output = new Output({
      format: new Mp4OutputFormat({ fastStart: 'reserve' }),
      target: new StreamTarget(target, { chunked: true, chunkSize: writeChunkBytes }),
    });
    const conversion = await Conversion.init({
      input,
      output,
      tracks: 'primary',
      tags: {},
      showWarnings: false,
      copy: false,
      video: {
        codec: 'avc',
        width: size.width,
        height: size.height,
        fit: 'contain',
        frameRate: outputFrameRate(stats.averagePacketRate),
        quality: new Quality({ bitrate: videoBitrate }),
        keyFrameInterval: keyFrameIntervalSeconds,
        allowTransformationMetadata: false,
        forceTranscode: true,
      },
      audio:
        audio === null
          ? { discard: true }
          : {
              codec: 'aac',
              numberOfChannels,
              sampleRate: audioSampleRate,
              quality: new Quality({ bitrate: audioBitrate }),
              forceTranscode: true,
            },
    });

    const dropped = conversion.discardedTracks.find(
      ({ track }) => track.id === video.id || (audio !== null && track.id === audio.id),
    );
    if (!conversion.isValid || dropped !== undefined) {
      throw new ConversionError(dropped?.track.type === 'audio' ? 'audioUnreadable' : 'unreadable');
    }

    conversion.onProgress = (fraction) => {
      onProgress(fraction);
    };
    const cancel = () => {
      void conversion.cancel();
    };
    signal.addEventListener('abort', cancel, { once: true });
    try {
      if (signal.aborted) {
        cancel();
      }
      await conversion.execute();
    } catch (error) {
      if (error instanceof ConversionCanceledError || signal.aborted) {
        throw signal.reason instanceof Error ? signal.reason : new DOMException('Aborted', 'AbortError');
      }
      throw new ConversionError('failed', { cause: error });
    } finally {
      signal.removeEventListener('abort', cancel);
    }
    return { ...size, durationSeconds: Math.round(await input.computeDuration()) };
  } finally {
    input.dispose();
  }
}

export const mediabunnyConverter: VideoConverter = { probe, convert };
