import { describe, expect, it } from 'vitest';

import {
  dayLabel,
  endReasonLabel,
  formatGroup,
  formatHours,
  formatNickname,
  periodDays,
  readInsightRange,
  staffActionLabel,
  weekdayHour,
} from './insightsFormat';

describe('the «Insights» formats', () => {
  it('read the period from the address, 30 days by default', () => {
    expect(readInsightRange('90d')).toBe('90d');
    expect(readInsightRange('24h')).toBe('30d');
    expect(readInsightRange(null)).toBe('30d');
  });

  it('say a hidden group, hours and nicknames in Portuguese', () => {
    expect(formatGroup(null)).toBe('menos de 5');
    expect(formatGroup(1234)).toBe('1.234');
    expect(formatHours(5.5)).toBe('5,5 h');
    expect(formatNickname('ana')).toBe('@ana');
    expect(formatNickname(null)).toBe('sem @apelido');
  });

  it('name reasons, actions and weekdays, and show an unknown one as sent', () => {
    expect(endReasonLabel('expired')).toBe('Expirou');
    expect(endReasonLabel('novo_motivo')).toBe('novo_motivo');
    expect(staffActionLabel('account_created')).toBe('Contas criadas');
    expect(staffActionLabel('diary_report_resolved')).toBe('diary_report_resolved');
    expect(weekdayHour(4, 21)).toBe('Qui 21h');
    expect(weekdayHour(8, 0)).toBe('8 0h');
  });

  it('list every day of the period in São Paulo, ending on the answer’s', () => {
    const days = periodDays('2026-12-12T02:00:00.000Z', '7d');

    expect(days).toEqual(['2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11']);
    expect(periodDays('2026-12-12T15:00:00.000Z', '90d')).toHaveLength(90);
    expect(dayLabel('2026-12-05')).toBe('05/12');
  });
});
