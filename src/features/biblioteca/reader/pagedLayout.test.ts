import { describe, expect, it } from 'vitest';

import { pageAt, pageGap, pagesIn, pageStep, pageWidth, spreadLabel, spreadStart, turnOfKey, turnOfPress, turnOfSwipe } from './pagedLayout';

const key = (value: string, held: Partial<Record<'shiftKey' | 'altKey' | 'ctrlKey' | 'metaKey', boolean>> = {}) => ({
  key: value,
  shiftKey: false,
  altKey: false,
  ctrlKey: false,
  metaKey: false,
  ...held,
});

describe('the pages\' arithmetic', () => {
  it('splits the viewport into one page or two with a gap between', () => {
    expect([pageGap(1), pageGap(2)]).toEqual([40, 96]);
    expect(pageWidth(1200, 2)).toBe(552);
    expect(pageWidth(390, 1)).toBe(390);
    expect(pageWidth(50, 2)).toBe(0);
    expect(pageStep(1200, 2)).toBe(648);
  });

  it('counts the pages of a flow and finds the page of an offset', () => {
    expect(pagesIn(7 * 648 - 96, 1200, 2)).toBe(7);
    expect(pagesIn(0, 1200, 2)).toBe(1);
    expect(pagesIn(500, 0, 1)).toBe(1);
    expect(pagesIn(500, -100, 1)).toBe(1);
    expect(pageAt(648 * 3, 1200, 2)).toBe(3);
    expect(pageAt(648 * 3 - 0.5, 1200, 2)).toBe(3);
    expect(pageAt(-20, 1200, 2)).toBe(0);
    expect(pageAt(400, -100, 1)).toBe(0);
  });

  it('starts a spread at its left page and names it', () => {
    expect([spreadStart(0, 2), spreadStart(3, 2), spreadStart(3, 1), spreadStart(-1, 2)]).toEqual([0, 2, 3, 0]);
    expect(spreadLabel(2, 2, 7)).toBe('Páginas 3 e 4 de 7');
    expect(spreadLabel(6, 2, 7)).toBe('Página 7 de 7');
    expect(spreadLabel(0, 1, 28)).toBe('Página 1 de 28');
  });
});

describe('what turns the page', () => {
  it('reads the keys', () => {
    expect(turnOfKey(key('ArrowRight'))).toBe('next');
    expect(turnOfKey(key('PageDown'))).toBe('next');
    expect(turnOfKey(key(' '))).toBe('next');
    expect(turnOfKey(key('ArrowLeft'))).toBe('previous');
    expect(turnOfKey(key('PageUp'))).toBe('previous');
    expect(turnOfKey(key(' ', { shiftKey: true }))).toBe('previous');
    expect(turnOfKey(key('ArrowRight', { shiftKey: true }))).toBeNull();
    expect(turnOfKey(key('ArrowLeft', { altKey: true }))).toBeNull();
    expect(turnOfKey(key('ArrowLeft', { metaKey: true }))).toBeNull();
    expect(turnOfKey(key('a'))).toBeNull();
  });

  it('reads a press by where it lands', () => {
    expect([turnOfPress(0.3, 2, true), turnOfPress(0.7, 2, true)]).toEqual(['previous', 'next']);
    expect(turnOfPress(0.1, 2, false)).toBeNull();
    expect([turnOfPress(0.1, 1, false), turnOfPress(0.5, 1, false), turnOfPress(0.9, 1, true)]).toEqual(['previous', null, 'next']);
  });

  it('reads a swipe', () => {
    expect(turnOfSwipe(-80, 10)).toBe('next');
    expect(turnOfSwipe(80, -10)).toBe('previous');
    expect(turnOfSwipe(30, 0)).toBeNull();
    expect(turnOfSwipe(60, 40)).toBeNull();
  });
});
