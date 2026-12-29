import { describe, expect, it } from 'vitest';

import { emptyReport, imageBlock, paragraph } from './importModel';
import { cleanupLines, importSummary, pageRuns } from './importText';

const text = (report = emptyReport) => ({ title: 'T', author: '', source: 'pdf' as const, chapters: [{ title: 'C', blocks: [paragraph('uma palavra'), imageBlock(new Blob(['x']))] }], report });

describe('the review texts', () => {
  it('groups the pages that are only an image', () => {
    expect(pageRuns([31])).toBe('Página 31 é só imagem.');
    expect(pageRuns([33, 31, 32, 4, 4])).toBe('Páginas 4, 31 a 33 são só imagem.');
    expect(pageRuns([1, 3])).toBe('Páginas 1, 3 são só imagem.');
  });

  it('lists what the cleanup took out', () => {
    expect(cleanupLines(text())).toEqual([]);
    expect(cleanupLines(text({ blankPages: 1, repeatedLines: 2, pageNumbers: 3, hyphens: 1, repeatedImages: 2 }))).toEqual([
      '1 página em branco',
      'cabeçalhos e rodapés repetidos',
      'números de página e hifens de quebra de linha',
      'imagens repetidas em toda página, como logotipos',
    ]);
    expect(cleanupLines(text({ ...emptyReport, blankPages: 6, hyphens: 2 }))).toEqual(['6 páginas em branco', 'hifens de quebra de linha']);
  });

  it('sums up a read file', () => {
    expect(importSummary(text())).toBe('1 capítulo, 2 palavras e 1 imagem');
    expect(importSummary({ ...text(), chapters: [{ title: 'C', blocks: [paragraph('um')] }, { title: 'D', blocks: [paragraph('dois')] }] })).toBe('2 capítulos e 2 palavras');
    expect(importSummary({ ...text(), chapters: [{ title: 'C', blocks: [paragraph('um')] }] })).toBe('1 capítulo e 1 palavra');
  });
});
