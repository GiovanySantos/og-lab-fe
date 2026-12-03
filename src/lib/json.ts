export function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** A plain object with exactly these keys, in any order: a missing or extra key is off-contract. */
export function hasExactKeys(
  value: unknown,
  keys: readonly string[],
): value is Readonly<Record<string, unknown>> {
  if (!isRecord(value)) {
    return false;
  }

  const present = Object.keys(value);
  return present.length === keys.length && keys.every((key) => present.includes(key));
}
