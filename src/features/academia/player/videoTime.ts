function twoDigits(value: number): string {
  return String(value).padStart(2, '0');
}

/** `06:12`, or `1:02:09` from one hour on. */
export function formatVideoTime(seconds: number): string {
  const whole = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  const hours = Math.floor(whole / 3600);
  const rest = `${twoDigits(Math.floor((whole % 3600) / 60))}:${twoDigits(whole % 60)}`;

  return hours === 0 ? rest : `${String(hours)}:${rest}`;
}
