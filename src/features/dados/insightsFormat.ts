import {
  type ContentKind,
  type InsightRange,
  type JoinWindow,
  type JourneyStep,
  insightDays,
  insightRanges,
} from './api/insightsContract';
import { formatCount, formatDecimal } from './dataFormat';

/** The period's name on its button and in sentences. */
export const insightRangeLabels: Readonly<Record<InsightRange, { readonly short: string; readonly long: string }>> = {
  '7d': { short: '7 dias', long: 'nos últimos 7 dias' },
  '30d': { short: '30 dias', long: 'nos últimos 30 dias' },
  '90d': { short: '90 dias', long: 'nos últimos 90 dias' },
};

/** `?periodo=`, so Back and a shared link keep it; 30 days by default. */
export function readInsightRange(value: string | null): InsightRange {
  return insightRanges.find((option) => option === value) ?? '30d';
}

/** A count of people that may be hidden: «menos de 5» for a group of fewer than five. */
export function formatGroup(value: number | null): string {
  return value === null ? 'menos de 5' : formatCount(value);
}

/** «5,5 h». */
export function formatHours(value: number): string {
  return `${formatDecimal(value)} h`;
}

/** «@aninha», or «sem @apelido». */
export function formatNickname(value: string | null): string {
  return value === null ? 'sem @apelido' : `@${value}`;
}

export const journeyStepLabels: Readonly<Record<JourneyStep, string>> = {
  'signed-in': 'Primeiro login',
  'accepted-rules': 'Aceitou as regras',
  nickname: 'Definiu o @apelido',
  'read-diary': 'Leu um diário',
  'pinned-diary': 'Fixou um diário',
  'wrote-message': 'Escreveu uma mensagem',
  'created-diary': 'Criou o próprio diário',
  'joined-live-class': 'Entrou numa aula ao vivo',
  'returned-week-two': 'Voltou na 2ª semana',
};

/** What each kind of content is called; the ones still to come say so. */
export const contentKindLabels: Readonly<Record<ContentKind, string>> = {
  diary: 'Diários',
  live_class: 'Aulas ao vivo',
  lesson: 'Aulas gravadas',
  pdf: 'PDFs',
  post: 'Posts',
};

/** When an account first came into a class, against its start. */
export const joinWindowLabels: Readonly<Record<JoinWindow, string>> = {
  before: 'Antes do início',
  'first-5': 'Nos 5 primeiros minutos',
  'to-15': 'De 5 a 15 minutos',
  'to-30': 'De 15 a 30 minutos',
  later: 'Depois de 30 minutos',
};

const endReasonLabels: Readonly<Record<string, string>> = {
  logout: 'Saiu',
  expired: 'Expirou',
  deactivated: 'Conta desativada',
  password_reset: 'Senha redefinida',
  password_changed: 'Senha trocada',
  replaced: 'Outro login no lugar',
  reuse_detected: 'Reuso de token detectado',
};

/** Why sessions ended; an unknown reason shows as sent. */
export function endReasonLabel(reason: string): string {
  return endReasonLabels[reason] ?? reason;
}

const staffActionLabels: Readonly<Record<string, string>> = {
  account_created: 'Contas criadas',
  account_renamed: 'Nomes alterados',
  account_deactivated: 'Contas desativadas',
  account_reactivated: 'Contas reativadas',
  password_reset: 'Senhas redefinidas',
  account_roles_changed: 'Cargos de pessoas alterados',
  role_created: 'Cargos criados',
  role_renamed: 'Cargos renomeados',
  role_deleted: 'Cargos excluídos',
  live_class_roles_changed: 'Cargos de aulas alterados',
};

/** The team's audit actions; an unknown one shows as sent. */
export function staffActionLabel(action: string): string {
  return staffActionLabels[action] ?? action;
}

/** Monday first, as `weekday` 1 to 7 counts (ISO). */
export const weekdayLabels = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'] as const;

/** «Qui 21h» for ISO weekday 4 at 21:00; a weekday off the list shows as its number. */
export function weekdayHour(weekday: number, hour: number): string {
  return `${weekdayLabels[weekday - 1] ?? String(weekday)} ${String(hour)}h`;
}

const saoPauloDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' });

/** Every day of the period in America/Sao_Paulo, `YYYY-MM-DD`, oldest first, ending on `generatedAt`'s. */
export function periodDays(generatedAt: string, range: InsightRange): readonly string[] {
  const end = Date.parse(generatedAt);
  return Array.from({ length: insightDays[range] }, (_, index) =>
    saoPauloDay.format(new Date(end - (insightDays[range] - 1 - index) * 86_400_000)),
  );
}

/** «12/12» from `2026-12-12`. */
export function dayLabel(day: string): string {
  return `${day.slice(8, 10)}/${day.slice(5, 7)}`;
}

/** «35 %», a whole percent as the server sends it. */
export function formatPercent(value: number): string {
  return `${formatCount(value)} %`;
}

/** The quarters of a lesson's video, by the furthest point reached, in the order `stops` lists them. */
export const stopQuarterLabels: readonly string[] = ['antes de 25 %', 'de 25 a 50 %', 'de 50 a 75 %', 'com 75 % ou mais'];
