import { isContractError } from '../../../lib/httpErrors';
import { type Audience, coverColors, isLibraryId, libraryErrors, libraryLimits, type TextDetails } from '../api/libraryContract';

export interface DetailsErrors {
  readonly title?: string;
  readonly author?: string;
  readonly topic?: string;
  readonly description?: string;
  readonly audience?: string;
}

const length = (value: string) => Array.from(value.normalize('NFC').trim()).length;

function field(form: FormData, name: string): string {
  const value = form.get(name);

  return typeof value === 'string' ? value.normalize('NFC').trim() : '';
}

/** Most roles an audience names (contract, «Requests»). */
export const audienceRoleLimit = 50;

/**
 * Who may read, as the form's «Quem pode ler» holds it, or why it cannot be sent. A form
 * without that choice (its options did not load) keeps `fallback`.
 */
export function readAudience(form: FormData, fallback: Audience): { readonly audience: Audience } | { readonly error: string } {
  const choice = form.get('audience');

  if (choice === null) {
    return { audience: fallback };
  }
  if (choice !== 'chosen') {
    return { audience: null };
  }

  const minLevelId = field(form, 'minLevelId');
  const minPlanId = field(form, 'minPlanId');
  const levelAndPlan = form.get('byLevel') === null || minLevelId === '' || minPlanId === '' ? null : { minLevelId, minPlanId };
  const roleIds = [...new Set(form.getAll('roleIds').filter(isLibraryId))];

  if (levelAndPlan === null && roleIds.length === 0) {
    return { error: 'Escolha um nível e um plano, ou ao menos um cargo.' };
  }
  if (roleIds.length > audienceRoleLimit) {
    return { error: `Escolha até ${String(audienceRoleLimit)} cargos.` };
  }
  return { audience: { levelAndPlan, roleIds } };
}

/** The details the form holds, or the errors that keep it from being sent (contract, «Requests»). */
export function readDetailsForm(form: FormData, fallback: Audience): { readonly details: TextDetails } | { readonly errors: DetailsErrors } {
  const title = field(form, 'title');
  const author = field(form, 'author');
  const topic = field(form, 'topic');
  const description = field(form, 'description');
  const cover = coverColors.find((color) => color === form.get('cover')) ?? 'verde';
  const errors: DetailsErrors = {
    ...(title === '' ? { title: 'Dê um título ao texto.' } : length(title) > libraryLimits.textTitle ? { title: `Até ${String(libraryLimits.textTitle)} caracteres.` } : {}),
    ...(length(author) > libraryLimits.author ? { author: `Até ${String(libraryLimits.author)} caracteres.` } : {}),
    ...(length(topic) > libraryLimits.topic ? { topic: `Até ${String(libraryLimits.topic)} caracteres.` } : {}),
    ...(length(description) > libraryLimits.description ? { description: `Até ${String(libraryLimits.description)} caracteres.` } : {}),
  };
  const read = readAudience(form, fallback);

  if ('error' in read) {
    return { errors: { ...errors, audience: read.error } };
  }

  return Object.keys(errors).length > 0 ? { errors } : { details: { title, author, topic, description, cover, audience: read.audience } };
}

/**
 * Why a new text was not created, in pt-BR (the server's text is never shown): `nickname` when
 * the account has no nickname yet, which the page answers with a link to the profile.
 */
export function createTextFailure(error: unknown): string {
  if (isContractError(error, 409, libraryErrors.nicknameRequired)) {
    return 'nickname';
  }
  if (isContractError(error, 403, libraryErrors.forbidden)) {
    return 'Você não pode criar textos na Biblioteca.';
  }
  return 'Não foi possível criar o texto. Tente de novo.';
}
