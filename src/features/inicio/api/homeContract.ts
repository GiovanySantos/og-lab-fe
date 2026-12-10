import { HttpError, isContractError } from '../../../lib/http';
import { hasExactKeys } from '../../../lib/json';
import { invalidInputMessage } from '../../perfil/api/profileContract';

/** A notice of the board (`contracts/home/v1/`, «The model»): plain text, valid for 24 hours. */
export interface Notice {
  readonly id: string;
  readonly title: string;
  readonly text: string;
  readonly publishedAt: string;
  readonly expiresAt: string;
}

/** One published version of the community rules. */
export interface Rules {
  readonly version: number;
  readonly text: string;
  readonly publishedAt: string;
}

/** `rules` is `null` while no version was ever published; `accepted` is the reader's own. */
export interface RulesReading {
  readonly rules: Rules | null;
  readonly accepted: boolean;
}

export class HomeContractError extends Error {
  override readonly name = 'HomeContractError';
}

function isInstant(value: unknown): value is string {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value));
}

function parseNotice(value: unknown): Notice {
  if (!hasExactKeys(value, ['id', 'title', 'text', 'publishedAt', 'expiresAt'])) {
    throw new HomeContractError('A notice without exactly its five keys');
  }

  const { id, title, text, publishedAt, expiresAt } = value;

  if (typeof id !== 'string' || typeof title !== 'string' || typeof text !== 'string') {
    throw new HomeContractError('A notice whose id, title or text is not a string');
  }
  if (!isInstant(publishedAt) || !isInstant(expiresAt)) {
    throw new HomeContractError('A notice whose dates are not instants');
  }
  return { id, title, text, publishedAt, expiresAt };
}

/** `notices.default.json`, `notices.empty.json`: `{ "notices": [...] }`. */
export function parseNotices(data: unknown): readonly Notice[] {
  if (!hasExactKeys(data, ['notices']) || !Array.isArray(data['notices'])) {
    throw new HomeContractError('A notices body without exactly the list «notices»');
  }
  return data['notices'].map(parseNotice);
}

/** `notice.created.json`, `notice.default.json`: `{ "notice": … }`. */
export function parseNoticeBody(data: unknown): Notice {
  if (!hasExactKeys(data, ['notice'])) {
    throw new HomeContractError('A notice body without exactly the key «notice»');
  }
  return parseNotice(data['notice']);
}

function parseRules(value: unknown): Rules | null {
  if (value === null) {
    return null;
  }
  if (!hasExactKeys(value, ['version', 'text', 'publishedAt'])) {
    throw new HomeContractError('Rules without exactly their three keys');
  }

  const { version, text, publishedAt } = value;

  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    throw new HomeContractError('Rules whose version is not a positive integer');
  }
  if (typeof text !== 'string' || !isInstant(publishedAt)) {
    throw new HomeContractError('Rules whose text or date is off-contract');
  }
  return { version, text, publishedAt };
}

/** `rules.pending.json`, `rules.accepted.json`, `rules.none.json`, `rules.updated.json`. */
export function parseRulesReading(data: unknown): RulesReading {
  if (!hasExactKeys(data, ['rules', 'accepted']) || typeof data['accepted'] !== 'boolean') {
    throw new HomeContractError('A rules body without exactly «rules» and a boolean «accepted»');
  }

  const rules = parseRules(data['rules']);

  if (rules === null && data['accepted']) {
    throw new HomeContractError('Accepted rules that do not exist');
  }
  return { rules, accepted: data['accepted'] };
}

/** A 204 sends no body; anything else is off-contract. */
export function parseNoContent(data: unknown): null {
  if (data !== null) {
    throw new HomeContractError('A 204 with a body');
  }
  return null;
}

/**
 * The refusals of `contracts/home/v1/` that the screens tell apart, by status and exact
 * `error` string, never shown. `homeContract.test.ts` pins them to the fixtures.
 */
export const homeRefusals = {
  notFound: { status: 404, error: 'Not found.' },
  stale: { status: 409, error: 'The rules changed since they were read.' },
  forbidden: { status: 403, error: 'This request cannot change the home page.' },
} as const;

export type HomeRefusal = keyof typeof homeRefusals;

export function isHomeRefusal(error: unknown, refusal: HomeRefusal): boolean {
  const { status, error: text } = homeRefusals[refusal];
  return isContractError(error, status, text);
}

export const noticeGoneMessage = 'Este aviso já expirou ou foi excluído.';

/** The pt-BR text for a failed home write. The server's text is never shown. */
export function homeFailureMessage(error: unknown): string {
  if (isHomeRefusal(error, 'notFound')) {
    return noticeGoneMessage;
  }
  if (isHomeRefusal(error, 'forbidden')) {
    return 'Sua conta não pode fazer esta alteração.';
  }
  if (error instanceof HttpError && error.status === 400) {
    return invalidInputMessage;
  }
  if (error instanceof HttpError && error.status === 429) {
    return 'Muitas ações seguidas. Aguarde um minuto e tente de novo.';
  }
  return 'Não foi possível concluir agora. Tente de novo em instantes.';
}

export const noticeTitleMax = 80;
export const noticeTextMax = 500;
export const rulesTextMax = 10_000;

/** Code points after NFC and trimming, as og-lab-be counts them. */
export function textLength(value: string): number {
  return Array.from(value.normalize('NFC').trim()).length;
}

/** No control or format character, except a line feed where line breaks are allowed. */
function hasForbiddenCharacter(value: string, lineBreaks: boolean): boolean {
  const withoutBreaks = lineBreaks ? value.replaceAll('\n', '') : value;
  return /[\p{Cc}\p{Cf}]/u.test(withoutBreaks);
}

export function noticeTitleError(value: string): string | undefined {
  const length = textLength(value);

  if (length === 0) {
    return 'Escreva um título.';
  }
  if (length > noticeTitleMax) {
    return `O título pode ter até ${String(noticeTitleMax)} caracteres.`;
  }
  return hasForbiddenCharacter(value.trim(), false) ? 'O título tem um caractere que não pode ser usado.' : undefined;
}

export function noticeTextError(value: string): string | undefined {
  return longTextError(value, noticeTextMax);
}

export function rulesTextError(value: string): string | undefined {
  return longTextError(value, rulesTextMax);
}

function longTextError(value: string, max: number): string | undefined {
  const length = textLength(value);

  if (length === 0) {
    return 'Escreva o texto.';
  }
  if (length > max) {
    return `O texto pode ter até ${max.toLocaleString('pt-BR')} caracteres.`;
  }
  return hasForbiddenCharacter(value.replaceAll('\r\n', '\n').trim(), true)
    ? 'O texto tem um caractere que não pode ser usado.'
    : undefined;
}

/** What is sent: NFC, trimmed, line breaks as line feeds. */
export function cleanText(value: string): string {
  return value.replaceAll('\r\n', '\n').normalize('NFC').trim();
}
