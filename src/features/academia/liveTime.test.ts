import { describe, expect, it } from 'vitest';

import { formatDateBlock, formatDayAndHour, formatDaysUntil, formatDuration, formatHour } from './liveTime';

describe('the live classes times, in Brasília time', () => {
  it('shows the hour, with the minutes only when there are some', () => {
    expect(formatHour('2027-01-08T22:00:00Z')).toBe('19h');
    expect(formatHour('2027-01-08T22:30:00Z')).toBe('19h30');
    expect(formatHour('2027-01-09T02:05:00Z')).toBe('23h05');
  });

  it('writes the agenda date block and the day with its hour', () => {
    expect(formatDateBlock('2027-01-10T18:00:00Z')).toEqual({ weekday: 'DOM', day: '10' });
    expect(formatDateBlock('2027-01-09T02:00:00Z')).toEqual({ weekday: 'SEX', day: '08' });
    expect(formatDayAndHour('2027-01-08T22:00:00Z')).toBe('Sex, 08/01 às 19h');
  });

  it('writes a duration in hours and minutes', () => {
    expect(formatDuration(45)).toBe('45 min');
    expect(formatDuration(60)).toBe('1h');
    expect(formatDuration(90)).toBe('1h30');
    expect(formatDuration(125)).toBe('2h05');
  });

  it('counts the days left in Brasília calendar days', () => {
    const now = Date.parse('2027-01-06T15:00:00Z');

    expect(formatDaysUntil('2027-01-08T22:00:00Z', now)).toBe('faltam 2 dias');
    expect(formatDaysUntil('2027-01-07T02:00:00Z', now)).toBe('é hoje');
    expect(formatDaysUntil('2027-01-07T12:00:00Z', now)).toBe('é amanhã');
    expect(formatDaysUntil('2027-01-05T12:00:00Z', now)).toBe('é hoje');
  });
});
