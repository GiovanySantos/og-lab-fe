/**
 * A small PDF writer for «Baixar caderno» (library v1, reading 19): text only, in the PDF's
 * standard Helvetica faces with WinAnsi encoding, so the file needs no font, no library and no
 * network, and is made on the device. Characters WinAnsi lacks are written as «?».
 */

export type PdfStyle = 'regular' | 'bold' | 'italic';

export interface PdfParagraph {
  readonly text: string;
  readonly style: PdfStyle;
  readonly size: number;
  /** Points of space above the paragraph. */
  readonly space: number;
  /** Points the paragraph is indented by. */
  readonly indent?: number;
}

/** The advance widths, in thousandths of the size, of WinAnsi codes 32 to 255 (Helvetica, also its oblique). */
const regularWidths = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278,
  556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556,
  1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778,
  667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556,
  333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556,
  556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584, 761,
  556, 0, 222, 556, 333, 1000, 556, 556, 333, 1000, 667, 333, 1000, 0, 611, 0,
  0, 222, 222, 333, 333, 350, 556, 1000, 333, 1000, 500, 333, 944, 0, 500, 667,
  278, 333, 556, 556, 556, 556, 260, 556, 333, 737, 370, 556, 584, 333, 737, 333,
  400, 584, 333, 333, 333, 556, 537, 278, 333, 333, 365, 556, 834, 834, 834, 611,
  667, 667, 667, 667, 667, 667, 1000, 722, 667, 667, 667, 667, 278, 278, 278, 278,
  722, 722, 778, 778, 778, 778, 778, 584, 778, 722, 722, 722, 722, 667, 667, 611,
  556, 556, 556, 556, 556, 556, 889, 500, 556, 556, 556, 556, 278, 278, 278, 278,
  556, 556, 556, 556, 556, 556, 556, 584, 611, 556, 556, 556, 556, 500, 556, 500,
];

/** The same for Helvetica-Bold. */
const boldWidths = [
  278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278,
  556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611,
  975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778,
  667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556,
  333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611,
  611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584, 761,
  556, 0, 278, 556, 500, 1000, 556, 556, 333, 1000, 667, 333, 1000, 0, 611, 0,
  0, 278, 278, 500, 500, 350, 556, 1000, 333, 1000, 556, 333, 944, 0, 500, 667,
  278, 333, 556, 556, 556, 556, 280, 556, 333, 737, 370, 556, 584, 333, 737, 333,
  400, 584, 333, 333, 333, 611, 556, 278, 333, 333, 365, 556, 834, 834, 834, 611,
  722, 722, 722, 722, 722, 722, 1000, 722, 667, 667, 667, 667, 278, 278, 278, 278,
  722, 722, 778, 778, 778, 778, 778, 584, 778, 722, 722, 722, 722, 667, 667, 611,
  556, 556, 556, 556, 556, 556, 889, 556, 556, 556, 556, 556, 278, 278, 278, 278,
  611, 611, 611, 611, 611, 611, 611, 584, 611, 611, 611, 611, 611, 556, 611, 556,
];

/** WinAnsi's codes 128 to 159 that hold a character, by that character. */
const winAnsiHigh = new Map<string, number>([
  ['€', 128], ['‚', 130], ['ƒ', 131], ['„', 132], ['…', 133], ['†', 134], ['‡', 135], ['ˆ', 136], ['‰', 137],
  ['Š', 138], ['‹', 139], ['Œ', 140], ['Ž', 142], ['‘', 145], ['’', 146], ['“', 147], ['”', 148], ['•', 149],
  ['–', 150], ['—', 151], ['˜', 152], ['™', 153], ['š', 154], ['›', 155], ['œ', 156], ['ž', 158], ['Ÿ', 159],
]);

const QUESTION_MARK = 63;

/** The WinAnsi code of a character, 63 («?») for one it lacks. */
export function winAnsiCode(character: string): number {
  const point = character.codePointAt(0) ?? QUESTION_MARK;
  if ((point >= 32 && point <= 126) || (point >= 160 && point <= 255)) {
    return point;
  }
  return winAnsiHigh.get(character) ?? QUESTION_MARK;
}

const PAGE_WIDTH = 595;
const PAGE_HEIGHT = 842;
const MARGIN = 56;
const fontNames: Record<PdfStyle, string> = { regular: 'F1', bold: 'F2', italic: 'F3' };

function widthOf(text: string, style: PdfStyle, size: number): number {
  const widths = style === 'bold' ? boldWidths : regularWidths;
  return Array.from(text).reduce((sum, character) => sum + (widths[winAnsiCode(character) - 32] ?? 0), 0) * (size / 1000);
}

/** The paragraph's lines no wider than `width`: by words, and a word wider than a line by characters. */
export function wrapText(text: string, style: PdfStyle, size: number, width: number): readonly string[] {
  const lines: string[] = [];
  for (const source of text.split('\n')) {
    let line = '';
    for (const word of source.split(/\s+/).filter((each) => each !== '')) {
      const joined = line === '' ? word : `${line} ${word}`;
      if (widthOf(joined, style, size) <= width) {
        line = joined;
        continue;
      }
      if (line !== '') {
        lines.push(line);
      }
      line = '';
      for (const character of Array.from(word)) {
        if (line !== '' && widthOf(line + character, style, size) > width) {
          lines.push(line);
          line = '';
        }
        line += character;
      }
    }
    lines.push(line);
  }
  return lines;
}

/** A PDF string's body: ASCII, with the parentheses, the backslash and every code past 126 escaped. */
function pdfString(text: string): string {
  return Array.from(text)
    .map((character) => {
      const code = winAnsiCode(character);
      if (code === 40 || code === 41 || code === 92) {
        return `\\${character}`;
      }
      return code > 126 ? `\\${code.toString(8).padStart(3, '0')}` : String.fromCharCode(code);
    })
    .join('');
}

/** The PDF of the paragraphs, on A4 pages, as bytes. */
export function makePdf(title: string, paragraphs: readonly PdfParagraph[]): Uint8Array<ArrayBuffer> {
  const pages: string[][] = [[]];
  let y = PAGE_HEIGHT - MARGIN;

  for (const paragraph of paragraphs) {
    const indent = paragraph.indent ?? 0;
    const leading = paragraph.size * 1.4;
    y -= paragraph.space;
    for (const line of wrapText(paragraph.text, paragraph.style, paragraph.size, PAGE_WIDTH - 2 * MARGIN - indent)) {
      if (y - leading < MARGIN) {
        pages.push([]);
        y = PAGE_HEIGHT - MARGIN;
      }
      y -= leading;
      pages.at(-1)?.push(`BT /${fontNames[paragraph.style]} ${String(paragraph.size)} Tf ${String(MARGIN + indent)} ${y.toFixed(2)} Td (${pdfString(line)}) Tj ET`);
    }
  }

  const objects: string[] = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Kids [${pages.map((_, index) => `${String(7 + index * 2)} 0 R`).join(' ')}] /Count ${String(pages.length)} >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique /Encoding /WinAnsiEncoding >>',
    `<< /Title (${pdfString(title)}) >>`,
  ];
  pages.forEach((commands, index) => {
    const stream = commands.join('\n');
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${String(PAGE_WIDTH)} ${String(PAGE_HEIGHT)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> /Contents ${String(8 + index * 2)} 0 R >>`,
      `<< /Length ${String(stream.length)} >>\nstream\n${stream}\nendstream`,
    );
  });

  let file = '%PDF-1.4\n';
  const offsets = objects.map((body, index) => {
    const offset = file.length;
    file += `${String(index + 1)} 0 obj\n${body}\nendobj\n`;
    return offset;
  });
  const xref = file.length;
  file += `xref\n0 ${String(objects.length + 1)}\n0000000000 65535 f \n${offsets.map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')}`;
  file += `trailer\n<< /Size ${String(objects.length + 1)} /Root 1 0 R /Info 6 0 R >>\nstartxref\n${String(xref)}\n%%EOF\n`;
  return new TextEncoder().encode(file);
}
