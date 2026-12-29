import { afterEach, describe, expect, it, vi } from 'vitest';

import notebookDefault from '../../../../contracts/library/v1/notebook.default.json';
import { parseNotebookBody } from '../api/libraryContract';
import { notebookMarkdown, notebookPdf, saveFile } from './notebookExport';

const marks = parseNotebookBody(notebookDefault.body);

describe('downloading «Meu caderno» (library v1, reading 19)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('writes Markdown by text and chapter, each mark a quote with its colour, topic and note', () => {
    const markdown = notebookMarkdown(marks, '29 de dezembro de 2026');

    expect(markdown.startsWith('# Meu caderno\n\nExportado em 29 de dezembro de 2026.')).toBe(true);
    expect(markdown).toContain('## Solo vivo na prática\n\n### Por que solo vivo\n\n> o solo morto precisa de adubo sempre\n\n- Dúvida\n- Nota: E o solo vivo, precisa de quanto?\n- Este trecho mudou');
    expect(markdown).toContain('- Importante · Tópico: Solo é organismo');
    expect(markdown.endsWith('\n')).toBe(true);
    const [, second] = marks;
    const twoLines = second === undefined ? [] : [{ ...second, quote: 'um\ndois', note: '' }];

    expect(notebookMarkdown(twoLines, 'hoje')).toContain('> um\n> dois\n\n- Definição\n');
  });

  it('writes the same as a PDF', () => {
    const pdf = new TextDecoder().decode(notebookPdf(marks, 'hoje'));

    expect(pdf).toContain('(Meu caderno) Tj');
    expect(pdf).toContain('(Solo vivo na pr\\341tica) Tj');
    expect(pdf).toContain('(Nota: E o solo vivo, precisa de quanto?) Tj');
  });

  it('saves a file through a link to a blob, then lets the blob go', () => {
    vi.useFakeTimers();
    const create = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:caderno');
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      expect([this.download, this.href, this.isConnected]).toEqual(['meu-caderno.md', 'blob:caderno', true]);
    });

    saveFile('# Meu caderno', 'text/markdown', 'meu-caderno.md');
    expect(create).toHaveBeenCalledWith(expect.any(Blob));
    expect(click).toHaveBeenCalledOnce();
    expect(document.querySelector('a[download]')).toBeNull();
    expect(revoke).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
    expect(revoke).toHaveBeenCalledWith('blob:caderno');
  });
});
