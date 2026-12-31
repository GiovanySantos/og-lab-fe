import { hasExactKeys, isRecord } from '../../../lib/json';

/** A body outside `contracts/academy/v1/`. */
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

/** An object with exactly these keys: a missing or extra key is off-contract. */
export function readExact(value: unknown, path: string, keys: readonly string[]): Readonly<Record<string, unknown>> {
  if (!hasExactKeys(value, keys)) {
    fail(path, `an object with exactly ${keys.join(', ')}`);
  }
  return value;
}

export function readArray(value: unknown, path: string): readonly unknown[] {
  if (!Array.isArray(value)) {
    fail(path, 'an array');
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

/** A text that may be empty, as a description. */
export function readOptionalText(value: unknown, path: string): string {
  if (typeof value !== 'string') {
    fail(path, 'a string');
  }
  return value.trim();
}

export function readInteger(value: unknown, path: string, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
    fail(path, `an integer from ${String(min)} to ${String(max)}`);
  }
  return value;
}

/** A whole count, a length in seconds or a size in bytes. */
export function readCount(value: unknown, path: string): number {
  return readInteger(value, path, 0, Number.MAX_SAFE_INTEGER);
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

/** `null`, or what `read` accepts. */
export function readNullable<T>(value: unknown, path: string, read: (value: unknown, path: string) => T): T | null {
  return value === null ? null : read(value, path);
}

/** A list whose items each carry an id used once. */
export function readList<T extends { readonly id: string }>(
  value: unknown,
  path: string,
  parseItem: (item: unknown, itemPath: string) => T,
): readonly T[] {
  const seenIds = new Set<string>();

  return readArray(value, path).map((item, index) => {
    const itemPath = `${path}[${String(index)}]`;
    const parsed = parseItem(item, itemPath);

    if (seenIds.has(parsed.id)) {
      fail(`${itemPath}.id`, 'an id not used earlier in the list');
    }
    seenIds.add(parsed.id);
    return parsed;
  });
}
