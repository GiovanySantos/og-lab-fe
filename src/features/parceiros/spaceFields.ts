import { type PartnerTextField, partnerLimits, partnerTextError, partnerTextMessages } from './api/partnersContract';

/*
 * The checks of «Meu espaço»'s fields that `partnersContract.ts` does not hold as one function:
 * the tags line, a coupon's last day, and each text field's messages for the room it keeps.
 */

/** Every message `partnerTextError` can give `field`: the room the field keeps. */
export function textMessages(field: PartnerTextField): readonly string[] {
  const { min, max } = partnerLimits[field];
  return [partnerTextMessages.empty, partnerTextMessages.short(min), partnerTextMessages.long(max), partnerTextMessages.character];
}

export const dayMessage = 'Use uma data válida ou deixe em branco.';

const dayPattern = /^\d{4}-\d{2}-\d{2}$/;

/** An optional last day, as the date field gives it (`YYYY-MM-DD`), or `''`. */
export function dayError(value: string): string | undefined {
  const day = value.trim();

  if (day === '') {
    return undefined;
  }
  return dayPattern.test(day) && new Date(`${day}T00:00:00.000Z`).toISOString().startsWith(day) ? undefined : dayMessage;
}

const clean = (value: string) => value.normalize('NFC').trim();

/** The tags as one line, «a, b», split into the list the contract sends. */
export function splitTags(value: string): string[] {
  return value
    .split(',')
    .map(clean)
    .filter((tag) => tag !== '');
}

export const tagMessages = [
  `Use até ${String(partnerLimits.tags)} etiquetas, separadas por vírgula.`,
  `Cada etiqueta precisa ter de ${String(partnerLimits.tag.min)} a ${String(partnerLimits.tag.max)} caracteres.`,
  'Uma etiqueta se repete.',
  partnerTextMessages.character,
] as const;

/** Why the tags line cannot be sent, or `undefined`. */
export function tagsError(value: string): string | undefined {
  const tags = splitTags(value);

  if (tags.length > partnerLimits.tags) {
    return tagMessages[0];
  }

  const errors = tags.map((tag) => partnerTextError('tag', tag));

  if (errors.includes(partnerTextMessages.character)) {
    return tagMessages[3];
  }
  if (errors.some((error) => error !== undefined)) {
    return tagMessages[1];
  }
  return new Set(tags.map((tag) => tag.toLocaleLowerCase('pt-BR'))).size === tags.length ? undefined : tagMessages[2];
}
