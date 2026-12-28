import { HttpError } from '../../lib/httpErrors';
import { isVoiceRefusal, voiceFailureTexts } from './api/voiceContract';

/** A management failure in pt-BR; the server's text is never shown. */
export const manageFailureTexts = {
  forbidden: 'Sua conta não pode mais gerenciar os canais.',
  notFound: 'Esse canal ou grupo não existe mais. A lista foi atualizada.',
  rateLimited: voiceFailureTexts.rateLimited,
  unavailable: 'Não foi possível salvar agora. Tente de novo em instantes.',
} as const;

export function manageFailureMessage(error: unknown): string {
  if (isVoiceRefusal(error, 'forbidden')) {
    return manageFailureTexts.forbidden;
  }
  if (isVoiceRefusal(error, 'notFound')) {
    return manageFailureTexts.notFound;
  }
  if (error instanceof HttpError && error.status === 429) {
    return manageFailureTexts.rateLimited;
  }
  return manageFailureTexts.unavailable;
}
