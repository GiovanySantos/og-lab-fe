/*
 * Dates and query strings of the diaries' screens, with no request code, so the public pages and
 * «Gestão» › Denúncias share them without loading the members' client.
 */

const dayFormat = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

const timeFormat = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** «08/12/2026», always the full date in Brasília time, never «hoje» or a weekday (owner, 2026-12-11). */
export function formatDiaryDay(instant: string): string {
  return dayFormat.format(new Date(instant));
}

/** «11:02», in Brasília time. */
export function formatDiaryTime(instant: string): string {
  return timeFormat.format(new Date(instant));
}

/** «08/12/2026 11:02», the day and the time in Brasília time. */
export function formatDiaryInstant(instant: string): string {
  return `${formatDiaryDay(instant)} ${formatDiaryTime(instant)}`;
}

/** `path` with the non-empty `entries` as its query string. */
export function withQuery(path: string, entries: Readonly<Record<string, string | null>>): string {
  const query = new URLSearchParams();

  for (const [key, value] of Object.entries(entries)) {
    if (value !== null && value !== '') {
      query.set(key, value);
    }
  }
  const text = query.toString();
  return text === '' ? path : `${path}?${text}`;
}
