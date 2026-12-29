/** One run of text on a test page, at `x`, `y` (points from the bottom left) in Helvetica. */
export interface PdfText {
  readonly x: number;
  readonly y: number;
  readonly size: number;
  readonly text: string;
}

/** One image painted on a test page: `name` shares one image between pages, as a logo does. */
export interface PdfImage {
  readonly name: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  /** Pixels across and down; the image is one flat colour. */
  readonly pixels?: number;
  readonly rgb?: readonly [number, number, number];
}

export interface PdfPage {
  readonly texts?: readonly PdfText[];
  readonly images?: readonly PdfImage[];
}

export interface PdfDocument {
  readonly pages: readonly PdfPage[];
  readonly title?: string;
  /** Bookmarks, each to a page counted from 1. */
  readonly outline?: readonly { readonly title: string; readonly page: number }[];
}

const escapePdf = (value: string) => value.replace(/[\\()]/g, (char) => `\\${char}`);

/** Latin-1 bytes of a string whose characters are all under U+0100. */
function latin1(value: string): Uint8Array {
  return Uint8Array.from(Array.from(value), (char) => char.charCodeAt(0) & 0xff);
}

/**
 * Writes a small, valid PDF for the tests of the PDF reader: pages of Helvetica text runs in
 * WinAnsi (so «ç» and «ã» survive), flat-colour images shared by name, an Info title and an
 * outline. Nothing here is production code.
 */
export function makePdf(document: PdfDocument): Uint8Array {
  const objects: (string | Uint8Array)[] = [];
  const add = (body: string | Uint8Array) => {
    objects.push(body);
    return objects.length;
  };
  const catalog = add('');
  const pagesId = add('');
  const font = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const images = new Map<string, number>();

  for (const page of document.pages) {
    for (const image of page.images ?? []) {
      if (!images.has(image.name)) {
        const side = image.pixels ?? 4;
        const [r, g, b] = image.rgb ?? [40, 120, 60];
        const data = new Uint8Array(side * side * 3);
        for (let index = 0; index < side * side; index += 1) {
          data.set([r, g, b], index * 3);
        }
        const head = latin1(`<< /Type /XObject /Subtype /Image /Width ${String(side)} /Height ${String(side)} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Length ${String(data.length)} >>\nstream\n`);
        const tail = latin1('\nendstream');
        const body = new Uint8Array(head.length + data.length + tail.length);
        body.set(head, 0);
        body.set(data, head.length);
        body.set(tail, head.length + data.length);
        images.set(image.name, add(body));
      }
    }
  }

  const pageIds: number[] = [];
  for (const page of document.pages) {
    const drawn = (page.images ?? [])
      .map((image) => `q ${String(image.width)} 0 0 ${String(image.height)} ${String(image.x)} ${String(image.y)} cm /${image.name} Do Q`)
      .join('\n');
    const written = (page.texts ?? [])
      .map((run) => `BT /F1 ${String(run.size)} Tf ${String(run.x)} ${String(run.y)} Td (${escapePdf(run.text)}) Tj ET`)
      .join('\n');
    const content = latin1(`${drawn}\n${written}`);
    const stream = add(new Uint8Array([...latin1(`<< /Length ${String(content.length)} >>\nstream\n`), ...content, ...latin1('\nendstream')]));
    const xobjects = (page.images ?? []).map((image) => `/${image.name} ${String(images.get(image.name))} 0 R`).join(' ');
    pageIds.push(add(`<< /Type /Page /Parent ${String(pagesId)} 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 ${String(font)} 0 R >> /XObject << ${xobjects} >> >> /Contents ${String(stream)} 0 R >>`));
  }

  let outlineEntry = '';
  const outline = document.outline ?? [];
  if (outline.length > 0) {
    const root = add('');
    const ids = outline.map(() => add(''));
    outline.forEach((entry, index) => {
      const links = [
        index > 0 ? `/Prev ${String(ids[index - 1])} 0 R` : '',
        index < ids.length - 1 ? `/Next ${String(ids[index + 1])} 0 R` : '',
      ].join(' ');
      objects[(ids[index] ?? 0) - 1] = `<< /Title (${escapePdf(entry.title)}) /Parent ${String(root)} 0 R ${links} /Dest [${String(pageIds[entry.page - 1])} 0 R /XYZ 0 842 0] >>`;
    });
    objects[root - 1] = `<< /Type /Outlines /First ${String(ids[0])} 0 R /Last ${String(ids[ids.length - 1])} 0 R /Count ${String(ids.length)} >>`;
    outlineEntry = ` /Outlines ${String(root)} 0 R`;
  }

  objects[catalog - 1] = `<< /Type /Catalog /Pages ${String(pagesId)} 0 R${outlineEntry} >>`;
  objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${String(id)} 0 R`).join(' ')}] /Count ${String(pageIds.length)} >>`;
  const info = document.title === undefined ? null : add(`<< /Title (${escapePdf(document.title)}) >>`);

  const chunks: Uint8Array[] = [latin1('%PDF-1.4\n')];
  let offset = chunks[0]?.length ?? 0;
  const offsets: number[] = [];
  objects.forEach((body, index) => {
    offsets.push(offset);
    const bytes = typeof body === 'string' ? latin1(body) : body;
    const chunk = new Uint8Array([...latin1(`${String(index + 1)} 0 obj\n`), ...bytes, ...latin1('\nendobj\n')]);
    chunks.push(chunk);
    offset += chunk.length;
  });
  const xref = [`xref\n0 ${String(objects.length + 1)}\n0000000000 65535 f \n`, ...offsets.map((at) => `${String(at).padStart(10, '0')} 00000 n \n`)].join('');
  const trailer = `trailer\n<< /Size ${String(objects.length + 1)} /Root ${String(catalog)} 0 R${info === null ? '' : ` /Info ${String(info)} 0 R`} >>\nstartxref\n${String(offset)}\n%%EOF\n`;
  chunks.push(latin1(xref + trailer));

  const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const pdf = new Uint8Array(total);
  let at = 0;
  for (const chunk of chunks) {
    pdf.set(chunk, at);
    at += chunk.length;
  }
  return pdf;
}
