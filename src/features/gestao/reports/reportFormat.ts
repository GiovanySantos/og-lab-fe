import { formatDiaryInstant } from '../../diarios/api/diaryDates';
import type { MessageReportEntry, PartnerReportEntry, ReportEntry } from './reportsContract';

/** «07/12/2026 07:40», in Brasília time, as the diaries show dates (owner, 2026-12-11). */
export function formatReportInstant(instant: string): string {
  return formatDiaryInstant(instant);
}

/** «1 denúncia», «3 denúncias». */
export function reportCount(count: number): string {
  return count === 1 ? '1 denúncia' : `${String(count)} denúncias`;
}

/** The toast after a suspension, with the account as its subject, so the words need no gender. */
export function suspendedMessage(nickname: string, duration: '7d' | '30d' | 'none', also: string | null): string {
  const how = duration === 'none' ? 'sem prazo' : `por ${duration === '7d' ? '7' : '30'} dias`;
  return `Conta de @${nickname} suspensa ${how}.${also === null ? '' : ` ${also}`}`;
}

/**
 * Where a reported message was sent: «Diário» and its title, «Discussão» and its forum and title,
 * «Sala» and the creator's space, or «Comunidade» and the tab.
 */
export function reportPlace(entry: MessageReportEntry): { readonly term: string; readonly name: string } {
  if (entry.source === 'room') {
    return { term: 'Sala', name: `Sala de ${entry.room.name}` };
  }
  if (entry.source === 'community') {
    return { term: 'Comunidade', name: `Comunidade › ${entry.tab.name}` };
  }
  return entry.source === 'diary'
    ? { term: 'Diário', name: entry.diary.title }
    : { term: 'Discussão', name: `${entry.discussion.forum.name} › ${entry.discussion.title}` };
}

/**
 * What «delete-message» does to the entry, in the queue's words: a diary's or a room's message is
 * deleted for good (readings chosen 18); a discussion's or a Comunidade tab's message is removed
 * by the moderation (readings chosen 20), and an opening message takes its discussion with it
 * (`contracts/diaries/v1/`, readings chosen 16).
 */
export function reportRemoval(entry: MessageReportEntry): {
  readonly action: string;
  readonly pending: string;
  readonly question: string;
  readonly consequence: string;
  readonly done: string;
  readonly alsoLabel: string;
  readonly alsoDone: string;
} {
  const author = `@${entry.author.nickname}`;

  if (entry.source === 'diary' || entry.source === 'room') {
    const where = entry.source === 'diary' ? `do diário «${entry.diary.title}»` : `da sala de ${entry.room.name}`;

    return {
      action: 'Excluir mensagem',
      pending: 'Excluindo…',
      question: 'Excluir mensagem?',
      consequence: `A mensagem de ${author} sai ${where} para sempre, e as denúncias dela são fechadas.`,
      done: 'Mensagem excluída.',
      alsoLabel: 'Excluir a mensagem também',
      alsoDone: 'Mensagem excluída.',
    };
  }
  if (entry.source === 'community') {
    return {
      action: 'Remover mensagem',
      pending: 'Removendo…',
      question: 'Remover mensagem?',
      consequence: `A mensagem de ${author} na aba «${entry.tab.name}» passa a aparecer como «Mensagem removida pela moderação.», e as denúncias dela são fechadas. A remoção fica registrada.`,
      done: 'Mensagem removida.',
      alsoLabel: 'Remover a mensagem também',
      alsoDone: 'Mensagem removida.',
    };
  }
  if (entry.isOpening) {
    return {
      action: 'Remover discussão',
      pending: 'Removendo…',
      question: 'Remover discussão?',
      consequence: `A mensagem abre a discussão «${entry.discussion.title}», de ${author}: a discussão inteira sai de «${entry.discussion.forum.name}» para todos, e as denúncias são fechadas. A remoção fica registrada.`,
      done: 'Discussão removida.',
      alsoLabel: 'Remover a discussão também',
      alsoDone: 'Discussão removida.',
    };
  }
  return {
    action: 'Remover mensagem',
    pending: 'Removendo…',
    question: 'Remover mensagem?',
    consequence: `A mensagem de ${author} na discussão «${entry.discussion.title}» passa a aparecer como «Mensagem removida pela moderação.», e as denúncias dela são fechadas. A remoção fica registrada.`,
    done: 'Mensagem removida.',
    alsoLabel: 'Remover a mensagem também',
    alsoDone: 'Mensagem removida.',
  };
}

/** Where a partner report comes from: «Parceiro · Empreendedores». */
export function partnerSource(entry: PartnerReportEntry): string {
  return `Parceiro · ${entry.partner.section.name}`;
}

/** The newest report of a partner space: its text leads the space's row in the lists. */
export function newestPartnerReport(entry: PartnerReportEntry): string {
  return entry.reports.at(-1)?.text ?? '';
}

/** The toast after «Ignorar»: what stays as it was. */
export function ignoredMessage(entry: MessageReportEntry | PartnerReportEntry): string {
  if (entry.source === 'partner') {
    return `Denúncias ignoradas. O espaço continua ${entry.partner.paused ? 'pausado' : 'no ar'}.`;
  }
  const where = { diary: 'no diário', discussion: 'na discussão', room: 'na sala', community: 'na aba' } as const;

  return `Denúncias ignoradas. A mensagem continua ${where[entry.source]}.`;
}

/**
 * A queue row's words: the text it leads with (the message's, «Foto» for a message that is only a
 * photo, or a partner space's newest report),
 * the line under it («@apelido · diário», «@apelido · fórum › discussão» or «nome · Parceiro ·
 * seção») and the instant it ends with (when the message was sent, or the newest report).
 */
export function reportSummary(entry: ReportEntry): { readonly text: string; readonly line: string; readonly at: string } {
  return entry.source === 'partner'
    ? { text: newestPartnerReport(entry), line: `${entry.partner.name} · ${partnerSource(entry)}`, at: entry.lastReportedAt }
    : { text: entry.text === '' && entry.image !== null ? 'Foto' : entry.text, line: `@${entry.author.nickname} · ${reportPlace(entry).name}`, at: entry.sentAt };
}

/** «Mensagem denunciada», or «Parceiro denunciado» for a reported partner space. */
export function reportTitle(entry: ReportEntry): string {
  return entry.source === 'partner' ? 'Parceiro denunciado' : 'Mensagem denunciada';
}
