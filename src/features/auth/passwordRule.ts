/** NIST SP 800-63B-4 §3.1.1.2 with the password as the only factor (owner, 2026-11-30). */
export const minPasswordCodePoints = 15;

/** bcrypt's limit, after NFKC, as the backend counts it. */
export const maxPasswordBytes = 72;

/**
 * The length part of the password rule, checked before any request (spec «Password rule»): at
 * least 15 Unicode code points and at most 72 UTF-8 bytes after NFKC. No composition rule. The
 * blocklist and the account's own words are the backend's, which answers 422.
 */
export function newPasswordError(password: string): string | undefined {
  const normalized = password.normalize('NFKC');

  // Code points, as the rule counts them: an emoji of two UTF-16 units counts once.
  if (Array.from(normalized).length < minPasswordCodePoints) {
    return 'A senha precisa ter pelo menos 15 caracteres.';
  }
  if (new TextEncoder().encode(normalized).length > maxPasswordBytes) {
    return 'Essa senha é longa demais.';
  }
  return undefined;
}
