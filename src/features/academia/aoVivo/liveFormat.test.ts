import { describe, expect, it } from 'vitest';

import previewFits from '../../../../contracts/academy-live/v1/preview.fits.json';
import previewOver from '../../../../contracts/academy-live/v1/preview.over.json';
import {
  classPersonHours,
  durationText,
  estimateLine,
  monthLine,
  monthName,
  monthShare,
  offsetText,
  overPrice,
  personHoursText,
  saoPauloDate,
  saoPauloInstant,
  saoPauloMonth,
  shiftMonth,
  spokenStart,
  weekdayAndDay,
} from './liveFormat';

describe('the live classes in words', () => {
  it('turns a Brasília date and time into an instant with its offset', () => {
    expect(saoPauloInstant('2027-01-13', '20:00')).toBe('2027-01-13T20:00:00-03:00');
    expect(Date.parse(saoPauloInstant('2027-01-13', '20:00') ?? '')).toBe(Date.parse('2027-01-13T23:00:00Z'));
    expect(saoPauloInstant('', '20:00')).toBeNull();
    expect(saoPauloInstant('2027-01-13', '')).toBeNull();
    expect(saoPauloInstant('2027-02-30', '20:00')).toBeNull();
    expect(saoPauloInstant('2027-01-13', '24:00')).toBeNull();
    expect(saoPauloInstant('2027-01-13', '20:60')).toBeNull();
  });

  it('writes offsets either side of UTC', () => {
    expect(offsetText(-180)).toBe('-03:00');
    expect(offsetText(330)).toBe('+05:30');
  });

  it('kept the offset of the summers São Paulo still had', () => {
    expect(saoPauloInstant('2018-12-01', '10:00')).toBe('2018-12-01T10:00:00-02:00');
  });

  it('names São Paulo days and months', () => {
    const lateNight = new Date('2027-01-01T02:00:00Z');

    expect(saoPauloDate(lateNight)).toBe('2026-12-31');
    expect(saoPauloDate(lateNight, 1)).toBe('2027-01-01');
    expect(saoPauloMonth(lateNight)).toBe('2026-12');
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2027-01', -1)).toBe('2026-12');
    expect(monthName('2027-01')).toBe('janeiro');
  });

  it('writes the agenda date, the spoken start and the durations', () => {
    expect(weekdayAndDay('2027-01-08T22:00:00Z')).toEqual({ weekday: 'SEX', day: '08' });
    expect(spokenStart('2027-01-08T22:00:00Z')).toBe('sexta-feira, 8 de janeiro às 19:00');
    expect(durationText(30)).toBe('30 min');
    expect(durationText(60)).toBe('1h');
    expect(durationText(90)).toBe('1h30');
    expect(durationText(135)).toBe('2h15');
  });

  it('works out person-hours and the estimate line', () => {
    expect(classPersonHours(30, 90)).toBe(45);
    expect(classPersonHours(7, 45)).toBe(5.3);
    expect(personHoursText(41.5)).toBe('41,5');
    expect(estimateLine(80, 60)).toBe('Esta aula: até 80 × 1h = 80 pessoas-hora');
    expect(estimateLine(7, 45)).toBe('Esta aula: até 7 × 45 min = 5,3 pessoas-hora');
  });

  it('prices the person-hours over the free tier in whole reais', () => {
    expect(overPrice(40)).toBe(13);
    expect(overPrice(1)).toBe(0);
  });

  it('says the month of the preview fixtures as the canvas does', () => {
    expect(monthLine(previewFits.body)).toBe('Janeiro fica com 460 de 720 pessoas-hora. Cabe no plano grátis.');
    expect(monthLine(previewOver.body)).toBe(
      'Com janeiro em 680 de 720, esta aula levaria o mês a 760: 40 acima do plano grátis, cerca de R$ 13. Baixe as pessoas ou a duração, ou peça a liberação a um superadmin.',
    );
    expect(monthLine({ ...previewOver.body, month: { ...previewOver.body.month, used: 371, scheduled: 350 } })).toContain(
      '1 acima do plano grátis, menos de R$ 1.',
    );
  });

  it('measures the bar of the month', () => {
    expect(monthShare(previewFits.body.month)).toBe(64);
    expect(monthShare(previewOver.body.month)).toBe(100);
    expect(monthShare({ ...previewOver.body.month, cap: 0 })).toBe(100);
  });
});
