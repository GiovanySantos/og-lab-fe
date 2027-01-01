import { useQuery } from '@tanstack/react-query';

import { HttpError, getJson, isContractError, requestJson } from '../../../../lib/http';
import {
  type UploadReservation,
  type VideoInvalidReason,
  type VideoRequest,
  parseTeachingResponse,
  parseUploadCompleted,
  parseUploadReservation,
  parseVideoInvalid,
  parseVideoRequestResponse,
} from '../../api/recordedCoursesContract';

/** The teachers' routes of academy v1 (`contracts/academy/v1/README.md`, «Routes»). */
export const teachingPaths = {
  teaching: '/academy/teaching',
  videoRequests: '/academy/video-requests',
  videoRequest: (id: string) => `/academy/video-requests/${id}`,
  reserve: (id: string) => `/academy/video-requests/${id}/upload`,
  part: (videoId: string, part: number) => `/academy/uploads/${videoId}/parts/${String(part)}`,
  complete: (videoId: string) => `/academy/uploads/${videoId}/complete`,
  upload: (videoId: string) => `/academy/uploads/${videoId}`,
} as const;

export const teachingKeys = {
  teaching: ['academy', 'teaching'] as const,
};

export function useTeaching() {
  return useQuery({
    queryKey: teachingKeys.teaching,
    queryFn: ({ signal }) => getJson(teachingPaths.teaching, parseTeachingResponse, signal),
  });
}

export interface VideoRequestInput {
  readonly courseId: string;
  readonly moduleId: string;
  readonly title: string;
  readonly summary: string;
  readonly durationSeconds: number;
  readonly sizeBytes: number;
  /** Sent only while the term is not accepted (README, «Requests»). */
  readonly acceptTerm?: true;
}

export function createVideoRequest(input: VideoRequestInput, signal: AbortSignal): Promise<VideoRequest> {
  return requestJson('POST', teachingPaths.videoRequests, { body: input, parse: parseVideoRequestResponse, signal });
}

export function cancelVideoRequest(id: string, signal: AbortSignal): Promise<null> {
  return requestJson('DELETE', teachingPaths.videoRequest(id), { parse: () => null, signal });
}

export interface ReservationInput {
  readonly sizeBytes: number;
  readonly durationSeconds: number;
  readonly width: number;
  readonly height: number;
}

export function reserveUpload(requestId: string, input: ReservationInput, signal: AbortSignal): Promise<UploadReservation> {
  return requestJson('POST', teachingPaths.reserve(requestId), { body: input, parse: parseUploadReservation, signal });
}

/** A part may take a while on a slow link: 10 MiB at 1 Mbps is about 84 s. */
export const partTimeoutMs = 180_000;

export function sendPart(videoId: string, part: number, bytes: Blob, signal: AbortSignal): Promise<null> {
  return requestJson('PUT', teachingPaths.part(videoId, part), {
    body: bytes,
    parse: () => null,
    signal,
    timeoutMs: partTimeoutMs,
  });
}

/** Joining the parts and checking the MP4 reads the whole file on the server: give it time. */
export const completeTimeoutMs = 120_000;

export function completeUpload(videoId: string, signal: AbortSignal): Promise<{ readonly state: 'ready' }> {
  return requestJson('POST', teachingPaths.complete(videoId), {
    parse: parseUploadCompleted,
    signal,
    timeoutMs: completeTimeoutMs,
  });
}

export function abortUpload(videoId: string, signal: AbortSignal): Promise<null> {
  return requestJson('DELETE', teachingPaths.upload(videoId), { parse: () => null, signal });
}

/** The teachers' refusals, by status and exact `error` of their fixture (README, «Errors»). */
export const teachingRefusals = {
  forbidden: { status: 403, error: 'This request cannot use the academy.' },
  termRequired: { status: 409, error: 'The teaching term must be accepted first.' },
  spaceFull: { status: 409, error: 'The video space is full.' },
  moduleFull: { status: 409, error: 'The module reached its lesson limit.' },
  overLimits: { status: 422, error: "The video is over the academy's limits." },
  requestClosed: { status: 409, error: 'The video request is no longer open.' },
  requestExpired: { status: 409, error: 'The video request expired.' },
  durationMismatch: { status: 422, error: "The video's length differs from the approved one." },
  partsMissing: { status: 409, error: 'Some parts of the video were not sent.' },
  notFound: { status: 404, error: 'Not found.' },
} as const;

export type TeachingRefusal = keyof typeof teachingRefusals;

export function isTeachingRefusal(error: unknown, refusal: TeachingRefusal): boolean {
  const { status, error: message } = teachingRefusals[refusal];
  return isContractError(error, status, message);
}

/** The reason of a `video-invalid.json` refusal, or `null` for any other failure. */
export function videoInvalidReason(error: unknown): VideoInvalidReason | null {
  if (!(error instanceof HttpError) || error.status !== 422) {
    return null;
  }
  try {
    return parseVideoInvalid(error.body).reason;
  } catch {
    return null;
  }
}

const requestRefusalMessages: readonly (readonly [TeachingRefusal, string])[] = [
  ['spaceFull', 'O espaço de vídeos da Academia está cheio. Os envios voltam quando a equipe liberar mais espaço.'],
  ['moduleFull', 'Este módulo já tem o máximo de aulas. Escolha outro módulo.'],
  ['overLimits', 'Este vídeo passa dos limites da Academia.'],
  ['termRequired', 'Aceite o termo de cessão para fazer o primeiro pedido.'],
  ['forbidden', 'Só Mestres podem pedir aulas.'],
];

const requestFallback = 'Não foi possível enviar o pedido agora. Tente de novo em instantes.';

/** Every text `requestFailureMessage` can return. */
export const requestFailureMessages: readonly string[] = [...requestRefusalMessages.map(([, text]) => text), requestFallback];

/** The pt-BR text for a refused request; the server's text is never shown. */
export function requestFailureMessage(error: unknown): string {
  return requestRefusalMessages.find(([refusal]) => isTeachingRefusal(error, refusal))?.[1] ?? requestFallback;
}

const uploadRefusalMessages: readonly (readonly [TeachingRefusal, string])[] = [
  ['spaceFull', 'O espaço de vídeos da Academia encheu. O envio volta quando a equipe liberar mais espaço.'],
  ['overLimits', 'O vídeo convertido passou dos limites da Academia.'],
  ['requestClosed', 'Este pedido não está mais aberto para envio.'],
  ['requestExpired', 'O prazo deste pedido acabou. Faça um novo pedido.'],
  ['durationMismatch', 'A duração do vídeo não confere com a do pedido aprovado. Escolha o mesmo vídeo do pedido.'],
  ['partsMissing', 'Algumas partes do vídeo não chegaram. Continue o envio.'],
];

const uploadFallback = 'O envio parou. Confira sua conexão e continue de onde parou.';

/** Every text `uploadFailureMessage` can return. */
export const uploadFailureMessages: readonly string[] = [...uploadRefusalMessages.map(([, text]) => text), uploadFallback];

/** The pt-BR text for a refused reservation, part or completion; the server's text is never shown. */
export function uploadFailureMessage(error: unknown): string {
  return uploadRefusalMessages.find(([refusal]) => isTeachingRefusal(error, refusal))?.[1] ?? uploadFallback;
}
