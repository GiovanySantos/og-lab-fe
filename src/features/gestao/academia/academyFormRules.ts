import type { VideoLimits } from '../../academia/api/recordedCoursesContract';

/*
 * The management forms' rules (`contracts/academy/v1/`, «Requests»), checked before a request so
 * the server's 400 is never the first word. Lengths count code points after NFC and trimming,
 * as the backend does.
 */

/** A field of the form, NFC and trimmed; `''` when missing. */
export function formText(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === 'string' ? value.normalize('NFC').trim() : '';
}

/** A select's value, `null` for its empty choice («Livre», «Sem professor»…). */
export function formChoice(form: FormData, name: string): string | null {
  const value = formText(form, name);
  return value === '' ? null : value;
}

export function codePoints(value: string): number {
  return Array.from(value).length;
}

// Cc but the line feed, and Cf: never accepted. The line feed alone where line breaks are allowed.
const forbiddenCharacters = /[\p{Cc}\p{Cf}]/u;
const forbiddenBesidesNewline = /[^\P{Cc}\n]|\p{Cf}/u;

/** A title of a track, course, module or lesson: 1 to 80 characters, one line. */
export function titleError(value: string): string | undefined {
  if (value === '') {
    return 'Dê um título.';
  }
  if (codePoints(value) > 80) {
    return 'Até 80 caracteres.';
  }
  return forbiddenCharacters.test(value) ? 'Use só texto, em uma linha.' : undefined;
}

/** A text that may be empty, of at most `max` characters, in one line unless `lines`. */
export function optionalTextError(value: string, max: number, lines = false): string | undefined {
  if (codePoints(value) > max) {
    return `Até ${String(max)} caracteres.`;
  }
  return (lines ? forbiddenBesidesNewline : forbiddenCharacters).test(value) ? 'Use só texto.' : undefined;
}

const mebibyte = 1_048_576;

export const limitBounds = {
  minutes: { min: 1, max: 120 },
  megabytes: { min: 10, max: 1536 },
  lessons: { min: 1, max: 30 },
} as const;

function wholeNumber(value: string): number | null {
  return /^\d{1,6}$/.test(value) ? Number(value) : null;
}

export interface LimitErrors {
  readonly minutes?: string;
  readonly megabytes?: string;
  readonly lessons?: string;
}

function boundError(value: number | null, bounds: { readonly min: number; readonly max: number }): string | undefined {
  return value === null || value < bounds.min || value > bounds.max
    ? `Um número inteiro de ${bounds.min.toLocaleString('pt-BR')} a ${bounds.max.toLocaleString('pt-BR')}.`
    : undefined;
}

/**
 * The limits the form holds, in the contract's units: minutes to seconds, megabytes (MiB, as
 * the contract's 700 MiB) to bytes, or each field's error.
 */
export function readLimitsForm(form: FormData): { readonly limits: VideoLimits } | { readonly errors: LimitErrors } {
  const minutes = wholeNumber(formText(form, 'minutes'));
  const megabytes = wholeNumber(formText(form, 'megabytes'));
  const lessons = wholeNumber(formText(form, 'lessons'));
  const found = {
    minutes: boundError(minutes, limitBounds.minutes),
    megabytes: boundError(megabytes, limitBounds.megabytes),
    lessons: boundError(lessons, limitBounds.lessons),
  };
  const errors: LimitErrors = Object.fromEntries(Object.entries(found).filter(([, error]) => error !== undefined));

  if (minutes === null || megabytes === null || lessons === null || Object.keys(errors).length > 0) {
    return { errors };
  }
  return { limits: { maxDurationSeconds: minutes * 60, maxSizeBytes: megabytes * mebibyte, maxVideosPerModule: lessons } };
}

/** The limits as the form shows them: whole minutes and megabytes. */
export function limitsFormValues(limits: VideoLimits): { readonly minutes: string; readonly megabytes: string; readonly lessons: string } {
  return {
    minutes: String(Math.round(limits.maxDurationSeconds / 60)),
    megabytes: String(Math.round(limits.maxSizeBytes / mebibyte)),
    lessons: String(limits.maxVideosPerModule),
  };
}
