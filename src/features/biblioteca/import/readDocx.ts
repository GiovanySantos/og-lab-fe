import type { Emphasis } from '../api/libraryContract';
import { type DraftBlock, type FlowItem, type ImportedText, ImportRefusedError, chaptersOf, checkLimits, emptyReport, imageBlock, tidy } from './importModel';
import { type MarkupElement, type MarkupNode, findAll, parseMarkup, textOf } from './markupTree';
import { resolvePath } from './readEpub';
import { readZip } from './zip';

/*
 * Reads a DOCX on the device, straight from its WordprocessingML (a zip of XML), with no
 * converter: paragraphs and their bold and italic runs, headings by their built-in style
 * («heading 1», …, whatever the language Word shows them in) or outline level, quotes, bulleted
 * and numbered lists, tables row by row, and the images the document holds. Images it only
 * links to are never fetched. The title and author come from `docProps/core.xml`.
 */

const child = (element: MarkupElement | undefined, name: string) =>
  element?.children.find((node): node is MarkupElement => typeof node !== 'string' && node.name === name);
const children = (element: MarkupElement, name: string) => element.children.filter((node): node is MarkupElement => typeof node !== 'string' && node.name === name);
const valueOf = (element: MarkupElement | undefined) => element?.attributes.get('val');
const isOn = (element: MarkupElement | undefined) => element !== undefined && !['0', 'false', 'off', 'none'].includes(valueOf(element) ?? 'true');

const imageTypes: Readonly<Record<string, string>> = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp' };

interface StyleInfo {
  readonly level: number | null;
  readonly quote: boolean;
  readonly title: boolean;
  readonly caption: boolean;
  readonly list: boolean;
}

/** What each paragraph style means here, by its id. */
function readStyles(xml: string | null): Map<string, StyleInfo> {
  const styles = new Map<string, StyleInfo>();
  if (xml === null) {
    return styles;
  }
  for (const style of findAll(parseMarkup(xml), 'style')) {
    const name = (valueOf(child(style, 'name')) ?? '').toLowerCase();
    const heading = /^heading\s*(\d)$/.exec(name);
    const outline = valueOf(child(child(style, 'ppr'), 'outlinelvl'));
    styles.set(style.attributes.get('styleid') ?? '', {
      level: heading?.[1] !== undefined ? Number(heading[1]) : outline !== undefined && Number(outline) < 9 ? Number(outline) + 1 : null,
      quote: /quote|citação|cita/.test(name),
      title: name === 'title',
      caption: name === 'caption',
      list: child(child(style, 'ppr'), 'numpr') !== undefined,
    });
  }
  return styles;
}

/** Whether each list (`numId`) at each level is numbered, from `word/numbering.xml`. */
function readNumbering(xml: string | null): (numId: string, level: string) => boolean {
  if (xml === null) {
    return () => false;
  }
  const root = parseMarkup(xml);
  const abstracts = new Map(findAll(root, 'abstractnum').map((abstract) => [abstract.attributes.get('abstractnumid') ?? '', abstract]));
  const nums = new Map(findAll(root, 'num').map((num) => [num.attributes.get('numid') ?? '', valueOf(child(num, 'abstractnumid')) ?? '']));
  return (numId, level) => {
    const abstract = abstracts.get(nums.get(numId) ?? '');
    const format = abstract === undefined ? undefined : valueOf(child(children(abstract, 'lvl').find((lvl) => lvl.attributes.get('ilvl') === level), 'numfmt'));
    return format !== undefined && format !== 'bullet' && format !== 'none';
  };
}

interface Paragraph {
  readonly text: string;
  readonly emphasis: readonly Emphasis[];
  readonly images: readonly string[];
}

/** A paragraph's runs: their text, bold and italic, and the relationship ids of its images. */
function readParagraph(paragraph: MarkupElement): Paragraph {
  let text = '';
  const spans: Emphasis[] = [];
  const images: string[] = [];
  const walk = (node: MarkupNode) => {
    if (typeof node === 'string') {
      return;
    }
    if (node.name === 'r') {
      const properties = child(node, 'rpr');
      const start = text.length;
      for (const part of node.children) {
        if (typeof part === 'string') {
          continue;
        }
        if (part.name === 't') {
          text += textOf(part);
        } else if (part.name === 'tab' || part.name === 'br' || part.name === 'cr') {
          text += ' ';
        } else {
          for (const blip of [...findAll(part, 'blip'), ...findAll(part, 'imagedata')]) {
            const id = blip.attributes.get('embed') ?? blip.attributes.get('id');
            if (id !== undefined) {
              images.push(id);
            }
          }
        }
      }
      if (text.length > start) {
        if (isOn(child(properties, 'b'))) {
          spans.push({ start, end: text.length, style: 'bold' });
        }
        if (isOn(child(properties, 'i'))) {
          spans.push({ start, end: text.length, style: 'italic' });
        }
      }
      return;
    }
    if (node.name === 'ppr' || node.name === 'del' || node.name === 'movefrom') {
      return;
    }
    node.children.forEach(walk);
  };
  paragraph.children.forEach(walk);
  return tidySpans(text, spans, images);
}

/** The paragraph's text with its whitespace folded, and its spans moved and joined to match. */
function tidySpans(raw: string, spans: readonly Emphasis[], images: readonly string[]): Paragraph {
  // Map each raw offset to its offset in the folded text.
  const map: number[] = [];
  let text = '';
  for (let at = 0; at < raw.length; at += 1) {
    const char = raw.charAt(at);
    const space = /\s/.test(char);
    if (space && (text === '' || text.endsWith(' '))) {
      map.push(text.length);
      continue;
    }
    map.push(text.length);
    text += space ? ' ' : char;
  }
  map.push(text.length);
  const trimmed = text.trimEnd();
  const emphasis: Emphasis[] = [];
  for (const span of spans.toSorted((a, b) => a.start - b.start)) {
    const start = map[span.start] ?? 0;
    let end = Math.min(map[span.end] ?? 0, trimmed.length);
    while (end > start && trimmed.charAt(end - 1) === ' ') {
      end -= 1;
    }
    const previous = emphasis.findLast((kept) => kept.style === span.style);
    if (start >= end) {
      continue;
    }
    if (previous !== undefined && start <= previous.end + 1) {
      emphasis[emphasis.lastIndexOf(previous)] = { ...previous, end: Math.max(previous.end, end) };
    } else {
      emphasis.push({ start, end, style: span.style });
    }
  }
  return { text: trimmed, emphasis: emphasis.toSorted((a, b) => a.start - b.start), images };
}

export async function readDocx(file: Blob, fileTitle: string): Promise<ImportedText> {
  const entries = readZip(new Uint8Array(await file.arrayBuffer()));
  const decode = (path: string) => {
    const entry = entries.get(path);
    return entry === undefined ? null : new TextDecoder().decode(entry);
  };
  const documentXml = decode('word/document.xml');
  if (documentXml === null) {
    throw new ImportRefusedError('Não conseguimos ler este DOCX. Ele pode estar danificado.');
  }
  const styles = readStyles(decode('word/styles.xml'));
  const numbered = readNumbering(decode('word/numbering.xml'));
  const relationships = new Map(
    findAll(parseMarkup(decode('word/_rels/document.xml.rels') ?? ''), 'relationship')
      .filter((relationship) => relationship.attributes.get('targetmode') !== 'External')
      .map((relationship) => [relationship.attributes.get('id') ?? '', resolvePath('word/document.xml', relationship.attributes.get('target') ?? '')]),
  );
  const imageOf = (id: string) => {
    const path = relationships.get(id);
    const entry = path === undefined ? undefined : entries.get(path);
    const type = imageTypes[path?.split('.').pop()?.toLowerCase() ?? ''];
    return entry === undefined || type === undefined ? null : new Blob([new Uint8Array(entry)], { type });
  };

  const core = decode('docProps/core.xml');
  const properties = core === null ? null : parseMarkup(core);
  const property = (name: string) => (properties === null ? '' : tidy(findAll(properties, name).map(textOf).join(' ')));
  let title = property('title');

  const body = findAll(parseMarkup(documentXml), 'body')[0];
  type Read = { readonly heading: number | null; readonly kind: DraftBlock['kind']; readonly paragraph: Paragraph; readonly caption: boolean };
  const read: Read[] = [];
  const walk = (element: MarkupElement) => {
    for (const node of element.children) {
      if (typeof node === 'string') {
        continue;
      }
      if (node.name === 'p') {
        const properties = child(node, 'ppr');
        const style = styles.get(valueOf(child(properties, 'pstyle')) ?? '');
        const outline = valueOf(child(properties, 'outlinelvl'));
        const numPr = child(properties, 'numpr');
        const paragraph = readParagraph(node);
        if (style?.title === true) {
          title ||= paragraph.text;
          continue;
        }
        const listed = (numPr !== undefined && valueOf(child(numPr, 'numid')) !== '0') || style?.list === true;
        const kind = listed ? (numbered(valueOf(child(numPr, 'numid')) ?? '', valueOf(child(numPr, 'ilvl')) ?? '0') ? 'orderedList' : 'list') : style?.quote === true ? 'quote' : 'paragraph';
        const heading = outline !== undefined && Number(outline) < 9 ? Number(outline) + 1 : (style?.level ?? null);
        read.push({ heading, kind, paragraph, caption: style?.caption === true });
      } else if (node.name === 'tbl') {
        for (const row of findAll(node, 'tr')) {
          const cells = children(row, 'tc').map((cell) => tidy(findAll(cell, 'p').map((paragraph) => readParagraph(paragraph).text).join(' '))).filter((cell) => cell !== '');
          if (cells.length > 0) {
            read.push({ heading: null, kind: 'paragraph', paragraph: { text: cells.join(' · '), emphasis: [], images: [] }, caption: false });
          }
        }
      } else if (node.name === 'sdt' || node.name === 'sdtcontent' || node.name === 'customxml' || node.name === 'ins') {
        walk(node);
      }
    }
  };
  if (body !== undefined) {
    walk(body);
  }

  const levels = [...new Set(read.flatMap((entry) => (entry.heading !== null && entry.paragraph.text !== '' ? [entry.heading] : [])))].toSorted((a, b) => a - b);
  const [chapterLevel, titleLevel] = levels;
  const flow: FlowItem[] = [];
  for (const entry of read) {
    const { text, emphasis, images } = entry.paragraph;
    const last = flow.at(-1);
    if (entry.caption && last !== undefined && !('chapter' in last) && last.kind === 'image' && last.text === '' && text !== '') {
      flow[flow.length - 1] = imageBlock(last.image ?? new Blob(), text);
      continue;
    }
    if (text !== '') {
      if (entry.heading !== null) {
        flow.push(entry.heading === chapterLevel ? { chapter: text } : { kind: entry.heading === titleLevel ? 'heading2' : 'heading3', text, emphasis: [], image: null });
      } else if ((entry.kind === 'list' || entry.kind === 'orderedList') && last !== undefined && !('chapter' in last) && last.kind === entry.kind) {
        flow[flow.length - 1] = { ...last, text: `${last.text}\n${text}` };
      } else {
        flow.push({ kind: entry.kind, text, emphasis: entry.kind === 'paragraph' || entry.kind === 'quote' ? emphasis : [], image: null });
      }
    }
    for (const id of images) {
      const blob = imageOf(id);
      if (blob !== null) {
        flow.push(imageBlock(blob));
      }
    }
  }
  title ||= fileTitle;
  return checkLimits({ title, author: property('creator'), source: 'docx', chapters: chaptersOf(flow, title), report: emptyReport });
}
