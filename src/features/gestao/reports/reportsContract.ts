import { HttpError, isContractError } from '../../../lib/httpErrors';
import { hasExactKeys } from '../../../lib/json';
import { DiariesContractError, isInstant } from '../../diarios/api/diaryFields';

interface ReportEntryBase {
  readonly messageId: string;
  readonly author: { readonly accountId: string; readonly nickname: string; readonly isAdmin: boolean };
  readonly text: string;
  readonly sentAt: string;
  readonly firstReportedAt: string;
  readonly lastReportedAt: string;
  /** The reporters' nicknames. */
  readonly reporters: readonly string[];
}

/** The discussion a reported message belongs to, with its forum. */
export interface ReportedDiscussion {
  readonly id: string;
  readonly title: string;
  readonly forum: { readonly id: string; readonly name: string };
}

/**
 * A reported message in the admins' queue (`contracts/diaries/v1/`, «Report entry»): its current
 * text, where it was sent (a diary, or a discussion and its forum, and whether it opened that
 * discussion), its author (with the account id the suspension names, and whether the author is
 * an admin, who cannot be suspended), and its open reports.
 */
export type ReportEntry = ReportEntryBase &
  (
    | {
        readonly source: 'diary';
        readonly diary: { readonly id: string; readonly title: string };
        readonly discussion: null;
        readonly isOpening: false;
      }
    | {
        readonly source: 'discussion';
        readonly diary: null;
        readonly discussion: ReportedDiscussion;
        readonly isOpening: boolean;
      }
  );

/** «7 dias», «30 dias» or «Sem prazo» (`banned`). */
export type SuspensionDuration = '7d' | '30d' | 'none';

const entryKeys = [
  'messageId',
  'source',
  'diary',
  'discussion',
  'isOpening',
  'author',
  'text',
  'sentAt',
  'firstReportedAt',
  'lastReportedAt',
  'reporters',
] as const;

function parseDiary(value: unknown): { readonly id: string; readonly title: string } {
  if (!hasExactKeys(value, ['id', 'title']) || typeof value['id'] !== 'string' || typeof value['title'] !== 'string') {
    throw new DiariesContractError('A report entry whose diary is not exactly a string «id» and «title»');
  }
  return { id: value['id'], title: value['title'] };
}

function parseDiscussion(value: unknown): ReportedDiscussion {
  if (
    !hasExactKeys(value, ['id', 'title', 'forum']) ||
    typeof value['id'] !== 'string' ||
    typeof value['title'] !== 'string' ||
    !hasExactKeys(value['forum'], ['id', 'name']) ||
    typeof value['forum']['id'] !== 'string' ||
    typeof value['forum']['name'] !== 'string'
  ) {
    throw new DiariesContractError('A report entry whose discussion is not exactly «id», «title» and «forum»');
  }
  return { id: value['id'], title: value['title'], forum: { id: value['forum']['id'], name: value['forum']['name'] } };
}

function parseEntry(value: unknown): ReportEntry {
  if (!hasExactKeys(value, entryKeys)) {
    throw new DiariesContractError('A report entry without exactly its eleven keys');
  }

  const { messageId, source, diary, discussion, isOpening, author, text, sentAt, firstReportedAt, lastReportedAt, reporters } =
    value;

  if (typeof messageId !== 'string' || typeof text !== 'string') {
    throw new DiariesContractError('A report entry whose message id or text is not a string');
  }
  if (
    !hasExactKeys(author, ['accountId', 'nickname', 'isAdmin']) ||
    typeof author['accountId'] !== 'string' ||
    typeof author['nickname'] !== 'string' ||
    typeof author['isAdmin'] !== 'boolean'
  ) {
    throw new DiariesContractError('A report entry whose author is not exactly «accountId», «nickname» and «isAdmin»');
  }
  if (!isInstant(sentAt) || !isInstant(firstReportedAt) || !isInstant(lastReportedAt)) {
    throw new DiariesContractError('A report entry whose dates are not instants');
  }
  if (!Array.isArray(reporters) || reporters.length === 0 || !reporters.every((reporter) => typeof reporter === 'string')) {
    throw new DiariesContractError('A report entry whose reporters are not a non-empty list of nicknames');
  }

  const base: ReportEntryBase = {
    messageId,
    author: { accountId: author['accountId'], nickname: author['nickname'], isAdmin: author['isAdmin'] },
    text,
    sentAt,
    firstReportedAt,
    lastReportedAt,
    reporters: reporters.filter((reporter): reporter is string => typeof reporter === 'string'),
  };

  if (source === 'diary' && discussion === null && isOpening === false) {
    return { ...base, source, diary: parseDiary(diary), discussion: null, isOpening };
  }
  if (source === 'discussion' && diary === null && typeof isOpening === 'boolean') {
    return { ...base, source, diary: null, discussion: parseDiscussion(discussion), isOpening };
  }
  throw new DiariesContractError('A report entry whose source does not match its diary, discussion and «isOpening»');
}

/** `reports.default.json`, `reports.empty.json`. */
export function parseReports(data: unknown): readonly ReportEntry[] {
  if (!hasExactKeys(data, ['reports']) || !Array.isArray(data['reports'])) {
    throw new DiariesContractError('A reports body without exactly the list «reports»');
  }
  return data['reports'].map(parseEntry);
}

/** A 204 sends no body. */
export function parseNoContent(data: unknown): null {
  if (data !== null) {
    throw new DiariesContractError('A 204 with a body');
  }
  return null;
}

/** The refusals the queue tells apart, by status and exact `error`; `reportsContract.test.ts` pins them. */
export const reportRefusals = {
  forbidden: { status: 403, error: 'This request cannot use diaries.' },
  notFound: { status: 404, error: 'Not found.' },
  self: { status: 409, error: 'This action cannot target the signed-in account.' },
  targetIsAdmin: { status: 409, error: 'This action cannot target another admin account.' },
} as const;

export type ReportRefusal = keyof typeof reportRefusals;

export function isReportRefusal(error: unknown, refusal: ReportRefusal): boolean {
  const { status, error: text } = reportRefusals[refusal];
  return isContractError(error, status, text);
}

/** The «Motivo» of a suspension: 1 to 500 characters after NFC and trimming. */
export const reasonMax = 500;

/** Every error `reasonError` can return: the room the field keeps. */
export const reasonMessages = [
  'Escreva o motivo.',
  `O motivo pode ter até ${String(reasonMax)} caracteres.`,
  'O motivo tem um caractere que não pode ser usado.',
] as const;

export function reasonError(value: string): string | undefined {
  const clean = value.normalize('NFC').trim();
  const length = Array.from(clean).length;

  if (length === 0) {
    return reasonMessages[0];
  }
  if (length > reasonMax) {
    return reasonMessages[1];
  }
  return /[\p{Cc}\p{Cf}]/u.test(clean) ? reasonMessages[2] : undefined;
}

/** Already gone: another admin resolved it, or its author or the diary's owner deleted it. */
export const reportGoneMessage = 'Esta denúncia já foi resolvida ou a mensagem foi apagada. A lista foi atualizada.';

/** Every text `reportFailureMessage` can return: the room a dialog's request alert keeps. */
export const reportFailureMessages = [
  reportGoneMessage,
  'Sua conta não tem acesso à gestão.',
  'Você não pode suspender a sua própria conta.',
  'Não é possível suspender outra conta de admin.',
  'A suspensão não foi aceita. Confira o motivo.',
  'Muitas ações seguidas. Aguarde um minuto e tente de novo.',
  'Não foi possível concluir agora. Tente de novo em instantes.',
] as const;

/** The pt-BR text for a failed action on a report; the server's text is never shown. */
export function reportFailureMessage(error: unknown): string {
  if (isReportRefusal(error, 'notFound')) {
    return reportFailureMessages[0];
  }
  if (isReportRefusal(error, 'forbidden')) {
    return reportFailureMessages[1];
  }
  if (isReportRefusal(error, 'self')) {
    return reportFailureMessages[2];
  }
  if (isReportRefusal(error, 'targetIsAdmin')) {
    return reportFailureMessages[3];
  }
  if (error instanceof HttpError && error.status === 400) {
    return reportFailureMessages[4];
  }
  if (error instanceof HttpError && error.status === 429) {
    return reportFailureMessages[5];
  }
  return reportFailureMessages[6];
}
