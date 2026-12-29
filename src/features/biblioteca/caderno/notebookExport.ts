import type { NotebookMark } from '../api/libraryContract';
import { markColorNames } from '../marks/markModel';
import { groupNotebook } from './notebookFilter';
import { makePdf, type PdfParagraph } from './simplePdf';

const changedNote = 'Este trecho mudou no texto depois que você o marcou.';

function details(mark: NotebookMark): string {
  return [markColorNames[mark.color], mark.topic === null ? null : `Tópico: ${mark.topic}`].filter((part) => part !== null).join(' · ');
}

/** «Meu caderno» as Markdown (library v1, reading 19): by text and chapter, each mark a quote with its colour, topic and note. */
export function notebookMarkdown(marks: readonly NotebookMark[], exportedOn: string): string {
  const lines = ['# Meu caderno', '', `Exportado em ${exportedOn}. Só você vê o que marcou na Biblioteca.`];

  for (const text of groupNotebook(marks)) {
    lines.push('', `## ${text.textTitle}`);
    for (const chapter of text.chapters) {
      lines.push('', `### ${chapter.chapterTitle}`);
      for (const mark of chapter.marks) {
        lines.push('', ...mark.quote.split('\n').map((line) => `> ${line}`), '', `- ${details(mark)}`);
        if (mark.note !== '') {
          lines.push(`- Nota: ${mark.note.replaceAll('\n', ' ')}`);
        }
        if (mark.changed) {
          lines.push(`- ${changedNote}`);
        }
      }
    }
  }
  return `${lines.join('\n')}\n`;
}

/** «Meu caderno» as a PDF made on the device (library v1, reading 19). */
export function notebookPdf(marks: readonly NotebookMark[], exportedOn: string): Uint8Array<ArrayBuffer> {
  const paragraphs: PdfParagraph[] = [
    { text: 'Meu caderno', style: 'bold', size: 22, space: 0 },
    { text: `Exportado em ${exportedOn}. Só você vê o que marcou na Biblioteca.`, style: 'regular', size: 10, space: 4 },
  ];

  for (const text of groupNotebook(marks)) {
    paragraphs.push({ text: text.textTitle, style: 'bold', size: 16, space: 18 });
    for (const chapter of text.chapters) {
      paragraphs.push({ text: chapter.chapterTitle, style: 'bold', size: 12, space: 10 });
      for (const mark of chapter.marks) {
        paragraphs.push({ text: `“${mark.quote}”`, style: 'italic', size: 11, space: 8, indent: 12 });
        paragraphs.push({ text: details(mark), style: 'regular', size: 9, space: 2, indent: 12 });
        if (mark.note !== '') {
          paragraphs.push({ text: `Nota: ${mark.note}`, style: 'regular', size: 10, space: 2, indent: 12 });
        }
        if (mark.changed) {
          paragraphs.push({ text: changedNote, style: 'regular', size: 9, space: 2, indent: 12 });
        }
      }
    }
  }
  return makePdf('Meu caderno', paragraphs);
}

/** Saves `content` on the device as `fileName`, through a link to a blob of it. */
export function saveFile(content: BlobPart, type: string, fileName: string): void {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');

  link.href = url;
  link.download = fileName;
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}
