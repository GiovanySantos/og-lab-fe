import { describe, expect, it } from 'vitest';

import { addDays, nextIntervals, todayInSaoPaulo, weekOf } from './reviewSchedule';

describe('the review schedule (reading 17)', () => {
  it('sets 1 for forgot, keeps the step at least 3 for hard, and the step after it for easy', () => {
    expect(nextIntervals(1)).toEqual({ forgot: 1, hard: 3, easy: 7 });
    expect(nextIntervals(3)).toEqual({ forgot: 1, hard: 3, easy: 7 });
    expect(nextIntervals(7)).toEqual({ forgot: 1, hard: 7, easy: 14 });
    expect(nextIntervals(14)).toEqual({ forgot: 1, hard: 14, easy: 30 });
    expect(nextIntervals(30)).toEqual({ forgot: 1, hard: 30, easy: 30 });
  });

  it('counts dates in America/Sao_Paulo, across months and years', () => {
    expect(todayInSaoPaulo(new Date('2026-12-29T02:30:00Z'))).toBe('2026-12-28');
    expect(todayInSaoPaulo(new Date('2026-12-29T03:30:00Z'))).toBe('2026-12-29');
    expect(addDays('2026-12-29', 7)).toBe('2027-01-05');
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28');
  });

  it('lists the week of a date, Monday first', () => {
    expect(weekOf('2026-12-29')).toEqual(['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03']);
    expect(weekOf('2027-01-03')[0]).toBe('2026-12-28');
    expect(weekOf('2026-12-28')[6]).toBe('2027-01-03');
  });
});
