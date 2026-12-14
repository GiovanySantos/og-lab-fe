import { type QueryClient, useQuery } from '@tanstack/react-query';

import { HttpError, isContractError, requestJson } from '../../../lib/http';
import { adminKeys } from '../../gestao/api/adminApi';
import { parseNoContent } from '../../gestao/courses/coursesContract';
import { academyKeys } from '../api/academyQueries';
import { type Schedule, type ScheduledClass, parseSchedule, parseScheduledClassBody } from './scheduleContract';
import { nextScheduleRead } from './scheduleRules';

const schedulePath = '/academy/live-class-schedule';

export const schedulePaths = {
  schedule: schedulePath,
  liveClass: (id: string) => `${schedulePath}/${encodeURIComponent(id)}`,
  start: (id: string) => `${schedulePath}/${encodeURIComponent(id)}/start`,
  end: (id: string) => `${schedulePath}/${encodeURIComponent(id)}/end`,
} as const;

export const scheduleKey = [...academyKeys.all, 'live-class-schedule'] as const;

/** Zoom is asked while the person waits, so a write may take longer than the app's other requests. */
const zoomTimeoutMs = 25_000;

/** The schedule, read again when a class starts or reaches its end: what may be done with it changes then. */
export function useSchedule() {
  return useQuery({
    queryKey: scheduleKey,
    queryFn: ({ signal }) => requestJson('GET', schedulePath, { parse: parseSchedule, signal }),
    refetchInterval: ({ state }) => nextScheduleRead(state.data?.liveClasses ?? [], Date.now()),
  });
}

export interface ClassDraft {
  readonly title: string;
  readonly startsAt: string;
  readonly durationMinutes: number;
}

/** Whose class it is: only an admin says it, and always does. */
export interface NamedTeacher {
  readonly hostId: string;
  readonly zoomEmail: string;
}

/** Writes are never cancelled from the screen: once sent, their answer always lands. */
function writeSignal(): AbortSignal {
  return new AbortController().signal;
}

export const scheduleApi = {
  create: (draft: ClassDraft, teacher: NamedTeacher | undefined): Promise<ScheduledClass> =>
    requestJson('POST', schedulePath, {
      body: { ...draft, ...teacher },
      parse: parseScheduledClassBody,
      signal: writeSignal(),
      timeoutMs: zoomTimeoutMs,
    }),
  update: (id: string, draft: ClassDraft, expectedVersion: number): Promise<ScheduledClass> =>
    requestJson('PATCH', schedulePaths.liveClass(id), {
      body: { ...draft, expectedVersion },
      parse: parseScheduledClassBody,
      signal: writeSignal(),
      timeoutMs: zoomTimeoutMs,
    }),
  cancel: (id: string): Promise<null> =>
    requestJson('DELETE', schedulePaths.liveClass(id), {
      parse: parseNoContent,
      signal: writeSignal(),
      timeoutMs: zoomTimeoutMs,
    }),
  /** Ends a running class for everyone. While Zoom does not confirm it the class stays, to be ended again. */
  end: (id: string): Promise<null> =>
    requestJson('POST', schedulePaths.end(id), {
      parse: parseNoContent,
      signal: writeSignal(),
      timeoutMs: zoomTimeoutMs,
    }),
};

/** The schedule, the members' list and «Gestão»'s are read again: each shows the same classes. */
export function refreshLiveClasses(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: scheduleKey });
  void queryClient.invalidateQueries({ queryKey: academyKeys.liveClasses() });
  void queryClient.invalidateQueries({ queryKey: adminKeys.liveClasses() });
}

/** A class the server answered with takes its place in the schedule, which goes by the start. */
export function storeScheduledClass(queryClient: QueryClient, saved: ScheduledClass): void {
  queryClient.setQueryData<Schedule>(scheduleKey, (data) =>
    data === undefined
      ? data
      : {
          ...data,
          liveClasses: [...data.liveClasses.filter(({ id }) => id !== saved.id), saved].sort(
            (a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt),
          ),
        },
  );
  refreshLiveClasses(queryClient);
}

export function dropScheduledClass(queryClient: QueryClient, id: string): void {
  queryClient.setQueryData<Schedule>(scheduleKey, (data) =>
    data === undefined ? data : { ...data, liveClasses: data.liveClasses.filter((item) => item.id !== id) },
  );
  refreshLiveClasses(queryClient);
}

/**
 * The refusals of `contracts/academy/v1/` the screen tells apart, by status and exact `error`
 * string, each with its pt-BR text. `scheduleApi.test.ts` pins them to the fixtures.
 */
export const scheduleRefusals = {
  hostBusy: {
    status: 409,
    error: 'The teacher already has a live class at that time.',
    text: 'O professor já tem uma aula nesse horário.',
  },
  hostUnknown: {
    status: 409,
    error: 'The e-mail is not a user of the Zoom account.',
    text: 'Este e-mail não é um usuário da conta Zoom da OG Lab.',
  },
  hostUnfit: {
    status: 409,
    error: "The teacher's Zoom user cannot hold this live class.",
    text: 'No Zoom, o professor está sem licença ou com uma configuração travada. Fale com a equipe.',
  },
  zoomEmailTaken: {
    status: 409,
    error: 'The Zoom e-mail belongs to another teacher.',
    text: 'Este e-mail do Zoom já é de outro professor.',
  },
  zoomEmailInUse: {
    status: 409,
    error: 'The Zoom e-mail cannot change while the teacher has a live class that has not ended.',
    text: 'O professor tem aula marcada com outro e-mail do Zoom. Espere a aula terminar ou cancele.',
  },
  stale: {
    status: 409,
    error: 'The live class changed since it was read.',
    text: 'Alguém mudou esta aula enquanto você editava. Feche, confira e edite de novo.',
  },
  started: {
    status: 409,
    error: 'The live class has started or is about to start.',
    text: 'A aula já começou ou está para começar: não dá mais para mudar.',
  },
  notStarted: {
    status: 409,
    error: 'The live class has not started yet.',
    text: 'A aula ainda não começou. Para tirá-la da agenda, cancele.',
  },
  busy: {
    status: 409,
    error: 'The live class is being changed by someone else.',
    text: 'Alguém está mudando esta aula agora. Tente de novo em instantes.',
  },
  meetingMissing: {
    status: 409,
    error: "The live class's meeting no longer exists at Zoom.",
    text: 'A reunião desta aula não existe mais no Zoom. Cancele a aula e agende outra.',
  },
  zoomUnavailable: {
    status: 503,
    error: 'Zoom is temporarily unavailable.',
    text: 'O Zoom não respondeu. Nada mudou na agenda. Tente de novo em instantes.',
  },
} as const;

const goneMessage = 'Esta aula não existe mais. A lista foi atualizada.';
const forbiddenMessage = 'Sua conta não pode mais agendar aulas.';
const invalidMessage = 'Confira os dados e o horário e tente de novo.';
const rateLimitedMessage = 'Muitas mudanças seguidas na agenda. Tente de novo mais tarde.';
const unavailableMessage = 'Não foi possível concluir agora. Tente de novo em instantes.';
/** The answer never came, so the write may have gone through. */
const unknownMessage = 'A resposta não chegou. Confira na agenda se a mudança foi feita.';

/** Every text a write can fail with, whose room the dialogs keep (design-system.md, «Layout stability»). */
export const scheduleFailureMessages: readonly string[] = [
  ...Object.values(scheduleRefusals).map(({ text }) => text),
  goneMessage,
  forbiddenMessage,
  invalidMessage,
  rateLimitedMessage,
  unavailableMessage,
  unknownMessage,
];

export function isGone(error: unknown): boolean {
  return error instanceof HttpError && error.status === 404;
}

/** The pt-BR text for a failed write; the server's own text is never shown. */
export function scheduleFailureMessage(error: unknown): string {
  const refusal = Object.values(scheduleRefusals).find(({ status, error: text }) => isContractError(error, status, text));

  if (refusal !== undefined) {
    return refusal.text;
  }
  if (!(error instanceof HttpError)) {
    return unknownMessage;
  }
  if (isGone(error)) {
    return goneMessage;
  }
  return (
    new Map([
      [400, invalidMessage],
      [403, forbiddenMessage],
      [429, rateLimitedMessage],
    ]).get(error.status) ?? unavailableMessage
  );
}
