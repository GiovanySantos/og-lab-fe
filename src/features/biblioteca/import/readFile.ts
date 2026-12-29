import { type ImportedText, ImportRefusedError, importLimits, megabytes, tidy } from './importModel';

/** The formats the Biblioteca reads (the owner, 2026-12-28), by extension, with their label. */
export const importFormats = [
  { extension: 'pdf', label: 'PDF' },
  { extension: 'epub', label: 'EPUB' },
  { extension: 'docx', label: 'DOCX' },
  { extension: 'txt', label: 'TXT' },
  { extension: 'md', label: 'Markdown' },
] as const;

/** What the file input offers: the extensions and their usual types. */
export const importAccept = '.pdf,.epub,.docx,.txt,.md,.markdown,application/pdf,application/epub+zip,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown';

export type ImportFormat = (typeof importFormats)[number]['extension'];

/** The file's format by its extension (`.markdown` is Markdown), or `null` for any other. */
export function formatOf(name: string): ImportFormat | null {
  const extension = name.toLowerCase().split('.').pop() ?? '';
  const known = importFormats.find((format) => format.extension === extension);
  return known?.extension ?? (extension === 'markdown' ? 'md' : null);
}

/** The file's name without its extension, as a title until the file says one. */
export function titleOfName(name: string): string {
  return tidy(name.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ')) || 'Texto sem título';
}

/**
 * Reads a file the Professor chose, on the device, into chapters and blocks (or refuses it in
 * pt-BR). Each format's reader loads only when a file of it is chosen, so the shelf and the
 * reader never download pdf.js or mammoth.
 */
export async function readImportFile(file: File, maxBytes: number = importLimits.fileBytes.phone, onPage?: (page: number, pages: number) => void): Promise<ImportedText> {
  const format = formatOf(file.name);
  if (format === null) {
    throw new ImportRefusedError('A Biblioteca lê só PDF, EPUB, DOCX, TXT e Markdown.');
  }
  if (file.size === 0) {
    throw new ImportRefusedError('O arquivo está vazio.');
  }
  if (file.size > maxBytes) {
    const onComputer = maxBytes < importLimits.fileBytes.computer ? ` No computador, o limite é ${megabytes(importLimits.fileBytes.computer)}.` : '';
    throw new ImportRefusedError(`O arquivo passa de ${megabytes(maxBytes)}. Divida-o e envie em partes.${onComputer}`);
  }
  const title = titleOfName(file.name);
  switch (format) {
    case 'pdf':
      return (await import('./readPdf')).readPdf(file, title, onPage);
    case 'docx':
      return (await import('./readDocx')).readDocx(file, title);
    case 'epub':
      return (await import('./readEpub')).readEpub(new Uint8Array(await file.arrayBuffer()), title);
    case 'txt':
      return (await import('./readPlain')).readTxt(new Uint8Array(await file.arrayBuffer()), title);
    case 'md':
      return (await import('./readPlain')).readMarkdown(new Uint8Array(await file.arrayBuffer()), title);
  }
}
