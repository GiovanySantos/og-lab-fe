import { HttpError, isContractError, postJson } from '../../../lib/http';
import { parseStartResponse } from '../../live/liveContract';
import { type RoomEntrance, entranceTimeoutMs } from '../../live/roomEntrance';
import { schedulePaths, scheduleRefusals } from './scheduleApi';

/**
 * The refusals of a start, by status and exact `error` string. Some share their `error` with the
 * schedule's writes but not their text: here the person who reads it is the class's teacher.
 */
const startRefusals = [
  {
    status: 409,
    error: 'The live class cannot start yet.',
    text: 'Ainda não dá para iniciar: a sala abre 15 minutos antes do horário.',
  },
  scheduleRefusals.busy,
  scheduleRefusals.meetingMissing,
  {
    ...scheduleRefusals.hostUnfit,
    text: 'Sua conta no Zoom está sem licença ou a reunião foi mudada lá. Fale com a equipe.',
  },
  {
    ...scheduleRefusals.hostUnknown,
    text: 'Sua conta não está mais no Zoom da OG Lab. Fale com a equipe.',
  },
  {
    ...scheduleRefusals.zoomUnavailable,
    text: 'O Zoom não respondeu e a sala não abriu. Tente de novo em instantes.',
  },
] as const;

const forbiddenMessage = 'Sua conta não pode iniciar esta aula. Fale com a equipe.';
const rateLimitedMessage = 'Muitas tentativas seguidas. Tente de novo mais tarde.';
const unavailableMessage = 'Não foi possível abrir a sala agora. Tente de novo em instantes.';

/** Every text a start can fail with, whose room the page keeps. */
export const startFailureMessages: readonly string[] = [
  ...startRefusals.map(({ text }) => text),
  forbiddenMessage,
  rateLimitedMessage,
  unavailableMessage,
];

/** The way into the room of the class's own teacher, as its host. Its refusal is the pt-BR text. */
export function startEntrance(classId: string): RoomEntrance<string> {
  return {
    request: async (signal) => ({
      start: await postJson(schedulePaths.start(classId), parseStartResponse, signal, entranceTimeoutMs),
    }),
    refusalOf,
    // Each one may come from a class that changed since the schedule was read.
    outdates: () => true,
  };
}

function refusalOf(error: Error): string {
  const refusal = startRefusals.find(({ status, error: text }) => isContractError(error, status, text));

  if (refusal !== undefined) {
    return refusal.text;
  }
  switch (error instanceof HttpError ? error.status : undefined) {
    case 403:
      return forbiddenMessage;
    case 429:
      return rateLimitedMessage;
    default:
      return unavailableMessage;
  }
}
