/** NIST SP 800-63B-4 §3.1.1.2 with the password as the only factor (owner, 2026-11-30). */
export const minPasswordCodePoints = 15;

/** bcrypt's limit, after NFKC, as the backend counts it. */
export const maxPasswordBytes = 72;

/** The limit in plain words: 72 letters without accent fit, fewer with accents or emojis. */
export const passwordTooLongMessage =
  'Essa senha é longa demais. O limite é de 72 caracteres; letras com acento e emojis contam como mais de um.';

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
  // The limit counts bytes: a letter without accent is one, an accented letter two, an emoji four.
  if (new TextEncoder().encode(normalized).length > maxPasswordBytes) {
    return passwordTooLongMessage;
  }
  return undefined;
}
