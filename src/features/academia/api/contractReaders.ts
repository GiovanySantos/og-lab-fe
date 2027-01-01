import { hasExactKeys, isRecord } from '../../../lib/json';

/** The readers the Academia's contracts share: each throws `ContractError` naming the path. */

/** A body outside `contracts/academy/v1/` or `contracts/academy-live/v1/`. */
export class ContractError extends Error {
  override readonly name = 'ContractError';
}

export function fail(path: string, expected: string): never {
  throw new ContractError(`${path}: expected ${expected}`);
}

export function readRecord(value: unknown, path: string): Readonly<Record<string, unknown>> {
  if (!isRecord(value)) {
    fail(path, 'an object');
  }
  return value;
}

export function readArray(value: unknown, path: string, max: number = Number.MAX_SAFE_INTEGER): readonly unknown[] {
  if (!Array.isArray(value) || value.length > max) {
    fail(path, `an array of at most ${String(max)} items`);
  }
  return value;
}

export function readString(value: unknown, path: string): string {
  if (typeof value !== 'string' || value.length === 0) {
    fail(path, 'a non-empty string');
  }
  return value;
}

/** A display text such as a title: trimmed, and never blank. */
export function readText(value: unknown, path: string): string {
  const text = typeof value === 'string' ? value.trim() : '';

  if (text.length === 0) {
    fail(path, 'a non-blank string');
  }
  return text;
}

export function readInteger(value: unknown, path: string, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
    fail(path, `an integer from ${String(min)} to ${String(max)}`);
  }
  return value;
}

export function readBoolean(value: unknown, path: string): boolean {
  if (typeof value !== 'boolean') {
    fail(path, 'a boolean');
  }
  return value;
}

export function readOneOf<T extends string>(value: unknown, options: readonly T[], path: string): T {
  const match = options.find((option) => option === value);

  if (match === undefined) {
    fail(path, `one of ${options.join(', ')}`);
  }
  return match;
}

/** `null`, or what `read` accepts; `undefined` (a missing field) is refused. */
export function readNullable<T>(value: unknown, path: string, read: (value: unknown, path: string) => T): T | null {
  return value === null ? null : read(value, path);
}

const utcDateTime = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/;

/** An existing instant in ISO 8601 UTC (`Z`): a 30 February or a 24:00 is refused. */
export function readUtcDateTime(value: unknown, path: string): string {
  const text = typeof value === 'string' ? value : '';
  const time = Date.parse(text);

  if (!utcDateTime.test(text) || Number.isNaN(time) || new Date(time).toISOString().slice(0, 19) !== text.slice(0, 19)) {
    fail(path, 'an existing ISO 8601 date-time in UTC (Z)');
  }
  return text;
}

/** A nickname as the app shows it after «@». */
export function readNickname(value: unknown, path: string): { readonly nickname: string } {
  const person = readRecord(value, path);

  return { nickname: readString(person['nickname'], `${path}.nickname`) };
}

/** Each item through `parseItem`, refusing an id used earlier in the list. */
export function readUniqueList<T extends { readonly id: string }>(
  value: unknown,
  path: string,
  parseItem: (item: unknown, itemPath: string) => T,
  max?: number,
): readonly T[] {
  const seenIds = new Set<string>();

  return readArray(value, path, max).map((item, index) => {
    const itemPath = `${path}[${String(index)}]`;
    const parsed = parseItem(item, itemPath);

    if (seenIds.has(parsed.id)) {
      fail(`${itemPath}.id`, 'an id not used earlier in the list');
    }
    seenIds.add(parsed.id);
    return parsed;
  });
}

/** An object with exactly these keys: a missing or extra key is off-contract. */
export function readExact(value: unknown, path: string, keys: readonly string[]): Readonly<Record<string, unknown>> {
  if (!hasExactKeys(value, keys)) {
    fail(path, `an object with exactly ${keys.join(', ')}`);
  }
  return value;
}

/** A text that may be empty, as a description. */
export function readOptionalText(value: unknown, path: string): string {
  if (typeof value !== 'string') {
    fail(path, 'a string');
  }
  return value.trim();
}

/** A whole count, a length in seconds or a size in bytes. */
export function readCount(value: unknown, path: string): number {
  return readInteger(value, path, 0, Number.MAX_SAFE_INTEGER);
}

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function readUuid(value: unknown, path: string): string {
  if (typeof value !== 'string' || !uuidPattern.test(value)) {
    fail(path, 'a UUID in lower case');
  }
  return value;
}

const instantPattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

/** An ISO 8601 instant in UTC with milliseconds that names a real moment. */
export function readInstant(value: unknown, path: string): string {
  if (typeof value !== 'string' || !instantPattern.test(value) || Number.isNaN(Date.parse(value)) || new Date(value).toISOString() !== value) {
    fail(path, 'an ISO 8601 instant in UTC with milliseconds');
  }
  return value;
}

