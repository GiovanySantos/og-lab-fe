import { isRecord } from '../../../lib/json';

/** Reads an unknown JSON body field by field; whatever does not fit throws, naming its path. */
export class ContractError extends Error {
  override readonly name = 'ContractError';
}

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

export function fail(path: string, expected: string): never {
  throw new ContractError(`${path}: expected ${expected}`);
}

export function readRecord(value: unknown, path: string): Readonly<Record<string, unknown>> {
  if (!isRecord(value)) {
    fail(path, 'an object');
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

export function readInteger(value: unknown, path: string, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
    fail(path, `an integer from ${String(min)} to ${String(max)}`);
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

export function readBoolean(value: unknown, path: string): boolean {
  if (typeof value !== 'boolean') {
    fail(path, 'a boolean');
  }
  return value;
}

/** A text that may be empty, such as a description. */
export function readOptionalText(value: unknown, path: string): string {
  if (typeof value !== 'string') {
    fail(path, 'a string');
  }
  return value.trim();
}

const isoDateTimeWithOffset =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?[+-]\d{2}:\d{2}$/;

/**
 * A class's local time with its ±hh:mm offset. UTC "Z" is rejected (owner, 2026-11-26), so the
 * screen never shows a UTC time as local.
 */
export function readLocalDateTime(value: unknown, path: string): string {
  const dateTime = readString(value, path);

  if (!isExistingDateTime(dateTime)) {
    fail(path, 'an existing ISO 8601 date-time with a ±hh:mm offset');
  }
  return dateTime;
}

/** Rejects well-formed but impossible values such as 30 Feb or 24:00. */
function isExistingDateTime(value: string): boolean {
  const match = isoDateTimeWithOffset.exec(value);

  if (match === null || Number.isNaN(Date.parse(value))) {
    return false;
  }

  const [, year, month, day, hour, minute, second = '00'] = match;
  // Date.UTC rolls an impossible field over (30 Feb becomes 2 Mar), so the
  // round trip no longer matches the wall-clock date and time that were sent.
  const wallClock = new Date(
    Date.UTC(
      Number(year),
      Number(month) - 1,
      Number(day),
      Number(hour),
      Number(minute),
      Number(second),
    ),
  );

  return (
    !Number.isNaN(wallClock.getTime()) &&
    wallClock.toISOString().slice(0, 16) === value.slice(0, 16)
  );
}

export function readNullable<T>(value: unknown, path: string, read: (value: unknown, path: string) => T): T | null {
  return value === null ? null : read(value, path);
}
