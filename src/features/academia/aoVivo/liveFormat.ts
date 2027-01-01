import type { LiveMonth, LivePreview } from './api/liveContract';

/*
 * The live classes' words and numbers in pt-BR, in the community's time zone: the times are
 * entered and shown in America/Sao_Paulo and sent as ISO instants (contract, «Format»).
 */

export const liveTimeZone = 'America/Sao_Paulo';

/** The plan's price of one person-hour above the free tier, in US$ (Realtime SFU, owner, 2026-12-31). */
export const dollarsPerPersonHour = 0.055;

/** The plan's exchange rate, R$ per US$. */
export const reaisPerDollar = 5.7;

const partsFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: liveTimeZone,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

interface WallClock {
  readonly year: number;
  readonly month: number;
  readonly day: number;
  readonly hour: number;
  readonly minute: number;
}

function wallClockOf(instant: number): WallClock {
  const parts = partsFormat.formatToParts(new Date(instant));
  const part = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((candidate) => candidate.type === type)?.value);

  return { year: part('year'), month: part('month'), day: part('day'), hour: part('hour'), minute: part('minute') };
}

const pad = (value: number) => String(value).padStart(2, '0');

/** The offset of São Paulo at `instant`, in minutes east of UTC (−180 today). */
function offsetAt(instant: number): number {
  const clock = wallClockOf(instant);
  const asUtc = Date.UTC(clock.year, clock.month - 1, clock.day, clock.hour, clock.minute);
  return Math.round((asUtc - Math.floor(instant / 60_000) * 60_000) / 60_000);
}

/** «-03:00» for −180 minutes. */
export function offsetText(minutes: number): string {
  const sign = minutes < 0 ? '-' : '+';
  const whole = Math.abs(minutes);
  return `${sign}${pad(Math.floor(whole / 60))}:${pad(whole % 60)}`;
}

/**
 * The instant of a São Paulo date (`YYYY-MM-DD`) and time (`HH:MM`), as an ISO 8601 string with
 * São Paulo's offset («2027-01-13T20:00:00-03:00»), or `null` for a date or time that is not one.
 */
export function saoPauloInstant(date: string, time: string): string | null {
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const timeMatch = /^(\d{2}):(\d{2})$/.exec(time);

  if (dateMatch === null || timeMatch === null) {
    return null;
  }

  const [year, month, day] = [Number(dateMatch[1]), Number(dateMatch[2]), Number(dateMatch[3])];
  const [hour, minute] = [Number(timeMatch[1]), Number(timeMatch[2])];
  const naive = Date.UTC(year, month - 1, day, hour, minute);
  const check = new Date(naive);

  if (check.getUTCDate() !== day || check.getUTCMonth() !== month - 1 || hour > 23 || minute > 59) {
    return null;
  }

  const offset = offsetAt(naive - offsetAt(naive) * 60_000);

  return `${date}T${time}:00${offsetText(offset)}`;
}

/** `YYYY-MM-DD` in São Paulo, `days` after `at`'s day. */
export function saoPauloDate(at: Date, days = 0): string {
  const clock = wallClockOf(at.getTime());
  const moved = new Date(Date.UTC(clock.year, clock.month - 1, clock.day + days, 12));
  return moved.toISOString().slice(0, 10);
}

/** `YYYY-MM` in São Paulo at `at`. */
export function saoPauloMonth(at: Date): string {
  return saoPauloDate(at).slice(0, 7);
}

/** The month `count` months after `month` (`YYYY-MM`). */
export function shiftMonth(month: string, count: number): string {
  const [year = 0, index = 1] = month.split('-').map(Number);
  const moved = new Date(Date.UTC(year, index - 1 + count, 1));
  return `${String(moved.getUTCFullYear())}-${pad(moved.getUTCMonth() + 1)}`;
}

const monthNameFormat = new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', month: 'long' });

/** «janeiro» for `2027-01`. */
export function monthName(month: string): string {
  const [year = 0, index = 1] = month.split('-').map(Number);
  return monthNameFormat.format(new Date(Date.UTC(year, index - 1, 15)));
}

const capitalized = (text: string) => `${text.charAt(0).toUpperCase()}${text.slice(1)}`;

const weekdayFormat = new Intl.DateTimeFormat('pt-BR', { timeZone: liveTimeZone, weekday: 'short' });
const dayFormat = new Intl.DateTimeFormat('pt-BR', { timeZone: liveTimeZone, day: '2-digit' });
const dateTimeFormat = new Intl.DateTimeFormat('pt-BR', {
  timeZone: liveTimeZone,
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** The agenda's date block: «QUI» and «08». */
export function weekdayAndDay(startsAt: string): { readonly weekday: string; readonly day: string } {
  const date = new Date(startsAt);
  return { weekday: weekdayFormat.format(date).replace('.', '').toUpperCase(), day: dayFormat.format(date) };
}

/** For screen readers and the notice: «quinta-feira, 8 de janeiro às 19:00». */
export function spokenStart(startsAt: string): string {
  return dateTimeFormat.format(new Date(startsAt));
}

/** «30 min», «1h», «1h30», «4h». */
export function durationText(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;

  if (hours === 0) {
    return `${String(rest)} min`;
  }
  return rest === 0 ? `${String(hours)}h` : `${String(hours)}h${pad(rest)}`;
}

const hoursFormat = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });

/** Person-hours in pt-BR: «41,5», «720». */
export function personHoursText(value: number): string {
  return hoursFormat.format(value);
}

/** A class's person-hours, `capacity × duration`, with at most one decimal. */
export function classPersonHours(capacity: number, durationMinutes: number): number {
  return Math.round((capacity * durationMinutes) / 6) / 10;
}

/** «Esta aula: até 30 × 1h30 = 45 pessoas-hora». */
export function estimateLine(capacity: number, durationMinutes: number): string {
  return `Esta aula: até ${String(capacity)} × ${durationText(durationMinutes)} = ${personHoursText(classPersonHours(capacity, durationMinutes))} pessoas-hora`;
}

/** Reais for `personHours` above the free tier, rounded to whole reais. */
export function overPrice(personHours: number): number {
  return Math.round(personHours * dollarsPerPersonHour * reaisPerDollar);
}

/** The month with the class, the sum the cap is compared with. */
export const monthTotal = (month: LiveMonth): number => Math.round((month.used + month.scheduled) * 10) / 10;

/**
 * The month line of the scheduling dialog, from `POST /academy/live/preview`, whose month
 * already counts the class: «Janeiro fica com 490 de 720 pessoas-hora. Cabe no plano grátis.»,
 * or, over the cap, how far over and what it would cost.
 */
export function monthLine(preview: LivePreview): string {
  const { month } = preview;
  const name = monthName(month.month);
  const total = monthTotal(month);

  if (preview.fits) {
    return `${capitalized(name)} fica com ${personHoursText(total)} de ${personHoursText(month.cap)} pessoas-hora. Cabe no plano grátis.`;
  }

  const before = Math.max(0, Math.round((total - preview.personHours) * 10) / 10);
  const over = Math.max(0, Math.round((total - month.cap) * 10) / 10);
  const price = overPrice(over);
  const cost = price < 1 ? 'menos de R$ 1' : `cerca de R$ ${String(price)}`;

  return `Com ${name} em ${personHoursText(before)} de ${personHoursText(month.cap)}, esta aula levaria o mês a ${personHoursText(total)}: ${personHoursText(over)} acima do plano grátis, ${cost}. Baixe as pessoas ou a duração, ou peça a liberação a um superadmin.`;
}

/** The share of the cap the month takes with the class, 0 to 100, for the bar. */
export function monthShare(month: LiveMonth): number {
  if (month.cap <= 0) {
    return 100;
  }
  return Math.min(100, Math.round((monthTotal(month) / month.cap) * 100));
}
