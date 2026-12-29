import { describe, expect, it } from 'vitest';

import { highlightParts } from './searchHighlight';

describe('highlightParts', () => {
  it('lights the words up, accents and case ignored, by their first letters', () => {
    expect(highlightParts('As raízes do Solo vivo', 'RAIZ solo')).toEqual([
      { text: 'As ', hit: false },
      { text: 'raíz', hit: true },
      { text: 'es do ', hit: false },
      { text: 'Solo', hit: true },
      { text: ' vivo', hit: false },
    ]);
    expect(highlightParts('compostagem', 'compostagens')).toEqual([
      { text: 'compostage', hit: true },
      { text: 'm', hit: false },
    ]);
  });

  it('ignores one-letter words and leaves a text with no match whole', () => {
    expect(highlightParts('Água', 'a')).toEqual([{ text: 'Água', hit: false }]);
  });
});
