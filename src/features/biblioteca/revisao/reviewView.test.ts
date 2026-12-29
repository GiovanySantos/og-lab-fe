import { describe, expect, it } from 'vitest';

import { cardsLabel, upcomingName, weekBars, whenBack, withGap } from './reviewView';

describe('the review page\'s words', () => {
  it('says when a card comes back', () => {
    expect([1, 3, 7, 14, 30].map(whenBack)).toEqual(['volta amanhã', 'em 3 dias', 'em 1 semana', 'em 2 semanas', 'em 1 mês']);
    expect(whenBack(5)).toBe('em 5 dias');
  });

  it('hides the first whole-word place of the hidden word', () => {
    expect(withGap('O solo é um organismo vivo.', 'organismo')).toEqual({ before: 'O solo é um ', after: ' vivo.' });
    expect(withGap('solos e solo', 'solo')).toEqual({ before: 'solos e ', after: '' });
    expect(withGap('três', 'três')).toEqual({ before: '', after: '' });
    expect(withGap('solos', 'solo')).toBeNull();
    expect(withGap('nada aqui', 'solo')).toBeNull();
  });

  it('names the week\'s days and the upcoming dates', () => {
    expect(weekBars([{ date: '2026-12-28', cards: 3 }]).at(0)).toEqual({ letter: 'S', name: 'segunda', cards: 3 });
    expect(weekBars(Array.from({ length: 8 }, (_, index) => ({ date: '2026-12-28', cards: index }))).at(7)).toEqual({ letter: '', name: '', cards: 7 });
    expect(upcomingName('2026-12-30', '2026-12-29')).toBe('Amanhã');
    expect(upcomingName('2027-01-01', '2026-12-29')).toBe('Sexta');
    expect(upcomingName('2027-01-03', '2026-12-29')).toBe('Domingo');
    expect([cardsLabel(1), cardsLabel(8)]).toEqual(['1 cartão', '8 cartões']);
  });
});
