import type { VideoRequest, VideoRequestStatus, VideoState } from '../../api/recordedCoursesContract';
import { formatDateTime } from './videoRules';

/** A request's status, as its chip reads it. */
export const statusLabels: Readonly<Record<VideoRequestStatus, string>> = {
  pending: 'Aguardando aprovação',
  approved: 'Aprovado',
  refused: 'Recusado',
  expired: 'Prazo vencido',
  uploaded: 'Enviado',
  cancelled: 'Cancelado',
};

/** The state of a request's video, once reserved. */
export const videoStateLabels: Readonly<Record<VideoState, string>> = {
  uploading: 'Envio em andamento',
  checking: 'Conferindo o vídeo',
  ready: 'Vídeo pronto',
  failed: 'Vídeo recusado na conferência',
};

/** The line under a request that says what comes next, or `null`. */
export function requestNote(request: VideoRequest): string | null {
  switch (request.status) {
    case 'pending':
      return 'A equipe vai aprovar ou recusar o pedido.';
    case 'approved':
      return request.expiresAt === null ? 'Envie o vídeo.' : `Envie o vídeo até ${formatDateTime(request.expiresAt)}.`;
    case 'refused':
      return request.reason === null ? 'Recusado sem motivo informado.' : `Motivo: ${request.reason}`;
    case 'expired':
      return 'O prazo de envio acabou. Faça um novo pedido, se quiser.';
    case 'uploaded':
      return request.videoState === 'ready' ? 'A aula já aparece no curso.' : null;
    case 'cancelled':
      return null;
  }
}

/** Whether the teacher may still cancel it (reading 12). */
export function canCancel(request: VideoRequest): boolean {
  return request.status === 'pending' || request.status === 'approved';
}
