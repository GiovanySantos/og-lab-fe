const offsetPattern = /([+-])(\d{2}):(\d{2})$/;
const millisecondsPerMinute = 60_000;

// The server sends each class's local offset and "Z" is not accepted (owner,
// 2026-11-26). Formatting in UTC after shifting by that offset shows the
// wall-clock time the server sent, whatever the browser's time zone; how to
// label the zone is still open (requirements decision 15).
const wallClockFormat = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'UTC',
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** Formats an ISO 8601 date-time with a ±hh:mm offset as "12 nov · 19h00". */
export function formatLiveDate(startsAt: string): string {
  const instant = Date.parse(startsAt);
  const offset = offsetPattern.exec(startsAt);

  if (offset === null || Number.isNaN(instant)) {
    throw new RangeError(`Expected an ISO 8601 date-time with a ±hh:mm offset, got "${startsAt}"`);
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
