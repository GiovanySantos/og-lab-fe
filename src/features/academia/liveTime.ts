/**
 * The live classes' times as the entrance shows them, always in Brasília time
 * (`America/Sao_Paulo`), whatever the browser's zone: the contract sends UTC (`Z`).
 */
const timeZone = 'America/Sao_Paulo';

const partsFormat = new Intl.DateTimeFormat('pt-BR', {
  timeZone,
  weekday: 'short',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

interface WallClock {
  readonly weekday: string;
  readonly day: string;
  readonly month: string;
  readonly year: string;
  readonly hour: number;
  readonly minute: number;
}

function wallClock(instant: string | number): WallClock {
  const parts = partsFormat.formatToParts(new Date(instant));
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((candidate) => candidate.type === type)?.value ?? '';

  return {
    // «qui.» → «qui»
    weekday: part('weekday').replace('.', ''),
    day: part('day'),
    month: part('month'),
    year: part('year'),
    hour: Number(part('hour')),
    minute: Number(part('minute')),
  };
}

function hourLabel({ hour, minute }: WallClock): string {
  return minute === 0 ? `${String(hour)}h` : `${String(hour)}h${String(minute).padStart(2, '0')}`;
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** «19h», «19h30». */
export function formatHour(instant: string): string {
  return hourLabel(wallClock(instant));
}

/** The agenda's date block: «QUI» and «08». */
export function formatDateBlock(instant: string): { readonly weekday: string; readonly day: string } {
  const clock = wallClock(instant);

  return { weekday: clock.weekday.toUpperCase(), day: clock.day };
}

/** «Qui, 08/01 às 19h». */
export function formatDayAndHour(instant: string): string {
  const clock = wallClock(instant);

  return `${capitalize(clock.weekday)}, ${clock.day}/${clock.month} às ${hourLabel(clock)}`;
}

/** «1h», «1h30», «45 min». */
export function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;

  if (hours === 0) {
    return `${String(rest)} min`;
  }
  return rest === 0 ? `${String(hours)}h` : `${String(hours)}h${String(rest).padStart(2, '0')}`;
}

function calendarDay(instant: string | number): number {
  const clock = wallClock(instant);

  return Date.UTC(Number(clock.year), Number(clock.month) - 1, Number(clock.day)) / 86_400_000;
}

/** How far the class is, in Brasília calendar days: «é hoje», «é amanhã», «faltam 2 dias». */
export function formatDaysUntil(instant: string, now: number): string {
  const days = calendarDay(instant) - calendarDay(now);

  if (days <= 0) {
    return 'é hoje';
  }
  return days === 1 ? 'é amanhã' : `faltam ${String(days)} dias`;
}
