import { adminRefusal, noStaffAccessMessage } from '../api/adminErrors';
import { type ProblemFields, isBugRefusal, problemLayers, problemLimits, problemStatuses, problemTextLength } from './bugsContract';

export type ProblemFieldErrors = Partial<Record<'title' | 'area' | 'rootCause' | 'reach' | 'pullRequests', string>>;

/** Every error a short field can show: the room it keeps. */
export const titleMessages = ['Escreva o título do problema.', `O título pode ter até ${String(problemLimits.title)} caracteres.`] as const;
export const areaMessages = [`A área pode ter até ${String(problemLimits.area)} caracteres.`] as const;
export const pullRequestsMessages = [`Os PRs podem ter até ${String(problemLimits.pullRequests)} caracteres.`] as const;

function field(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === 'string' ? value : '';
}

function over(value: string, max: number): boolean {
  return problemTextLength(value) > max;
}

/**
 * A problem's fields from its form, and each field's error by the contract's limits; the
 * backend still checks them all, characters included. A form without a field keeps `base`'s.
 */
export function readProblemForm(form: FormData, base: ProblemFields): { readonly fields: ProblemFields; readonly errors: ProblemFieldErrors } {
  const pick = (name: keyof ProblemFields) => (form.has(name) ? field(form, name) : base[name]);
  const layer = problemLayers.find((option) => option === pick('layer')) ?? base.layer;
  const status = problemStatuses.find((option) => option === pick('status')) ?? base.status;
  const fields: ProblemFields = {
    title: pick('title').trim(),
    layer,
    area: pick('area').trim(),
    rootCause: pick('rootCause').trim(),
    reach: pick('reach').trim(),
    status,
    pullRequests: pick('pullRequests').trim(),
  };
  const errors: ProblemFieldErrors = {
    ...(fields.title === '' ? { title: titleMessages[0] } : over(fields.title, problemLimits.title) ? { title: titleMessages[1] } : {}),
    ...(over(fields.area, problemLimits.area) ? { area: areaMessages[0] } : {}),
    ...(over(fields.rootCause, problemLimits.rootCause) ? { rootCause: 'A causa de raiz passou do limite.' } : {}),
    ...(over(fields.reach, problemLimits.reach) ? { reach: 'Onde mais aparece passou do limite.' } : {}),
    ...(over(fields.pullRequests, problemLimits.pullRequests) ? { pullRequests: pullRequestsMessages[0] } : {}),
  };
  return { fields, errors };
}

/** A new problem's fields until an admin writes them: «Novo», nothing found yet. */
export const blankProblem: ProblemFields = {
  title: '',
  layer: 'front',
  area: '',
  rootCause: '',
  reach: '',
  status: 'new',
  pullRequests: '',
};

/** Every failure of a problem's write or a report's triage, in pt-BR: the room the alert keeps. */
export const bugWriteMessages = [
  'Este relato ou problema não existe mais. A lista foi atualizada.',
  noStaffAccessMessage,
  'Confira os campos: algum tem um caractere que não pode ser usado.',
  'Não foi possível salvar. Tente de novo em alguns segundos.',
] as const;

export function bugWriteMessage(error: unknown): string {
  if (isBugRefusal(error, 'notFound')) {
    return bugWriteMessages[0];
  }
  if (isBugRefusal(error, 'forbidden') || adminRefusal(error) === 'forbidden') {
    return bugWriteMessages[1];
  }
  if (isBugRefusal(error, 'invalidInput')) {
    return bugWriteMessages[2];
  }
  return bugWriteMessages[3];
}
