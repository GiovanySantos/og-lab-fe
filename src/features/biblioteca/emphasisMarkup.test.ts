import { describe, expect, it } from 'vitest';

import chapterDefault from '../../../contracts/library/v1/chapter.default.json';
import { parseChapterBody } from './api/libraryContract';
import { fromMarkup, styledRuns, toMarkup } from './emphasisMarkup';

describe('the emphasis marks', () => {
  it('writes bold and italic spans as marks, and reads them back', () => {
    const text = 'Um solo vivo e leve';
    const emphasis = [
      { start: 3, end: 7, style: 'bold' as const },
      { start: 8, end: 12, style: 'italic' as const },
    ];
    const markup = toMarkup(text, emphasis);

    expect(markup).toBe('Um **solo** *vivo* e leve');
    expect(fromMarkup(markup)).toEqual({ text, emphasis });
  });

  it('round-trips every block of the fixture', () => {
    for (const block of parseChapterBody(chapterDefault.body).blocks) {
      expect(fromMarkup(toMarkup(block.text, block.emphasis))).toEqual({ text: block.text, emphasis: block.emphasis });
    }
  });

  it('lets the two styles cross, and joins two touching spans of one style', () => {
    const crossing = [
      { start: 0, end: 5, style: 'bold' as const },
      { start: 3, end: 8, style: 'italic' as const },
    ];

    expect(fromMarkup(toMarkup('abcdefgh', crossing)).emphasis).toEqual(crossing);
    expect(
      fromMarkup(
        toMarkup('abcd', [
          { start: 0, end: 2, style: 'italic' },
          { start: 2, end: 4, style: 'italic' },
        ]),
      ).emphasis,
    ).toEqual([{ start: 0, end: 4, style: 'italic' }]);
  });

  it('escapes a literal asterisk and backslash', () => {
    expect(toMarkup('2*3 \\ x', [])).toBe('2\\*3 \\\\ x');
    expect(fromMarkup('2\\*3 \\\\ x')).toEqual({ text: '2*3 \\ x', emphasis: [] });
    expect(fromMarkup('fim\\')).toEqual({ text: 'fim\\', emphasis: [] });
  });

  it('closes a mark left open at the end, and drops an empty one', () => {
    expect(fromMarkup('a **b *c')).toEqual({
      text: 'a b c',
      emphasis: [
        { start: 2, end: 5, style: 'bold' },
        { start: 4, end: 5, style: 'italic' },
      ],
    });
    expect(fromMarkup('a **** b').emphasis).toEqual([]);
  });

  it('cuts a text into runs at every span edge', () => {
    expect(
      styledRuns('abcdef', [
        { start: 0, end: 3, style: 'bold' },
        { start: 2, end: 4, style: 'italic' },
      ]),
    ).toEqual([
      { text: 'ab', bold: true, italic: false },
      { text: 'c', bold: true, italic: true },
      { text: 'd', bold: false, italic: true },
      { text: 'ef', bold: false, italic: false },
    ]);
    expect(styledRuns('', [])).toEqual([]);
  });
});
