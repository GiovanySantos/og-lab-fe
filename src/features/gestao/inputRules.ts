/**
 * The staff inputs' rules (`contracts/admin/v1/README.md`, «Requests»), checked before any
 * request so the person reads a pt-BR message instead of the backend's 400. The backend checks
 * them again.
 */

// Control and format characters (Cc, Cf), such as U+200B and U+202E, are refused in names.
const invisibleCharacter = /[\p{Cc}\p{Cf}]/u;

/** A name as the backend stores it: NFC, trimmed. */
export function normalizeName(value: string): string {
  return value.normalize('NFC').trim();
}

/** 1 to 64 UTF-16 code units (Zoom's `first_name`). */
export function displayNameError(value: string): string | undefined {
  const name = normalizeName(value);

  if (name === '') {
    return 'Informe o nome.';
  }
  if (name.length > 64) {
    return 'Use no máximo 64 caracteres.';
  }
  return invisibleCharacter.test(name) ? 'Tire do nome os caracteres invisíveis ou de controle.' : undefined;
}

/** 1 to 40 characters. */
export function roleNameError(value: string): string | undefined {
  const name = normalizeName(value);

  if (name === '') {
    return 'Informe o nome do cargo.';
  }
  if (Array.from(name).length > 40) {
    return 'Use no máximo 40 caracteres.';
  }
  return invisibleCharacter.test(name) ? 'Tire do nome os caracteres invisíveis ou de controle.' : undefined;
}

/** Trimmed and lower-cased, as the backend stores it. */
export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

const emailMissing = 'Informe o e-mail.';
const emailTooLong = 'Use no máximo 254 caracteres.';
const emailMalformed = 'Informe o e-mail no formato nome@exemplo.com.';

/** Every error an e-mail can show, for a field that keeps their room. */
export const emailMessages: readonly string[] = [emailMissing, emailTooLong, emailMalformed];

/** Text on both sides of exactly one `@`, at most 254 characters; the server decides the rest. */
export function emailError(value: string): string | undefined {
  const email = normalizeEmail(value);

  if (email === '') {
    return emailMissing;
  }
  if (email.length > 254) {
    return emailTooLong;
  }

  const [local = '', domain = '', ...rest] = email.split('@');
  return rest.length === 0 && local !== '' && domain !== '' ? undefined : emailMalformed;
}

/** 2 to 100 characters after trimming; empty means no search. */
export function searchError(value: string): string | undefined {
  // Code points, as the backend counts them.
  const length = Array.from(value.trim()).length;

  if (length === 1) {
    return 'Digite pelo menos 2 caracteres para buscar.';
  }
  return length > 100 ? 'Use no máximo 100 caracteres.' : undefined;
}

/** `?pagina=`: a whole number from 1 to 1000, else the first page. */
export function readPage(value: string | null): number {
  const page = value === null || !/^\d{1,4}$/.test(value) ? 1 : Number(value);
  return page >= 1 && page <= 1000 ? page : 1;
}

/** A text field's value from a submitted form. */
export function readText(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === 'string' ? value : '';
}

/** `?busca=`: a valid term, or no search at all. */
export function readSearch(value: string | null): string | null {
  const term = value?.trim() ?? '';
  return term === '' || searchError(term) !== undefined ? null : term;
}
