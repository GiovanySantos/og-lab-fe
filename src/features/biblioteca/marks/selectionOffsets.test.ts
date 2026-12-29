import { afterEach, describe, expect, it } from 'vitest';

import { offsetIn, selectedPassage } from './selectionOffsets';

function page(html: string): HTMLElement {
  const article = document.createElement('article');

  article.innerHTML = html;
  document.body.append(article);
  return article;
}

function select(startNode: Node, startOffset: number, endNode: Node, endOffset: number): Selection {
  const selection = window.getSelection();

  if (selection === null) {
    throw new Error('no selection');
  }

  const range = document.createRange();

  range.setStart(startNode, startOffset);
  range.setEnd(endNode, endOffset);
  selection.removeAllRanges();
  selection.addRange(range);
  return selection;
}

afterEach(() => {
  document.body.replaceChildren();
  window.getSelection()?.removeAllRanges();
});

describe('selectedPassage', () => {
  it('reads the offsets across styled runs, trimmed of white space', () => {
    const article = page('<p data-block="b1" data-block-text=""><span>Um bom </span><span><strong>substrato</strong></span><span> vivo.</span></p>');
    const runs = article.querySelectorAll('span');
    const first = runs[0]?.firstChild;
    const last = runs[2]?.firstChild;

    if (first == null || last == null) {
      throw new Error('missing nodes');
    }
    expect(selectedPassage(select(first, 3, last, 5), article)).toEqual({ blockId: 'b1', start: 3, end: 21, quote: 'bom substrato vivo' });
  });

  it('refuses a selection over two blocks, outside the article, collapsed or only white space', () => {
    const article = page('<p data-block="b1" data-block-text="">Primeiro</p><p data-block="b2" data-block-text="">Segundo </p>');
    const one = article.querySelector('[data-block="b1"]')?.firstChild;
    const two = article.querySelector('[data-block="b2"]')?.firstChild;
    const outside = page('<p data-block="x" data-block-text="">Fora</p>').querySelector('p')?.firstChild;

    if (one == null || two == null || outside == null) {
      throw new Error('missing nodes');
    }
    expect(selectedPassage(select(one, 0, two, 3), article)).toBeNull();
    expect(selectedPassage(select(outside, 0, outside, 2), article)).toBeNull();
    expect(selectedPassage(select(one, 2, one, 2), article)).toBeNull();
    expect(selectedPassage(select(two, 7, two, 8), article)).toBeNull();
    expect(selectedPassage(null, article)).toBeNull();
  });

  it('refuses a block text with no block, and counts offsets between children', () => {
    const article = page('<div data-block-text=""><span>Sem</span></div>');
    const element = article.firstElementChild;
    const span = article.querySelector('span');

    if (element === null || span?.firstChild == null) {
      throw new Error('missing nodes');
    }
    expect(selectedPassage(select(span.firstChild, 0, span.firstChild, 3), article)).toBeNull();
    expect(offsetIn(element, element, 1)).toBe(3);
    expect(offsetIn(element, article, 0)).toBeNull();
  });
});
