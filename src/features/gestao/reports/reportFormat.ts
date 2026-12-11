import { formatDiaryDay, formatDiaryTime } from '../../diarios/api/diaryDates';

/** «07/12/2026 07:40», in Brasília time, as the diaries show dates (owner, 2026-12-11). */
export function formatReportInstant(instant: string): string {
  return `${formatDiaryDay(instant)} ${formatDiaryTime(instant)}`;
}

/** «1 denúncia», «3 denúncias». */
export function reportCount(count: number): string {
  return count === 1 ? '1 denúncia' : `${String(count)} denúncias`;
}

/** The toast after a suspension, with the account as its subject, so the words need no gender. */
export function suspendedMessage(nickname: string, duration: '7d' | '30d' | 'none', deleted: boolean): string {
  const how = duration === 'none' ? 'sem prazo' : `por ${duration === '7d' ? '7' : '30'} dias`;
  return `Conta de @${nickname} suspensa ${how}.${deleted ? ' Mensagem excluída.' : ''}`;
}
