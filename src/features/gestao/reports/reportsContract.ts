import { HttpError, isContractError } from '../../../lib/httpErrors';
import { hasExactKeys, isRecord } from '../../../lib/json';
import { DiariesContractError, type MessageImage, isInstant, parseMessageImage } from '../../diarios/api/diaryFields';

interface MessageReportBase {
  readonly messageId: string;
  readonly author: { readonly accountId: string; readonly nickname: string; readonly isAdmin: boolean };
  readonly text: string;
  /** The reported message's image, or `null`; always `null` for a room's (readings chosen 19). */
  readonly image: MessageImage | null;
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
 * A reported message in the admins' queue (`contracts/diaries/v1/`, «Report entry» and «Room
 * message entry»): its current text, where it was sent (a diary, a discussion and its forum, and
 * whether it opened that discussion, a creator's room, or a Comunidade tab), its author (with the account id the suspension names, and whether the author is
 * an admin, who cannot be suspended), and its open reports.
 */
export type MessageReportEntry = MessageReportBase &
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
    | {
        readonly source: 'room';
        /** The creator's space whose room the message was sent in: its id and published name. */
        readonly room: { readonly id: string; readonly name: string };
      }
    | {
        readonly source: 'community';
        /** The Comunidade tab the message was sent in: its id and name (readings chosen 20). */
        readonly tab: { readonly id: string; readonly name: string };
      }
  );

/** The partner space a partner report entry names, and whether the moderation has paused it now. */
export interface ReportedPartner {
  readonly id: string;
  readonly name: string;
  readonly section: { readonly id: string; readonly name: string };
  readonly paused: boolean;
}

/** One member's open report of a partner space: who, what they wrote and when. */
export interface PartnerReportItem {
  readonly reporter: string;
  readonly text: string;
  readonly reportedAt: string;
}

/**
 * A reported partner space in the admins' queue (`contracts/diaries/v1/`, «Partner report entry»,
 * readings chosen 17): the space, its owner's nickname, and its open reports with their texts,
 * oldest first. It has no message and no author: «Ignorar» and «Pausar espaço» resolve it.
 */
export interface PartnerReportEntry {
  readonly source: 'partner';
  readonly partner: ReportedPartner;
  readonly owner: { readonly nickname: string };
  readonly firstReportedAt: string;
  readonly lastReportedAt: string;
  readonly reports: readonly PartnerReportItem[];
}

/** An entry of the admins' queue: a reported message (of a diary, a discussion, a room or a Comunidade tab) or a reported partner space. */
export type ReportEntry = MessageReportEntry | PartnerReportEntry;

/** The id the queue's routes and the app's address name: the message's, or the partner space's. */
export function reportId(entry: ReportEntry): string {
  return entry.source === 'partner' ? entry.partner.id : entry.messageId;
}

/** How many members reported it. */
export function reportTotal(entry: ReportEntry): number {
  return entry.source === 'partner' ? entry.reports.length : entry.reporters.length;
}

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
  'image',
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

const roomEntryKeys = ['messageId', 'source', 'room', 'author', 'text', 'image', 'sentAt', 'firstReportedAt', 'lastReportedAt', 'reporters'] as const;

function parseNamed(value: unknown, what: string): { readonly id: string; readonly name: string } {
  if (!hasExactKeys(value, ['id', 'name']) || typeof value['id'] !== 'string' || typeof value['name'] !== 'string') {
    throw new DiariesContractError(`${what} is not exactly a string «id» and «name»`);
  }
  return { id: value['id'], name: value['name'] };
}

const communityEntryKeys = ['messageId', 'source', 'tab', 'author', 'text', 'image', 'sentAt', 'firstReportedAt', 'lastReportedAt', 'reporters'] as const;

const partnerEntryKeys = ['source', 'partner', 'owner', 'firstReportedAt', 'lastReportedAt', 'reports'] as const;

function parsePartner(value: unknown): ReportedPartner {
  if (
    !hasExactKeys(value, ['id', 'name', 'section', 'paused']) ||
    typeof value['id'] !== 'string' ||
    typeof value['name'] !== 'string' ||
    typeof value['paused'] !== 'boolean' ||
    !hasExactKeys(value['section'], ['id', 'name']) ||
    typeof value['section']['id'] !== 'string' ||
    typeof value['section']['name'] !== 'string'
  ) {
    throw new DiariesContractError('A partner report entry whose partner is not exactly «id», «name», «section» and «paused»');
  }
  return {
    id: value['id'],
    name: value['name'],
    section: { id: value['section']['id'], name: value['section']['name'] },
    paused: value['paused'],
  };
}

function parsePartnerReport(value: unknown): PartnerReportItem {
  if (
    !hasExactKeys(value, ['reporter', 'text', 'reportedAt']) ||
    typeof value['reporter'] !== 'string' ||
    typeof value['text'] !== 'string' ||
    !isInstant(value['reportedAt'])
  ) {
    throw new DiariesContractError('A partner report that is not exactly a «reporter», a «text» and a «reportedAt» instant');
  }
  return { reporter: value['reporter'], text: value['text'], reportedAt: value['reportedAt'] };
}

function parsePartnerEntry(value: unknown): PartnerReportEntry {
  if (!hasExactKeys(value, partnerEntryKeys)) {
    throw new DiariesContractError('A partner report entry without exactly its six keys');
  }

  const { partner, owner, firstReportedAt, lastReportedAt, reports } = value;

  if (!hasExactKeys(owner, ['nickname']) || typeof owner['nickname'] !== 'string') {
    throw new DiariesContractError('A partner report entry whose owner is not exactly a «nickname»');
  }
  if (!isInstant(firstReportedAt) || !isInstant(lastReportedAt)) {
    throw new DiariesContractError('A partner report entry whose dates are not instants');
  }
  if (!Array.isArray(reports) || reports.length === 0) {
    throw new DiariesContractError('A partner report entry whose reports are not a non-empty list');
  }
  return {
    source: 'partner',
    partner: parsePartner(partner),
    owner: { nickname: owner['nickname'] },
    firstReportedAt,
    lastReportedAt,
    reports: reports.map(parsePartnerReport),
  };
}

/** The keys every message entry shares, whatever its source. */
function parseMessageBase(value: Readonly<Record<string, unknown>>): MessageReportBase {
  const { messageId, author, text, sentAt, firstReportedAt, lastReportedAt, reporters } = value;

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

  return {
    messageId,
    author: { accountId: author['accountId'], nickname: author['nickname'], isAdmin: author['isAdmin'] },
    text,
    image: parseMessageImage(value['image'], 'A report entry'),
    sentAt,
    firstReportedAt,
    lastReportedAt,
    reporters: reporters.filter((reporter): reporter is string => typeof reporter === 'string'),
  };
}

function parseEntry(value: unknown): ReportEntry {
  if (isRecord(value) && value['source'] === 'partner') {
    return parsePartnerEntry(value);
  }
  if (isRecord(value) && value['source'] === 'room') {
    if (!hasExactKeys(value, roomEntryKeys)) {
      throw new DiariesContractError('A room message entry without exactly its ten keys');
    }
    return { ...parseMessageBase(value), source: 'room', room: parseNamed(value['room'], 'A room message entry whose room') };
  }
  if (isRecord(value) && value['source'] === 'community') {
    if (!hasExactKeys(value, communityEntryKeys)) {
      throw new DiariesContractError('A community message entry without exactly its ten keys');
    }
    return { ...parseMessageBase(value), source: 'community', tab: parseNamed(value['tab'], 'A community message entry whose tab') };
  }
  if (!hasExactKeys(value, entryKeys)) {
    throw new DiariesContractError('A report entry without exactly its twelve keys');
  }

  const base = parseMessageBase(value);
  const { source, diary, discussion, isOpening } = value;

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

/** «Pausar espaço»'s «Motivo» is one paragraph: `reasonError` counts a line break as a forbidden character, this says it plainly. */
export const reasonLineBreakMessage = 'Escreva o motivo num parágrafo só, sem quebra de linha.';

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
