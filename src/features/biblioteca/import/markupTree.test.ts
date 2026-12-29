import { describe, expect, it } from 'vitest';

import { decodeEntities, findAll, parseMarkup, textOf } from './markupTree';

describe('parseMarkup', () => {
  it('reads elements, attributes, text and references, and drops what is not content', () => {
    const root = parseMarkup(
      '<?xml version="1.0"?><!DOCTYPE html><html><head><title>Fora</title><style>p{}</style></head><body><!-- nota --><p class="a" data-x=\'1\' hidden>A &amp; B &#233; &#x41; &nbsp;&foo;<br/><img src="a b.png" alt=x></p><script>alert(1)</script><![CDATA[cdata]]><dc:title>Livro</dc:title></body></html>',
    );
    const paragraph = findAll(root, 'p')[0];
    expect(paragraph?.attributes).toEqual(new Map([['class', 'a'], ['data-x', '1'], ['hidden', '']]));
    expect(textOf(root)).toBe('A & B é A \u00a0&foo;Livro');
    expect(findAll(root, 'img')[0]?.attributes.get('src')).toBe('a b.png');
    expect(findAll(root, 'title').map(textOf)).toEqual(['Livro']);
    expect(findAll(root, 'script')).toEqual([]);
  });

  it('closes what was left open and ignores a stray closing tag', () => {
    const root = parseMarkup('<div><p>um<p>dois</span></div>resto');
    expect(findAll(root, 'p').map(textOf)).toEqual(['umdois', 'dois']);
    expect(root.children.at(-1)).toBe('resto');
  });

  it('skips a raw element to its end, and a self-closed one at once', () => {
    expect(textOf(parseMarkup('<style/>a<script>x<b>y</b></script>b'))).toBe('ab');
    expect(textOf(parseMarkup('a<script>never closed'))).toBe('a');
  });

  it('reads a hostile tag in linear time, as text when it never closes', () => {
    const hostile = `<- !=${'"" !='.repeat(50_000)}`;
    const started = performance.now();

    expect(textOf(parseMarkup(`<p${'"" !='.repeat(50_000)}>a`))).toBe('a');
    expect(textOf(parseMarkup(hostile))).toBe(hostile);
    expect(performance.now() - started).toBeLessThan(2000);
  });

  it('reads quoted and unquoted attributes, a self-closing slash included', () => {
    const element = parseMarkup('<img src=a.png alt="x > y" />').children[0];

    expect(typeof element === 'object' ? [...element.attributes] : []).toEqual([
      ['src', 'a.png'],
      ['alt', 'x > y'],
    ]);
  });

  it('decodes references, and drops an impossible one', () => {
    expect(decodeEntities('&#0;&#x110000;&LT;&lt;')).toBe('<<');
  });
});
