import { describe, expect, it } from 'vitest';

import type { Mark } from '../api/libraryContract';
import { hideableWords, markedStretches, placeOf, topicFromQuote } from './markModel';

const base: Mark = {
  id: 'm1',
  textId: 't',
  chapterId: 'c',
  blockId: 'b',
  start: 4,
  end: 9,
  quote: 'mundo',
  color: 'importante',
  note: '',
  topic: null,
  hidden: null,
  changed: false,
  createdAt: '2026-12-29T00:00:00.000Z',
  updatedAt: '2026-12-29T00:00:00.000Z',
};

describe('placeOf', () => {
  it('keeps the offsets while they hold the quote, else finds the quote, else nothing', () => {
    expect(placeOf('Oi, mundo!', base)).toEqual({ start: 4, end: 9 });
    expect(placeOf('Olá, mundo!', base)).toEqual({ start: 5, end: 10 });
    expect(placeOf('Olá, gente!', base)).toBeNull();
    expect(placeOf('Oi, mundo!', { ...base, changed: true })).toBeNull();
  });
});

describe('markedStretches', () => {
  it('cuts the text by marks, keeps the styles inside, and puts the later mark on top', () => {
    const second: Mark = { ...base, id: 'm2', start: 7, end: 10, quote: 'do!', color: 'duvida' };
    const stretches = markedStretches('Oi, mundo!', [{ start: 0, end: 6, style: 'bold' }], [base, second]);

    expect(stretches.map((stretch) => [stretch.mark?.id ?? null, stretch.runs.map((run) => [run.text, run.bold])])).toEqual([
      [null, [['Oi, ', true]]],
      ['m1', [['mu', true], ['n', false]]],
      ['m2', [['do!', false]]],
    ]);
  });

  it('draws nothing for a mark it cannot place', () => {
    expect(markedStretches('Oi', [], [{ ...base, quote: 'xyz' }])).toEqual([{ mark: null, runs: [{ text: 'Oi', bold: false, italic: false }] }]);
  });
});

describe('topicFromQuote', () => {
  it('takes the passage, cut at 80 characters', () => {
    expect(topicFromQuote('  uma   frase\n curta ')).toBe('uma frase curta');
    expect(Array.from(topicFromQuote('palavra '.repeat(20)))).toHaveLength(80);
  });
});

describe('hideableWords (reading 17)', () => {
  it('offers each word of 2 to 60 characters once, inner hyphens and apostrophes kept', () => {
    expect(hideableWords('O solo é um organismo: o solo-vivo d’água, 12 vezes.')).toEqual(['solo', 'um', 'organismo', 'solo-vivo', 'd’água', '12', 'vezes']);
    expect(hideableWords(`a ${'x'.repeat(61)}`)).toEqual([]);
    expect(hideableWords('…')).toEqual([]);
  });
});
