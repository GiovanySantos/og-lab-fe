import { describe, expect, it } from 'vitest';

import { formChoice, formText, limitsFormValues, optionalTextError, readLimitsForm, titleError } from './academyFormRules';

function form(values: Readonly<Record<string, string>>): FormData {
  const data = new FormData();
  Object.entries(values).forEach(([name, value]) => {
    data.set(name, value);
  });
  return data;
}

describe('academyFormRules', () => {
  it('reads fields trimmed, and an empty choice as null', () => {
    const data = form({ title: '  Poda  ', track: '' });
    expect(formText(data, 'title')).toBe('Poda');
    expect(formText(data, 'missing')).toBe('');
    expect(formChoice(data, 'track')).toBeNull();
    expect(formChoice(data, 'title')).toBe('Poda');
  });

  it('checks titles and optional texts', () => {
    expect(titleError('')).toBe('Dê um título.');
    expect(titleError('x'.repeat(81))).toBe('Até 80 caracteres.');
    expect(titleError('a\tb')).toBe('Use só texto, em uma linha.');
    expect(titleError('Poda')).toBeUndefined();
    expect(optionalTextError('x'.repeat(241), 240)).toBe('Até 240 caracteres.');
    expect(optionalTextError('a\nb', 240)).toBe('Use só texto.');
    expect(optionalTextError('a\nb', 600, true)).toBeUndefined();
    expect(optionalTextError('a\u200bb', 600, true)).toBe('Use só texto.');
  });

  it('reads the limits in the contract units, or each field error', () => {
    expect(readLimitsForm(form({ minutes: '60', megabytes: '700', lessons: '10' }))).toEqual({
      limits: { maxDurationSeconds: 3600, maxSizeBytes: 734_003_200, maxVideosPerModule: 10 },
    });
    expect(readLimitsForm(form({ minutes: '0', megabytes: 'dez', lessons: '31' }))).toEqual({
      errors: {
        minutes: 'Um número inteiro de 1 a 120.',
        megabytes: 'Um número inteiro de 10 a 1.536.',
        lessons: 'Um número inteiro de 1 a 30.',
      },
    });
    expect(limitsFormValues({ maxDurationSeconds: 3600, maxSizeBytes: 734_003_200, maxVideosPerModule: 10 })).toEqual({
      minutes: '60',
      megabytes: '700',
      lessons: '10',
    });
  });
});
