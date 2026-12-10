/** The password rule of the whole app (owner, 2026-12-09; docs/specs/profile.md). */
export const minPasswordCodePoints = 8;

/** bcrypt's limit, after NFKC, as the backend counts it. */
export const maxPasswordBytes = 72;

/** The limit in plain words: 72 letters without accent fit, fewer with accents or emojis. */
export const passwordTooLongMessage =
  'Essa senha é longa demais. O limite é de 72 caracteres; letras com acento e emojis contam como mais de um.';

/** The rule as one short hint, for a field without the live checklist. */
export const passwordRuleHint =
  'Pelo menos 8 caracteres, com letra maiúscula, letra minúscula, número e caractere especial.';

export type PasswordCheckId = 'length' | 'uppercase' | 'lowercase' | 'number' | 'special';

export interface PasswordCheck {
  readonly id: PasswordCheckId;
  /** The checklist's line, as the profile shows it. */
  readonly label: string;
  /** The field's error when this part is the first one missing. */
  readonly error: string;
  readonly met: boolean;
}

const checkTexts: readonly { readonly id: PasswordCheckId; readonly label: string; readonly error: string }[] = [
  { id: 'length', label: '8 caracteres ou mais', error: 'A senha precisa ter pelo menos 8 caracteres.' },
  { id: 'uppercase', label: 'Uma letra maiúscula', error: 'A senha precisa ter uma letra maiúscula.' },
  { id: 'lowercase', label: 'Uma letra minúscula', error: 'A senha precisa ter uma letra minúscula.' },
  { id: 'number', label: 'Um número', error: 'A senha precisa ter um número.' },
  { id: 'special', label: 'Um caractere especial', error: 'A senha precisa ter um caractere especial, como ! ou #.' },
];

function meets(id: PasswordCheckId, normalized: string): boolean {
  switch (id) {
    case 'length':
      // Code points, as the rule counts them: an emoji of two UTF-16 units counts once.
      return Array.from(normalized).length >= minPasswordCodePoints;
    case 'uppercase':
      return /\p{Lu}/u.test(normalized);
    case 'lowercase':
      return /\p{Ll}/u.test(normalized);
    case 'number':
      return /\p{N}/u.test(normalized);
    case 'special':
      // Anything that is not a letter, a number or a space (owner, 2026-12-10).
      return /[^\p{L}\p{N}\p{White_Space}]/u.test(normalized);
  }
}

/** Every error `newPasswordError` can return: the room the new password's field keeps. */
export const newPasswordErrorMessages: readonly string[] = [...checkTexts.map((check) => check.error), passwordTooLongMessage];

/** Each part of the composition rule and whether `password` meets it, after NFKC. */
export function passwordChecks(password: string): readonly PasswordCheck[] {
  const normalized = password.normalize('NFKC');

  return checkTexts.map((check) => ({ ...check, met: meets(check.id, normalized) }));
}

/**
 * The password rule, checked before any request (docs/specs/profile.md, «The password rule»):
 * at least 8 Unicode code points with an uppercase letter, a lowercase letter, a number and a
 * special character, and at most 72 UTF-8 bytes, all after NFKC. The blocklist and the
 * account's own words are the backend's, which answers 422.
 */
export function newPasswordError(password: string): string | undefined {
  const missing = passwordChecks(password).find((check) => !check.met);

  if (missing !== undefined) {
    return missing.error;
  }
  // The limit counts bytes: a letter without accent is one, an accented letter two, an emoji four.
  if (new TextEncoder().encode(password.normalize('NFKC')).length > maxPasswordBytes) {
    return passwordTooLongMessage;
  }
  return undefined;
}
