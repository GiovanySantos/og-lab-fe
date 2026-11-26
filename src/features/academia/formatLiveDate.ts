const offsetPattern = /(?:Z|([+-])(\d{2}):(\d{2}))$/;
const millisecondsPerMinute = 60_000;

// Formatting in UTC after shifting by the offset shows the wall-clock time the
// server sent, whatever the browser's time zone (requirements decision 15 is open).
const wallClockFormat = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'UTC',
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** Formats an ISO 8601 date-time with offset as "12 nov · 19h00". */
export function formatLiveDate(startsAt: string): string {
  const instant = Date.parse(startsAt);
  const offset = offsetPattern.exec(startsAt);

  if (offset === null || Number.isNaN(instant)) {
    throw new RangeError(`Expected an ISO 8601 date-time with offset, got "${startsAt}"`);
  }

  const [, sign, hours = '0', minutes = '0'] = offset;
  const offsetMinutes = (sign === '-' ? -1 : 1) * (Number(hours) * 60 + Number(minutes));
  const parts = wallClockFormat.formatToParts(
    new Date(instant + offsetMinutes * millisecondsPerMinute),
  );
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((candidate) => candidate.type === type)?.value ?? '';

  return `${part('day')} ${part('month').replace('.', '')} · ${part('hour')}h${part('minute')}`;
}
