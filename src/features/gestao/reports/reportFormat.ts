import { formatDiaryInstant } from '../../diarios/api/diaryDates';
import type { ReportEntry } from './reportsContract';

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

/** Where a reported message was sent: «Diário» and its title, or «Discussão» and its forum and title. */
export function reportPlace(entry: ReportEntry): { readonly term: string; readonly name: string } {
  return entry.source === 'diary'
    ? { term: 'Diário', name: entry.diary.title }
    : { term: 'Discussão', name: `${entry.discussion.forum.name} › ${entry.discussion.title}` };
}

/**
 * What «delete-message» does to the entry, in the queue's words: a diary message is deleted for
 * good; a discussion message is removed by the moderation, and an opening message takes its
 * discussion with it (`contracts/diaries/v1/`, readings chosen 16).
 */
export function reportRemoval(entry: ReportEntry): {
  readonly action: string;
  readonly pending: string;
  readonly question: string;
  readonly consequence: string;
  readonly done: string;
  readonly alsoLabel: string;
  readonly alsoDone: string;
} {
  const author = `@${entry.author.nickname}`;

  if (entry.source === 'diary') {
    return {
      action: 'Excluir mensagem',
      pending: 'Excluindo…',
      question: 'Excluir mensagem?',
      consequence: `A mensagem de ${author} sai do diário «${entry.diary.title}» para sempre, e as denúncias dela são fechadas.`,
      done: 'Mensagem excluída.',
      alsoLabel: 'Excluir a mensagem também',
      alsoDone: 'Mensagem excluída.',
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
