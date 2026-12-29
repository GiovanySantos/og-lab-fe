import { describe, expect, it } from 'vitest';

import { makePdf, winAnsiCode, wrapText } from './simplePdf';

const ascii = (bytes: Uint8Array) => new TextDecoder().decode(bytes);

describe('the notebook\'s PDF writer (library v1, reading 19)', () => {
  it('writes every character in WinAnsi, «?» for one it lacks', () => {
    expect(['a', 'é', 'ç', '“', '€', '—', '\u0080', '\n', '🌱'].map(winAnsiCode)).toEqual([97, 233, 231, 147, 128, 151, 63, 63, 63]);
  });

  it('wraps by words, breaks a word wider than a line, and keeps blank lines', () => {
    expect(wrapText('um dois três', 'regular', 10, 40)).toEqual(['um dois', 'três']);
    expect(wrapText('abcdefghij', 'bold', 10, 20)).toEqual(['abc', 'def', 'ghij']);
    expect(wrapText('a\n\nb', 'italic', 10, 100)).toEqual(['a', '', 'b']);
    expect(wrapText('', 'regular', 10, 100)).toEqual(['']);
  });

  it('makes a PDF with its pages, fonts, escaped text and a cross-reference table that points at each object', () => {
    const file = ascii(makePdf('Meu (caderno)', [
      { text: 'Título', style: 'bold', size: 20, space: 0 },
      { text: 'a\\b (c) “d”', style: 'italic', size: 11, space: 4, indent: 12 },
    ]));

    expect(file.startsWith('%PDF-1.4\n')).toBe(true);
    expect(file.endsWith('%%EOF\n')).toBe(true);
    expect(file).toContain('/BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding');
    expect(file).toContain('/Title (Meu \\(caderno\\))');
    expect(file).toContain('(T\\355tulo) Tj');
    expect(file).toContain('BT /F3 11 Tf 68 ');
    expect(file).toContain('(a\\\\b \\(c\\) \\223d\\224) Tj');
    expect(/^[\x20-\x7e\n]*$/.test(file)).toBe(true);

    const xref = Number(/startxref\n(\d+)/.exec(file)?.[1]);
    const offsets = file.slice(xref).split('\n').slice(3).filter((line) => line.endsWith(' n ')).map((line) => Number(line.slice(0, 10)));

    expect(file.slice(xref).startsWith('xref\n0 9\n')).toBe(true);
    offsets.forEach((offset, index) => {
      expect(file.slice(offset).startsWith(`${String(index + 1)} 0 obj`)).toBe(true);
    });
  });

  it('starts a new page when the text reaches the bottom margin', () => {
    const file = ascii(makePdf('Longo', Array.from({ length: 80 }, (_, index) => ({ text: `Linha ${String(index)}`, style: 'regular' as const, size: 12, space: 0 }))));

    expect(file).toContain('/Count 2');
    expect(file).toContain('/Kids [7 0 R 9 0 R]');
  });
});
