import type { VideoProbe } from './videoRules';

/** A write of the converted file at a byte offset, as Mediabunny's `StreamTarget` and OPFS's writable both take it. */
export interface PositionedWrite {
  readonly type: 'write';
  readonly data: Uint8Array<ArrayBuffer>;
  readonly position: number;
}

/**
 * Why this browser or this file cannot be converted. `noAudioEncoder`: it cannot encode AAC
 * (open-source Chromium, Firefox), so the lesson would go up silent, which is refused.
 */
export type ConversionFailure =
  | 'noWebCodecs'
  | 'noVideoEncoder'
  | 'noAudioEncoder'
  | 'unreadable'
  | 'noVideo'
  | 'audioUnreadable'
  | 'failed';

export class ConversionError extends Error {
  override readonly name = 'ConversionError';
  readonly failure: ConversionFailure;

  constructor(failure: ConversionFailure, options?: ErrorOptions) {
    super(`Conversion refused: ${failure}`, options);
    this.failure = failure;
  }
}

/** What the conversion made: the output's picture size and length, for the reservation. */
export interface ConversionResult {
  readonly width: number;
  readonly height: number;
  readonly durationSeconds: number;
}

export interface ConvertOptions {
  /** Where the MP4 goes, a byte range at a time: a file of the origin private file system, never memory. */
  readonly target: WritableStream<PositionedWrite>;
  /** From 0 to 1. */
  readonly onProgress: (fraction: number) => void;
  readonly signal: AbortSignal;
}

/**
 * The browser side of the conversion (spec §4): reads the chosen file and converts it to the
 * lesson MP4 (1280 × 720 at most, 30 fps, H.264 about 1.3 Mbps, AAC 96 kbps, `moov` first, no
 * metadata, one video and at most one audio track). og-lab-be removes the metadata of whatever
 * arrives anyway (reading 14); the app never relies on the browser for it. The real converter is
 * Mediabunny's, loaded only when a teacher picks a file; the tests use a fake.
 */
export interface VideoConverter {
  /** Reads the length, picture size and whether there is sound; throws `ConversionError` when it cannot. */
  readonly probe: (file: File) => Promise<VideoProbe>;
  readonly convert: (file: File, options: ConvertOptions) => Promise<ConversionResult>;
}

/** Loads the converter's code on first use: a chunk of its own, never in the main bundle. */
export function loadMediabunnyConverter(): Promise<VideoConverter> {
  return import('./mediabunnyConverter').then((module) => module.mediabunnyConverter);
}

const failureMessages: Readonly<Record<ConversionFailure, string>> = {
  noWebCodecs: 'Este navegador não converte vídeos. Use o Google Chrome ou o Microsoft Edge atualizado, no computador.',
  noVideoEncoder: 'Este navegador não gera vídeo H.264. Use o Google Chrome ou o Microsoft Edge atualizado, no computador.',
  noAudioEncoder:
    'Este navegador não gera o som da aula (AAC) e o vídeo iria sem som. Use o Google Chrome ou o Microsoft Edge atualizado, no computador.',
  unreadable: 'Não foi possível ler este arquivo de vídeo. Tente outro formato, como MP4 ou MOV.',
  noVideo: 'Este arquivo não tem imagem de vídeo.',
  audioUnreadable: 'Não foi possível ler o som deste vídeo, e a aula iria sem som. Exporte o vídeo de novo, em MP4.',
  failed: 'A conversão parou no meio. Tente de novo; se continuar, reinicie o navegador.',
};

/** Every text `conversionFailureMessage` can return. */
export const conversionFailureMessages: readonly string[] = Object.values(failureMessages);

export function conversionFailureMessage(error: unknown): string {
  return failureMessages[error instanceof ConversionError ? error.failure : 'failed'];
}
