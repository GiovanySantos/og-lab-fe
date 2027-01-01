import { HttpError, isContractError } from '../../../lib/http';
import { adminRefusal, noStaffAccessMessage } from '../api/adminErrors';

/**
 * The answers of `contracts/academy/v1/` that the management screens tell apart, by status and
 * exact `error` string. The strings are never shown: each maps to a pt-BR text below.
 * `academyAdminErrors.test.ts` pins them to the fixtures.
 */
export const academyRefusals = {
  notFound: { status: 404, error: 'Not found.' },
  stale: { status: 409, error: 'The item changed since it was read.' },
  courseEmpty: { status: 409, error: 'A published course needs at least one lesson with a ready video.' },
  lastLesson: { status: 409, error: 'The last visible lesson of a published course cannot be removed.' },
  spaceFull: { status: 409, error: 'The video space is full.' },
  moduleFull: { status: 409, error: 'The module reached its lesson limit.' },
  requestClosed: { status: 409, error: 'The video request is no longer open.' },
  coverInvalid: { status: 422, error: 'The cover is not an accepted image.' },
  tooLarge: { status: 413, error: 'The upload is too large.' },
} as const;

export type AcademyRefusal = keyof typeof academyRefusals;

function isAcademyRefusal(name: string): name is AcademyRefusal {
  return Object.hasOwn(academyRefusals, name);
}

/** The refusal `error` is, or `null` for anything else. */
export function academyRefusal(error: unknown): AcademyRefusal | null {
  for (const [name, { status, error: text }] of Object.entries(academyRefusals)) {
    if (isAcademyRefusal(name) && isContractError(error, status, text)) {
      return name;
    }
  }
  return null;
}

const refusalMessages: Readonly<Record<AcademyRefusal, string>> = {
  notFound: 'Não encontramos este item. A lista foi atualizada.',
  stale: 'Alguém mudou este item enquanto você editava. Ele foi recarregado: confira e salve de novo.',
  courseEmpty: 'Para publicar, o curso precisa de ao menos uma aula com vídeo pronto.',
  lastLesson: 'Esta é a última aula visível de um curso publicado: despublique o curso antes.',
  spaceFull: 'O espaço de vídeo está cheio: aprovar este pedido passaria do limite.',
  moduleFull: 'O módulo já tem o máximo de aulas. Aumente o limite ou use outro módulo.',
  requestClosed: 'Este pedido já foi decidido ou cancelado. A lista foi atualizada.',
  coverInvalid: 'A capa precisa ser uma imagem JPEG, PNG ou WebP de até 4096 pixels por lado.',
  tooLarge: 'A capa pode ter até 5 MB.',
};

/** Every text `academyFailureMessage` can give, for an alert whose room is kept from the start. */
export const academyFailureMessages: readonly string[] = [
  ...Object.values(refusalMessages),
  noStaffAccessMessage,
  'Confira os dados e tente de novo.',
  'Muitas ações seguidas. Aguarde um minuto e tente de novo.',
  'Não foi possível concluir agora. Tente de novo em instantes.',
];

/** The pt-BR text for a failed management request; the server's text is never shown. */
export function academyFailureMessage(error: unknown): string {
  const refusal = academyRefusal(error);

  if (refusal !== null) {
    return refusalMessages[refusal];
  }
  if (adminRefusal(error) === 'forbidden') {
    return noStaffAccessMessage;
  }
  if (error instanceof HttpError && error.status === 400) {
    return 'Confira os dados e tente de novo.';
  }
  if (error instanceof HttpError && error.status === 429) {
    return 'Muitas ações seguidas. Aguarde um minuto e tente de novo.';
  }
  return 'Não foi possível concluir agora. Tente de novo em instantes.';
}
