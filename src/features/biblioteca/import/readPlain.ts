import { fromMarkup } from '../emphasisMarkup';
import { cleanText } from '../editor/editorBlocks';
import { type FlowItem, type ImportedText, chaptersOf, checkLimits, emptyReport, tidy } from './importModel';

/** The file's text, as UTF-8, or as Windows-1252 when it is not valid UTF-8 (an old TXT). */
export function decodeText(bytes: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^\uFEFF/, '');
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

const chapterLine = /^(?:cap[íi]tulo|parte|chapter|part|livro)\s+[\p{L}\p{N}]+\b.{0,150}$/iu;

/**
 * Reads a TXT: paragraphs are separated by blank lines (or are single lines, when the file has
 * no blank line), and a short line such as «Capítulo 3» or «Parte II: o solo», alone in its
 * paragraph, starts a chapter.
 */
export function readTxt(bytes: Uint8Array, fileTitle: string): ImportedText {
  const text = cleanText(decodeText(bytes));
  const hasBlank = /\n\s*\n/.test(text);
  const chunks = (hasBlank ? text.split(/\n\s*\n/) : text.split('\n')).map(tidy).filter((chunk) => chunk !== '');
  const flow: FlowItem[] = chunks.map((chunk) => (chapterLine.test(chunk) ? { chapter: chunk } : { kind: 'paragraph', text: chunk, emphasis: [], image: null }));
  return checkLimits({ title: fileTitle, author: '', source: 'txt', chapters: chaptersOf(flow, fileTitle), report: emptyReport });
}

/** A Markdown line's inline marks as the library's: `**bold**`, `*italic*` and `_italic_`; links keep their text. */
function inline(value: string) {
  const plain = value
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/__([^_]+)__/g, '**$1**')
    .replace(/(^|[^\p{L}\p{N}_])_([^_]+)_(?=$|[^\p{L}\p{N}_])/gu, '$1*$2*');
  return fromMarkup(tidy(plain));
}

/**
 * Reads Markdown: the highest heading level used (`#`, `##`, …) starts a chapter, the next one
 * is a «Título» and the deeper ones a «Subtítulo»; `>` is a quote, `-`/`*`/`+` and `1.` lists;
 * blank lines end a paragraph; code fences become paragraphs. Images point to files the
 * Markdown does not hold, so they cannot come with it: the Professor adds them in the editor.
 */
export function readMarkdown(bytes: Uint8Array, fileTitle: string): ImportedText {
  const lines = cleanText(decodeText(bytes)).split('\n');
  const levels = [...new Set(lines.flatMap((line) => /^(#{1,6})\s+\S/.exec(line)?.[1]?.length ?? []))].toSorted((a, b) => a - b);
  const [chapterLevel, titleLevel] = levels;
  const flow: FlowItem[] = [];
  let paragraphLines: string[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  let quote: string[] = [];
  let fence: string[] | null = null;

  const flush = () => {
    if (paragraphLines.length > 0) {
      const read = inline(paragraphLines.join(' '));
      if (read.text !== '') {
        flow.push({ kind: 'paragraph', ...read, image: null });
      }
      paragraphLines = [];
    }
    if (list !== null) {
      const items = list.items.map((item) => inline(item).text).filter((item) => item !== '');
      if (items.length > 0) {
        flow.push({ kind: list.ordered ? 'orderedList' : 'list', text: items.join('\n'), emphasis: [], image: null });
      }
      list = null;
    }
    if (quote.length > 0) {
      const text = quote.map((line) => inline(line).text).filter((line) => line !== '').join('\n');
      if (text !== '') {
        flow.push({ kind: 'quote', text, emphasis: [], image: null });
      }
      quote = [];
    }
  };

  for (const line of lines) {
    if (fence !== null) {
      if (/^\s*(```|~~~)/.test(line)) {
        const text = tidy(fence.join(' '));
        if (text !== '') {
          flow.push({ kind: 'paragraph', text, emphasis: [], image: null });
        }
        fence = null;
      } else {
        fence.push(line);
      }
      continue;
    }
    if (/^\s*(```|~~~)/.test(line)) {
      flush();
      fence = [];
      continue;
    }
    const heading = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line);
    const bullet = /^\s*(?:[-*+]|(\d+)[.)])\s+(.*)$/.exec(line);
    const quoted = /^\s*>\s?(.*)$/.exec(line);
    if (heading !== null) {
      flush();
      const text = inline(heading[2] ?? '').text;
      const level = heading[1]?.length;
      if (text !== '') {
        flow.push(level === chapterLevel ? { chapter: text } : { kind: level === titleLevel ? 'heading2' : 'heading3', text, emphasis: [], image: null });
      }
    } else if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) {
      flush();
    } else if (bullet !== null) {
      const ordered = bullet[1] !== undefined;
      if (paragraphLines.length > 0 || quote.length > 0 || (list !== null && list.ordered !== ordered)) {
        flush();
      }
      list ??= { ordered, items: [] };
      list.items.push(bullet[2] ?? '');
    } else if (quoted !== null) {
      if (paragraphLines.length > 0 || list !== null) {
        flush();
      }
      quote.push(quoted[1] ?? '');
    } else if (line.trim() === '') {
      flush();
    } else if (list !== null && /^\s+\S/.test(line)) {
      const last = list.items.length - 1;
      list.items[last] = `${list.items[last] ?? ''} ${line.trim()}`;
    } else {
      if (list !== null || quote.length > 0) {
        flush();
      }
      paragraphLines.push(line);
    }
  }
  if (fence !== null) {
    flow.push({ kind: 'paragraph', text: tidy(fence.join(' ')), emphasis: [], image: null });
  }
  flush();
  return checkLimits({ title: fileTitle, author: '', source: 'md', chapters: chaptersOf(flow.filter((item) => 'chapter' in item || item.text !== ''), fileTitle), report: emptyReport });
}
