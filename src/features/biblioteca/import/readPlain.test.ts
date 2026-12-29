import { describe, expect, it } from 'vitest';

import { decodeText, readMarkdown, readTxt } from './readPlain';

const utf8 = (value: string) => new TextEncoder().encode(value);
const shape = (read: ReturnType<typeof readTxt>) => read.chapters.map((chapter) => [chapter.title, chapter.blocks.map((block) => [block.kind, block.text])]);

describe('decodeText', () => {
  it('reads UTF-8 without its mark, and Windows-1252 otherwise', () => {
    expect(decodeText(utf8('\uFEFFAção'))).toBe('Ação');
    expect(decodeText(new Uint8Array([0x41, 0xe7, 0xe3, 0x6f]))).toBe('Açao'.replace('a', 'ã'));
  });
});

describe('readTxt', () => {
  it('splits paragraphs at blank lines and chapters at «Capítulo» lines', () => {
    const read = readTxt(utf8('Prefácio curto\ncontinua.\r\n\r\nCapítulo 1: O solo\n\nTexto\tdo solo.\n\n\n'), 'Livro');
    expect(read).toMatchObject({ title: 'Livro', source: 'txt' });
    expect(shape(read)).toEqual([
      ['Livro', [['paragraph', 'Prefácio curto continua.']]],
      ['Capítulo 1: O solo', [['paragraph', 'Texto do solo.']]],
    ]);
  });

  it('takes each line as a paragraph in a file with no blank line', () => {
    expect(shape(readTxt(utf8('um\ndois'), 'L'))).toEqual([['L', [['paragraph', 'um'], ['paragraph', 'dois']]]]);
  });
});

describe('readMarkdown', () => {
  it('reads headings, emphasis, lists, quotes, rules and code', () => {
    const source = [
      'Antes do primeiro.',
      '# Um *capítulo* #',
      '## Seção',
      'Texto com **negrito**, __forte__, _itálico_, [link](https://x) e `código`.',
      'segunda linha ![img](a.png)',
      '',
      '### Sub',
      '#### Mais fundo',
      '- a',
      '  continua',
      '* b',
      '1. primeiro',
      '2) segundo',
      'depois da lista',
      '> citação',
      '> outra',
      'fim da citação',
      '- item',
      '> citação após lista',
      '',
      '---',
      '```js',
      'const x = 1;',
      '```',
      '#',
      '# Dois',
      '~~~',
      'aberto',
    ].join('\n');
    const read = readMarkdown(utf8(source), 'Arquivo');
    expect(read.source).toBe('md');
    expect(shape(read)).toEqual([
      ['Arquivo', [['paragraph', 'Antes do primeiro.']]],
      [
        'Um capítulo',
        [
          ['heading2', 'Seção'],
          ['paragraph', 'Texto com negrito, forte, itálico, link e código. segunda linha'],
          ['heading3', 'Sub'],
          ['heading3', 'Mais fundo'],
          ['list', 'a continua\nb'],
          ['orderedList', 'primeiro\nsegundo'],
          ['paragraph', 'depois da lista'],
          ['quote', 'citação\noutra'],
          ['paragraph', 'fim da citação'],
          ['list', 'item'],
          ['quote', 'citação após lista'],
          ['paragraph', 'const x = 1;'],
          ['paragraph', '#'],
        ],
      ],
      ['Dois', [['paragraph', 'aberto']]],
    ]);
    const text = read.chapters[1]?.blocks[1];
    expect(text?.emphasis).toEqual([
      { start: 10, end: 17, style: 'bold' },
      { start: 19, end: 24, style: 'bold' },
      { start: 26, end: 33, style: 'italic' },
    ]);
  });

  it('drops a heading, a list or a quote left empty', () => {
    expect(shape(readMarkdown(utf8('# \n- \n> \n```\n```\ntexto'), 'L'))).toEqual([['L', [['paragraph', 'texto']]]]);
  });
});
