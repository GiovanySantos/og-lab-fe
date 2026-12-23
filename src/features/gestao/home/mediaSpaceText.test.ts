import { describe, expect, it } from 'vitest';

import spacePaused from '../../../../contracts/media/v1/space.paused.json';
import { parseMediaSpace } from '../../media/api/mediaContract';
import {
  ceilingErrorMessages,
  ceilingFieldValue,
  ceilingHint,
  decisionLine,
  formatGigabytes,
  readCeiling,
  spacePercent,
  stateSentence,
  stateSentences,
  usageLine,
} from './mediaSpaceText';

const paused = parseMediaSpace(spacePaused.body);

describe('the words of «Imagens e vídeos»', () => {
  it('says sizes in decimal gigabytes with at most one decimal, in pt-BR', () => {
    expect(formatGigabytes(8_200_000_000)).toBe('8,2 GB');
    expect(formatGigabytes(9_000_000_000)).toBe('9 GB');
    expect(formatGigabytes(8_249_000_000)).toBe('8,2 GB');
    expect(formatGigabytes(0)).toBe('0 GB');
    expect(usageLine(paused)).toBe('Produção: 8,2 GB de 9 GB');
    expect(usageLine({ ...paused, env: 'beta' })).toBe('Beta: 8,2 GB de 9 GB');
  });

  it('rounds the share down, so a space under 90 % never reads «90%»', () => {
    expect(spacePercent(paused)).toBe(91);
    expect(spacePercent({ ...paused, usedBytes: 8_099_000_000 })).toBe(89);
    expect(spacePercent({ ...paused, usedBytes: 18_000_000_000 })).toBe(200);
  });

  it('keeps every sentence of the space\'s numbers, the shown one among them', () => {
    const sentences = stateSentences(paused);
    expect(sentences).toHaveLength(4);
    expect(sentences).toContain(stateSentence(paused));
    expect(sentences).toContain(stateSentence({ ...paused, held: true }));
    expect(sentences).toContain(stateSentence({ ...paused, state: 'open' }));
  });

  it('gives the free ceiling of each environment', () => {
    expect(ceilingHint('prod')).toBe('Até 9 GB fica no plano grátis. Um teto maior pode gerar cobrança.');
    expect(ceilingHint('beta')).toBe('Até 1 GB fica no plano grátis. Um teto maior pode gerar cobrança.');
    expect(ceilingFieldValue(8_500_000_000)).toBe('8,5');
    expect(ceilingFieldValue(100_000_000_000)).toBe('100');
  });

  it('reads a ceiling with a comma or a dot into whole bytes, from 1 to 100 GB', () => {
    expect(readCeiling('9')).toEqual({ bytes: 9_000_000_000 });
    expect(readCeiling(' 9,5 ')).toEqual({ bytes: 9_500_000_000 });
    expect(readCeiling('0.333333333333')).toEqual({ error: ceilingErrorMessages[2] });
    expect(readCeiling('1.0000000004')).toEqual({ bytes: 1_000_000_000 });
    expect(readCeiling('1')).toEqual({ bytes: 1_000_000_000 });
    expect(readCeiling('100')).toEqual({ bytes: 100_000_000_000 });
    expect(readCeiling('')).toEqual({ error: ceilingErrorMessages[0] });
    expect(readCeiling('-2')).toEqual({ error: ceilingErrorMessages[1] });
    expect(readCeiling('1e2')).toEqual({ error: ceilingErrorMessages[1] });
    expect(readCeiling('9,')).toEqual({ error: ceilingErrorMessages[1] });
    expect(readCeiling('100,01')).toEqual({ error: ceilingErrorMessages[2] });
  });

  it('says the last decision, in Brasília time, with or without a name and a hold', () => {
    expect(decisionLine(null)).toBe('Nenhuma decisão ainda.');
    expect(decisionLine(paused.lastDecision)).toBe('Última decisão: Bruno Lima em 22/12, 10:12, teto de 9 GB.');
    expect(decisionLine({ by: '', at: '2026-12-23T02:30:00.000Z', ceilingBytes: 1_500_000_000, held: true })).toBe(
      'Última decisão: um admin sem nome em 22/12, 23:30, teto de 1,5 GB, envios pausados.',
    );
  });
});
