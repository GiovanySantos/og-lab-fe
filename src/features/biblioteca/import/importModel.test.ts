import { describe, expect, it } from 'vitest';

import { type DraftBlock, ImportRefusedError, chaptersOf, checkLimits, clip, countText, emptyReport, imageBlock, imageOnlyPages, looksGarbled, paragraph } from './importModel';

const text = (chapters: ReturnType<typeof chaptersOf>) => ({ title: 'T', author: '', source: 'txt' as const, chapters, report: emptyReport });

describe('chaptersOf', () => {
  it('puts the blocks before the first break in a chapter named after the text, and drops nothing else', () => {
    const chapters = chaptersOf([paragraph('Antes.'), { chapter: '  Um  ' }, paragraph('Dentro.'), { chapter: '' }, paragraph('Sem nome.')], 'Livro');
    expect(chapters.map((chapter) => chapter.title)).toEqual(['Livro', 'Um', 'Capítulo 3']);
    expect(chapters[1]?.blocks).toEqual([paragraph('Dentro.')]);
  });

  it('joins a title right after another into one: «Parte 1 · Capítulo 1»', () => {
    expect(chaptersOf([{ chapter: 'Parte 1' }, { chapter: 'Capítulo 1' }, paragraph('Texto.')], 'L').map((chapter) => chapter.title)).toEqual(['Parte 1 · Capítulo 1']);
  });

  it('splits a chapter over 2,000 blocks into parts', () => {
    const blocks = Array.from({ length: 2001 }, (_, at) => paragraph(`P${String(at)}`));
    const chapters = chaptersOf([{ chapter: 'Longo' }, ...blocks], 'L');
    expect(chapters.map((chapter) => [chapter.title, chapter.blocks.length])).toEqual([
      ['Longo', 2000],
      ['Longo (parte 2)', 1],
    ]);
  });

  it('splits a chapter over 200,000 characters, and a paragraph over 20,000 at a sentence end', () => {
    const sentence = `${'a'.repeat(99)}. `;
    const long = sentence.repeat(300).trim();
    const chapters = chaptersOf([{ chapter: 'C' }, paragraph(long, [{ start: 0, end: 30_000, style: 'bold' }])], 'L');
    const blocks = chapters.flatMap((chapter) => chapter.blocks);
    expect(blocks.length).toBe(2);
    expect(blocks[0]?.text.endsWith('.')).toBe(true);
    expect(blocks[0]?.text.length).toBeLessThanOrEqual(20_000);
    expect(blocks[0]?.emphasis).toEqual([{ start: 0, end: blocks[0]?.text.length, style: 'bold' }]);
    expect(blocks[1]?.emphasis[0]?.start).toBe(0);
    expect(blocks[1]?.emphasis[0]?.end).toBe(30_000 - (blocks[0]?.text.length ?? 0) - 1);

    const big = Array.from({ length: 11 }, () => paragraph('b'.repeat(19_999)));
    expect(chaptersOf([{ chapter: 'D' }, ...big], 'L').map((chapter) => chapter.title)).toEqual(['D', 'D (parte 2)']);
  });

  it('cuts a sentence-less paragraph at a space, or anywhere without one', () => {
    const words = chaptersOf([paragraph(`${'palavra '.repeat(3000)}fim`)], 'L')[0]?.blocks ?? [];
    expect(words.every((block) => block.text.length <= 20_000 && !block.text.endsWith(' '))).toBe(true);
    const solid = chaptersOf([paragraph('x'.repeat(25_000))], 'L')[0]?.blocks ?? [];
    expect(solid.map((block) => block.text.length)).toEqual([20_000, 5000]);
  });

  it('turns a heading too long to be one into a paragraph, and splits a list over 200 lines', () => {
    const heading: DraftBlock = { kind: 'heading2', text: 'h'.repeat(301), emphasis: [], image: null };
    const list: DraftBlock = { kind: 'list', text: Array.from({ length: 201 }, (_, at) => `i${String(at)}`).join('\n'), emphasis: [], image: null };
    const blocks = chaptersOf([heading, list], 'L')[0]?.blocks ?? [];
    expect(blocks.map((block) => block.kind)).toEqual(['paragraph', 'list', 'list']);
    expect(blocks[2]?.text).toBe('i200');
  });

  it('collects the image-only pages of each chapter', () => {
    const picture = imageBlock(new Blob(['x']), '  Legenda  ', 4);
    expect(picture.text).toBe('Legenda');
    const chapters = chaptersOf([{ chapter: 'A' }, picture, picture, imageBlock(new Blob(['y'])), { chapter: 'B' }, paragraph('x')], 'L');
    expect(chapters.map(imageOnlyPages)).toEqual([[4], []]);
  });
});

describe('the limits', () => {
  it('counts words, characters, images and minutes', () => {
    const chapters = chaptersOf([paragraph('um dois  três'), imageBlock(new Blob(['x']))], 'L');
    expect(countText(chapters)).toEqual({ words: 3, characters: 13, images: 1, minutes: 1 });
  });

  it('refuses an empty text, one over 2 million characters, 300 images or 300 chapters', () => {
    expect(() => checkLimits(text([]))).toThrow('Não achamos texto');
    const many = Array.from({ length: 101 }, () => paragraph('c'.repeat(19_999)));
    expect(() => checkLimits(text(chaptersOf(many, 'L')))).toThrow('2 milhões');
    const images = Array.from({ length: 301 }, () => imageBlock(new Blob(['x'])));
    expect(() => checkLimits(text(chaptersOf([paragraph('a'), ...images], 'L')))).toThrow('301 imagens');
    const chapters = Array.from({ length: 301 }, (_, at) => ({ title: `C${String(at)}`, blocks: [paragraph('a')] }));
    expect(() => checkLimits(text(chapters))).toThrow(ImportRefusedError);
    const fine = text(chaptersOf([paragraph('a')], 'L'));
    expect(checkLimits(fine)).toBe(fine);
  });

  it('joins a flow of more than 300 chapters, the first of each group its title and the others subtitles', () => {
    const flow = Array.from({ length: 601 }, (_, at) => [{ chapter: at === 1 ? ' ' : `C${String(at)}` }, paragraph(`p${String(at)}`)]).flat();
    const chapters = chaptersOf(flow, 'L');

    expect(chapters).toHaveLength(201);
    expect(chapters[0]?.title).toBe('C0');
    expect(chapters[0]?.blocks.map((block) => `${block.kind}:${block.text}`)).toEqual(['paragraph:p0', 'paragraph:p1', 'heading2:C2', 'paragraph:p2']);
    expect(chapters[200]?.title).toBe('C600');
    expect(checkLimits(text(chapters)).chapters).toHaveLength(201);
  });

  it('joins more chapters to a group when their parts still pass 300', () => {
    const long = paragraph('x'.repeat(19_000));
    const flow = Array.from({ length: 160 }, (_, at) => [{ chapter: `C${String(at)}` }, ...Array.from({ length: 11 }, () => long)]).flat();
    const chapters = chaptersOf(flow, 'L');

    expect(chapters.length).toBeLessThanOrEqual(300);
    expect(chapters[1]?.title).toBe('C0 (parte 2)');
  });

  it('tells garbled text from text', () => {
    expect(looksGarbled('')).toBe(false);
    expect(looksGarbled('Ação, reação: 3 vezes!')).toBe(false);
    expect(looksGarbled('!"#$%&/()=?*+')).toBe(true);
    expect(looksGarbled(`${'texto normal '.repeat(10)}\uFFFD\uFFFD\uFFFD\uFFFD`)).toBe(true);
  });

  it('clips with an ellipsis', () => {
    expect(clip('abcdef', 4)).toBe('abc…');
    expect(clip('abc', 4)).toBe('abc');
  });
});
