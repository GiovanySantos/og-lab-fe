/**
 * The dialog's rules (docs/specs/live-class-scheduling.md), checked before any request so the
 * person reads a pt-BR message instead of the backend's 400, which checks them again.
 */

import type { ScheduledClass } from './scheduleContract';

const minuteMs = 60_000;
const dayMs = 24 * 60 * minuteMs;

/** The lengths a class may be given, in minutes. One from before may have another. */
export const classLengths: readonly number[] = [30, 45, 60, 90, 120, 150, 180];

const startMissing = 'Escolha a data e o horário.';
const startTooSoon = 'Escolha um horário a pelo menos 10 minutos de agora.';
const startTooLate = 'Escolha uma data nos próximos 180 dias.';

/** Every error the start can show, whose room the dialog keeps. */
export const startMessages: readonly string[] = [startMissing, startTooSoon, startTooLate];

/** Brasília's offset: Brazil has had no daylight saving time since 2019. */
const brasiliaOffset = '-03:00';

/** What the two fields hold, as `<input type="date">` and `<input type="time">` give it. */
export interface StartFields {
  readonly date: string;
  readonly time: string;
}

/** The wall clock of an instant the server sent: the schedule is always in Brasília's time (`contracts/academy/v1/`). */
export function startFieldsOf(startsAt: string): StartFields {
  return { date: startsAt.slice(0, 10), time: startsAt.slice(11, 16) };
}

/** Tomorrow at 19h in Brasília, where a new class's fields start. */
export function defaultStart(now: number): StartFields {
  const brasilia = new Date(now + dayMs - 3 * 60 * minuteMs);

  return { date: brasilia.toISOString().slice(0, 10), time: '19:00' };
}

/** The instant as the API takes it, to the minute, whatever the browser's own time zone. */
export function startsAtOf({ date, time }: StartFields): string {
  return `${date}T${time.slice(0, 5)}:00${brasiliaOffset}`;
}

export function startError(fields: StartFields, now: number): string | undefined {
  const start = Date.parse(startsAtOf(fields));

  if (fields.date === '' || fields.time === '' || Number.isNaN(start)) {
    return startMissing;
  }
  if (start < now + 10 * minuteMs) {
    return startTooSoon;
  }
  return start > now + 180 * dayMs ? startTooLate : undefined;
}

/** How long before the start the teacher may open the room; og-lab-be decides it again. */
const earlyOpeningMs = 15 * minuteMs;

/** When the teacher may open the room, with the offset the server sent. */
export function roomOpensAt(startsAt: string): string {
  const wallClock = Date.parse(`${startsAt.slice(0, 16)}:00Z`) - earlyOpeningMs;

  return `${new Date(wallClock).toISOString().slice(0, 19)}${startsAt.slice(-6)}`;
}

/** Past the instant, so a clock a little behind the server's still reads the change. */
const readMarginMs = 1_000;
/** How soon a schedule that has not changed at its time is read again. */
const lateReadMs = 30_000;

/**
 * How long until the schedule changes by itself, in milliseconds: a class starts and can be ended
 * instead of cancelled, or a running one reaches its planned end. `false` without one.
 */
export function nextScheduleRead(
  liveClasses: readonly Pick<ScheduledClass, 'durationMinutes' | 'startsAt' | 'status'>[],
  now: number,
): number | false {
  if (liveClasses.length === 0) {
    return false;
  }
  const next = Math.min(
    ...liveClasses.map(
      ({ durationMinutes, startsAt, status }) =>
        Date.parse(startsAt) + (status === 'live' ? durationMinutes * minuteMs : 0),
    ),
  );

  return next > now ? Math.min(next - now + readMarginMs, dayMs) : lateReadMs;
}

export function teacherName({ name }: { readonly name: string | null }): string {
  return name ?? 'Sem nome';
}

/** «45 min», «1 h», «1 h 30 min». */
export function lengthText(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;

  if (hours === 0) {
    return `${String(rest)} min`;
  }
  return rest === 0 ? `${String(hours)} h` : `${String(hours)} h ${String(rest)} min`;
}
