import type { VideoInvalidReason, VideoLimits, VideoRequest, VideoSpace } from '../../api/recordedCoursesContract';

/**
 * The rules of the lesson video the app sends (spec §4 and contract academy v1, readings 13 and
 * 14): an MP4 of at most 1280 × 720 and 30 fps, H.264 at about 1.3 Mbps and AAC at 96 kbps,
 * converted in the browser before it goes up. Pure, so the screens and their tests share them.
 */
export const maxOutputWidth = 1280;
export const maxOutputHeight = 720;
export const maxFrameRate = 30;
export const videoBitrate = 1_300_000;
export const audioBitrate = 96_000;
/** The reservation accepts a length within this many seconds of the approved one (reading 13). */
export const durationToleranceSeconds = 60;

/** What the app reads from the chosen file, before any conversion. */
export interface VideoProbe {
  readonly durationSeconds: number;
  readonly width: number;
  readonly height: number;
  readonly hasAudio: boolean;
}

/**
 * The size the converted file should have, for the request (`sizeBytes`, «estimate from the file
 * the app read», spec §1): the two bitrates over the length, plus 5 % for the container. The
 * chosen file's own size says nothing of the stored one, which is always converted.
 */
export function estimatedOutputBytes(durationSeconds: number): number {
  return Math.ceil((durationSeconds * (videoBitrate + audioBitrate) * 1.05) / 8);
}

/** The output's size: the input's, scaled down to fit 1280 × 720 with its proportions, never up, in even pixels. */
export function outputDimensions(width: number, height: number): { readonly width: number; readonly height: number } {
  const scale = Math.min(1, maxOutputWidth / width, maxOutputHeight / height);
  return { width: evenAtLeastTwo(width * scale), height: evenAtLeastTwo(height * scale) };
}

function evenAtLeastTwo(value: number): number {
  return Math.max(2, Math.floor(value / 2) * 2);
}

/** The output's frame rate: the input's, at most 30, and 30 when it cannot be read. */
export function outputFrameRate(inputRate: number | null): number {
  if (inputRate === null || !Number.isFinite(inputRate) || inputRate <= 0) {
    return maxFrameRate;
  }
  return Math.min(maxFrameRate, Math.round(inputRate));
}

/** Why a chosen file cannot be asked for, or `null` when it can (reading 16's limits, checked at once). */
export type FileRefusal = 'tooLong' | 'tooLarge' | 'noSpace';

export function refuseFile(probe: VideoProbe, limits: VideoLimits, space: VideoSpace): FileRefusal | null {
  if (probe.durationSeconds > limits.maxDurationSeconds) {
    return 'tooLong';
  }
  const size = estimatedOutputBytes(probe.durationSeconds);
  if (size > limits.maxSizeBytes) {
    return 'tooLarge';
  }
  return size > Math.max(0, space.ceilingBytes - space.usedBytes) ? 'noSpace' : null;
}

/** Whether the file chosen for an approved request has its approved length, within ±60 s. */
export function matchesApprovedDuration(request: Pick<VideoRequest, 'durationSeconds'>, durationSeconds: number): boolean {
  return Math.abs(request.durationSeconds - durationSeconds) <= durationToleranceSeconds;
}

/** `video-invalid.json`'s reasons, told to the teacher in what to do (reading 14). */
export const videoInvalidMessages: Readonly<Record<VideoInvalidReason, string>> = {
  unreadable: 'O servidor não conseguiu ler o vídeo. Converta de novo e envie outra vez.',
  notFaststart: 'O vídeo não ficou preparado para tocar na hora. Converta de novo e envie outra vez.',
  videoCodec: 'A imagem do vídeo não está em H.264. Converta de novo neste navegador.',
  videoSize: 'O vídeo passou de 1280 × 720. Converta de novo neste navegador.',
  audioCodec: 'O som do vídeo não está em AAC. Converta de novo neste navegador.',
  extraTracks: 'O vídeo tem mais de uma imagem ou de um som. Converta de novo neste navegador.',
  metadata: 'O vídeo ainda tinha dados do arquivo original. Converta de novo neste navegador.',
  durationMismatch: 'A duração do vídeo enviado não confere com a reservada. Converta de novo e envie outra vez.',
  sizeMismatch: 'O tamanho do vídeo enviado não confere com o reservado. Envie outra vez.',
};

const decimal = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });

/** «1,2 GB», «150 MB»: decimal units, as the space's ceiling is given (6 GB). */
export function formatBytes(bytes: number): string {
  if (bytes >= 1e9) {
    return `${decimal.format(bytes / 1e9)} GB`;
  }
  return `${decimal.format(Math.max(bytes, 0) / 1e6)} MB`;
}

/** «15 min 05 s», «1 h 02 min», «45 s». */
export function formatDuration(totalSeconds: number): string {
  const seconds = Math.max(0, Math.round(totalSeconds));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = seconds % 60;
  if (hours > 0) {
    return `${String(hours)} h ${String(minutes).padStart(2, '0')} min`;
  }
  if (minutes > 0) {
    return `${String(minutes)} min ${String(rest).padStart(2, '0')} s`;
  }
  return `${String(rest)} s`;
}

const dateTime = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});

/** «5 de jan., 11:10», in São Paulo time (contract, §3). */
export function formatDateTime(iso: string): string {
  return dateTime.format(new Date(iso));
}
