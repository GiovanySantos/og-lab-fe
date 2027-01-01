import { formatDiaryInstant, formatDiaryTime } from '../diarios/api/diaryDates';
import {
  type AcademyUsage,
  type AcademyVideoSpace,
  type HealthEnvironment,
  type HealthRange,
  academyNeedsAttention,
  academyVideoNeedsAttention,
  committedPersonHours,
  healthEnvironments,
  healthRanges,
} from './api/dataContract';

const whole = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
const decimal = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
const percentFormat = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 2 });

/** «2.880». */
export function formatCount(value: number): string {
  return whole.format(value);
}

/** «0,71». */
export function formatDecimal(value: number): string {
  return decimal.format(value);
}

/** «99,31 %», or «—» when there is nothing to divide by. */
export function formatShare(part: number, total: number): string {
  return total === 0 ? '—' : `${percentFormat.format((part / total) * 100)} %`;
}

const bytesFormat = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });

/** «1,2 GB», «340 MB», «12 KB»: binary units, as Cloudflare counts the free tier's 10 GB. */
export function formatBytes(value: number): string {
  let size = value;
  let unit = 'B';
  for (const larger of ['KB', 'MB', 'GB', 'TB']) {
    if (size < 1024) {
      break;
    }
    size /= 1024;
    unit = larger;
  }
  return `${bytesFormat.format(size)} ${unit}`;
}

/** «42 ms», or «—» for a range with no request. */
export function formatMs(value: number | null): string {
  return value === null ? '—' : `${whole.format(value)} ms`;
}

/** «12/12/2026 15:00», in Brasília time, as the rest of the staff screens. */
export function formatDataInstant(instant: string): string {
  return formatDiaryInstant(instant);
}

/** «15:00», in Brasília time. */
export function formatDataTime(instant: string): string {
  return formatDiaryTime(instant);
}

/** The period's name on its button and in sentences. */
export const rangeLabels: Readonly<Record<HealthRange, { readonly short: string; readonly long: string }>> = {
  '1h': { short: '1 h', long: 'na última hora' },
  '24h': { short: '24 h', long: 'nas últimas 24 horas' },
  '7d': { short: '7 dias', long: 'nos últimos 7 dias' },
  '30d': { short: '30 dias', long: 'nos últimos 30 dias' },
};

/** The probe targets of `oglab-monitor` by name; an unknown one shows as sent. */
export function targetLabel(target: string): string {
  const labels: Readonly<Record<string, string>> = {
    'api-health': 'API',
    'site-prod': 'Site (prod)',
    'site-beta': 'Site (beta)',
  };
  return labels[target] ?? target;
}

const utcDay = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', day: '2-digit', month: '2-digit' });

/**
 * A bucket's name on a chart: «15:00» for buckets under 6 hours, «12/12 06:00» for 6-hour ones,
 * and «12/12» for a day, which starts at 00:00 UTC (the free plan's day), so it is named in UTC.
 */
export function bucketLabel(start: string, bucketMinutes: number): string {
  if (bucketMinutes >= 1440) {
    return utcDay.format(new Date(start));
  }
  const time = formatDataTime(start);
  return bucketMinutes >= 360 ? `${formatDataInstant(start).slice(0, 5)} ${time}` : time;
}

/**
 * Every bucket the period touches, oldest first, with the series' values where it had them and
 * `fill` elsewhere: a series lists only the buckets that had data (`contracts/data/v1/`,
 * «Fields»). The first bucket holds the period's start and the last one `generatedAt`.
 */
export function fullSeries<T extends { readonly start: string }>(
  series: readonly T[],
  generatedAt: string,
  periodMinutes: number,
  bucketMinutes: number,
  fill: (start: string) => T,
): readonly T[] {
  const bucketMs = bucketMinutes * 60_000;
  const end = Date.parse(generatedAt);
  const first = Math.floor((end - periodMinutes * 60_000) / bucketMs);
  const last = Math.floor(end / bucketMs);
  const byStart = new Map(series.map((bucket) => [Date.parse(bucket.start), bucket]));

  return Array.from({ length: last - first + 1 }, (_, index) => {
    const start = (first + index) * bucketMs;
    return byStart.get(start) ?? fill(new Date(start).toISOString());
  });
}

/** `?ambiente=` and `?periodo=`, so Back and a shared link keep them; production and 24 h by default. */
export function readEnvironment(value: string | null): HealthEnvironment {
  return healthEnvironments.find((option) => option === value) ?? 'prod';
}

export function readRange(value: string | null): HealthRange {
  return healthRanges.find((option) => option === value) ?? '24h';
}

const gigabytes = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
const dollars = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** «412 GB», «1.244 GB», «0,4 GB»: decimal gigabytes, as Realtime SFU counts its free 1,000 GB. */
export function formatGigabytes(bytes: number): string {
  return `${gigabytes.format(bytes / 1e9)} GB`;
}

/** «US$ 12,20». */
export function formatDollars(value: number): string {
  return `US$ ${dollars.format(value)}`;
}

/** «410,5 pessoas-hora», «1 pessoa-hora». */
export function formatPersonHours(value: number): string {
  return `${formatDecimal(value)} ${value === 1 ? 'pessoa-hora' : 'pessoas-hora'}`;
}

const monthNames = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
] as const;

/** «dezembro de 2026» from `2026-12`; a month off the calendar shows as sent. */
export function formatMonth(month: string): string {
  const name = monthNames[Number(month.slice(5, 7)) - 1];
  return name === undefined ? month : `${name} de ${month.slice(0, 4)}`;
}

/** What the cap means now: near it from 80 %, past it once used and scheduled pass it (a new class then needs a superadmin); nothing under 80 %. */
export function academyCapSentence(usage: AcademyUsage): string | null {
  if (committedPersonHours(usage) > usage.personHours.cap) {
    return 'Passou do teto: uma aula nova só entra com a liberação de um superadmin.';
  }
  return academyNeedsAttention(usage) ? 'Perto do teto do mês.' : null;
}

/** «Perto do teto dos vídeos.» from 80 % of the ceiling, «Espaço dos vídeos cheio.» once it is reached; nothing under 80 %. */
export function videoSpaceSentence(video: AcademyVideoSpace): string | null {
  if (video.usedBytes >= video.ceilingBytes) {
    return 'Espaço dos vídeos cheio: um vídeo novo só entra quando houver espaço.';
  }
  return academyVideoNeedsAttention(video) ? 'Perto do teto dos vídeos.' : null;
}
