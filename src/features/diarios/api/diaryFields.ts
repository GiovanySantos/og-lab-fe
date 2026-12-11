import { hasExactKeys } from '../../../lib/json';

/*
 * The field checks shared by the members' and the public shapes of `contracts/diaries/v1/`, with
 * no request code, so the public pages load them without the members' client.
 */

export class DiariesContractError extends Error {
  override readonly name = 'DiariesContractError';
}

export function isInstant(value: unknown): value is string {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value));
}

export function parseAuthor(value: unknown, what: string): { readonly nickname: string } {
  if (!hasExactKeys(value, ['nickname']) || typeof value['nickname'] !== 'string') {
    throw new DiariesContractError(`${what} without exactly a string «nickname»`);
  }
  return { nickname: value['nickname'] };
}

export function parseStrains(value: unknown): readonly string[] {
  if (!Array.isArray(value) || value.length === 0 || !value.every((strain) => typeof strain === 'string')) {
    throw new DiariesContractError('A diary whose strains are not a non-empty list of strings');
  }
  return value.filter((strain): strain is string => typeof strain === 'string');
}

/** An opaque page cursor: `null` on the last page, else 1 to 200 characters. */
export function isCursor(value: unknown): value is string | null {
  return value === null || (typeof value === 'string' && value.length > 0 && value.length <= 200);
}
