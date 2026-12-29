import { describe, expect, it } from 'vitest';

import { type PdfRun, layOutPdf, linesOf } from './pdfLayout';

const run = (str: string, x: number, y: number, fontSize: number): PdfRun => ({ str, x, y, fontSize });

describe('linesOf', () => {
  it('sizes a line by its words, so a large bullet does not make it a heading', () => {
    const [line] = linesOf([run('•', 0, 700, 30), run(' ', 10, 700, 30), run('Controle Total:', 20, 700, 15), run('você gerencia tudo', 140, 700, 15)]);

    expect(line).toEqual({ text: '• Controle Total: você gerencia tudo', size: 15, y: 700 });
  });

  it('keeps the larger size on a tie, and the line size when no run holds a word', () => {
    expect(linesOf([run('ab', 0, 700, 15), run('cd', 20, 700, 30)])[0]?.size).toBe(30);
    expect(linesOf([run('•', 0, 700, 30), run('—', 20, 700, 15)])[0]?.size).toBe(30);
  });

  it('joins a hyphen set as a run of its own to the word before it', () => {
    expect(linesOf([run('otimizando o am', 0, 700, 15), run('-', 200, 700, 15)])[0]?.text).toBe('otimizando o am-');
  });
});

describe('layOutPdf', () => {
  it('makes chapters of the large titles only, with bullets set larger as body text', () => {
    const page = (runs: PdfRun[]) => ({ runs, pictures: [] });
    const body = Array.from({ length: 30 }, (_, at) => run(`Linha de texto comum número ${String(at)} da página`, 0, 600 - at * 18, 15));
    const layout = layOutPdf(
      [
        page([run('PLANTIO', 0, 760, 30), run('•', 0, 700, 30), run('Controle Total: você gerencia tudo', 20, 700, 15), ...body]),
        page([run('COLHEITA', 0, 760, 30), run('•', 0, 700, 30), run('Privacidade: longe de olhares', 20, 700, 15), ...body]),
      ],
      [],
    );

    expect(layout.flow.filter((item) => 'chapter' in item)).toEqual([{ chapter: 'PLANTIO' }, { chapter: 'COLHEITA' }]);
  });

  it('opens chapters at the size of the titles repeated over the pages, a little over the body, and at any larger one', () => {
    const page = (runs: PdfRun[]) => ({ runs, pictures: [] });
    const body = Array.from({ length: 20 }, (_, at) => run(`Linha de texto comum número ${String(at)} da página`, 0, 600 - at * 30, 24));
    const layout = layOutPdf(
      [
        page([run('GUIA DE CULTIVO', 0, 760, 55), ...body]),
        ...['Raízes fortes', 'Folhas e luz', 'Flores'].map((title) => page([run(title, 0, 760, 28), ...body])),
      ],
      [],
    );

    expect(layout.flow.filter((item) => 'chapter' in item)).toEqual([{ chapter: 'GUIA DE CULTIVO' }, { chapter: 'Raízes fortes' }, { chapter: 'Folhas e luz' }, { chapter: 'Flores' }]);
  });
});
