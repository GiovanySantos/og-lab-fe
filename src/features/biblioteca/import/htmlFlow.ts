import type { Emphasis } from '../api/libraryContract';
import { type DraftBlock, type FlowItem, imageBlock, tidy } from './importModel';
import { type MarkupElement, type MarkupNode, findAll, textOf } from './markupTree';

/*
 * The library's flow from the HTML of an EPUB page or of mammoth's DOCX: the highest heading
 * level the document uses starts a chapter, the next one is a «Título» and the deeper ones a
 * «Subtítulo»; paragraphs keep their bold and italic; quotes, lists and images keep their kind;
 * a table's rows become paragraphs; everything else is read for the text inside it.
 */

const headingLevel = (name: string) => (/^h[1-6]$/.test(name) ? Number(name.slice(1)) : null);
const blockNames = new Set(['p', 'div', 'section', 'article', 'main', 'body', 'html', 'blockquote', 'ul', 'ol', 'li', 'table', 'tr', 'figure', 'figcaption', 'pre', 'header', 'footer', 'aside', 'nav', 'dl', 'dt', 'dd', 'hr', '#root']);
const styles: Readonly<Record<string, Emphasis['style']>> = { b: 'bold', strong: 'bold', i: 'italic', em: 'italic', cite: 'italic' };

/**
 * The style an element sets: its tag's, unless its `style` says otherwise. Pasted HTML sets
 * bold and italic in `style` (Google Docs wraps a whole copy in `<b style="font-weight:normal">`
 * and marks each bold run as a `<span style="font-weight:700">`).
 */
function styleOf(node: MarkupElement): Emphasis['style'] | undefined {
  const css = (node.attributes.get('style') ?? '').toLowerCase().replace(/\s+/g, '');
  const weight = /font-weight:(\w+)/.exec(css)?.[1];
  if (weight !== undefined) {
    return weight === 'bold' || weight === 'bolder' || Number(weight) >= 600 ? 'bold' : css.includes('font-style:italic') ? 'italic' : undefined;
  }
  return css.includes('font-style:italic') ? 'italic' : styles[node.name];
}

/** Resolves an image's `src` to its bytes, or `null` when the file does not hold it. */
export type ImageSource = (src: string) => Blob | null;

/** The levels the document's headings use, highest first. */
export function headingLevels(root: MarkupElement): number[] {
  const levels = new Set<number>();
  const walk = (node: MarkupNode) => {
    if (typeof node !== 'string') {
      const level = headingLevel(node.name);
      if (level !== null && tidy(textOf(node)) !== '') {
        levels.add(level);
      }
      node.children.forEach(walk);
    }
  };
  walk(root);
  return [...levels].toSorted((a, b) => a - b);
}

/** A run of inline content: its text, whitespace folded, with its bold and italic spans. */
export function inlineText(nodes: readonly MarkupNode[]): { text: string; emphasis: Emphasis[] } {
  let text = '';
  const spans: Emphasis[] = [];
  const walk = (node: MarkupNode, active: ReadonlySet<Emphasis['style']>) => {
    if (typeof node === 'string') {
      const folded = node.replace(/[\s\u00ad]+/g, (space) => (/\s/.test(space) ? ' ' : ''));
      text += text.endsWith(' ') || text === '' ? folded.replace(/^ /, '') : folded;
      return;
    }
    if (node.name === 'br') {
      text = `${text.trimEnd()} `;
      return;
    }
    const style = styleOf(node);
    const start = text.length;
    const now = style === undefined || active.has(style) ? active : new Set([...active, style]);
    node.children.forEach((child) => {
      walk(child, now);
    });
    if (style !== undefined && !active.has(style) && text.length > start) {
      spans.push({ start, end: text.length, style });
    }
  };
  nodes.forEach((node) => {
    walk(node, new Set());
  });

  const trimmedStart = text.length - text.trimStart().length;
  const result = text.trim();
  const emphasis = spans
    .map((span) => ({ ...span, start: Math.max(span.start - trimmedStart, 0), end: Math.min(span.end - trimmedStart, result.length) }))
    .map((span) => {
      // A span does not start or end on a space.
      const inner = result.slice(span.start, span.end);
      return { ...span, start: span.start + (inner.length - inner.trimStart().length), end: span.end - (inner.length - inner.trimEnd().length) };
    })
    .filter((span) => span.start < span.end)
    .toSorted((a, b) => a.start - b.start || a.end - b.end);
  return { text: result, emphasis: mergeSpans(result, emphasis) };
}

/** Joins the spans of one style that overlap or only have spaces between them. */
function mergeSpans(text: string, spans: readonly Emphasis[]): Emphasis[] {
  const merged: Emphasis[] = [];
  for (const span of spans) {
    const previous = merged.findLast((kept) => kept.style === span.style);
    if (previous !== undefined && (span.start <= previous.end || text.slice(previous.end, span.start).trim() === '')) {
      merged[merged.lastIndexOf(previous)] = { ...previous, end: Math.max(previous.end, span.end) };
    } else {
      merged.push(span);
    }
  }
  return merged.toSorted((a, b) => a.start - b.start);
}

/** Whether an inline element holds blocks, as Google Docs' `<b>` around a whole copy: it is read as a block. */
const holdsBlock = (node: MarkupNode): boolean => typeof node !== 'string' && node.children.some((child) => isBlock(child) || holdsBlock(child));

const isBlock = (node: MarkupNode) => typeof node !== 'string' && (blockNames.has(node.name) || headingLevel(node.name) !== null || node.name === 'img' || node.name === 'image' || node.name === 'svg');

/** The library's flow of a document; `levels` are the heading levels its whole book uses. */
export function htmlFlow(root: MarkupElement, levels: readonly number[], images: ImageSource): FlowItem[] {
  const flow: FlowItem[] = [];
  const [chapterLevel, titleLevel] = levels;

  const pushText = (nodes: readonly MarkupNode[]) => {
    const { text, emphasis } = inlineText(nodes);
    if (text !== '') {
      flow.push({ kind: 'paragraph', text, emphasis, image: null });
    }
  };
  const pushImage = (element: MarkupElement, caption: string) => {
    const src = element.attributes.get('src') ?? element.attributes.get('href') ?? '';
    const blob = src === '' ? null : images(src);
    if (blob !== null) {
      flow.push(imageBlock(blob, caption || (element.attributes.get('alt') ?? '')));
    }
  };

  const walk = (element: MarkupElement) => {
    let inline: MarkupNode[] = [];
    const flush = () => {
      pushText(inline);
      inline = [];
    };
    for (const node of element.children) {
      if (!isBlock(node) && !holdsBlock(node)) {
        inline.push(node);
        continue;
      }
      flush();
      if (typeof node === 'string') {
        continue;
      }
      const level = headingLevel(node.name);
      if (level !== null) {
        const text = tidy(textOf(node));
        if (text === '') {
          continue;
        }
        if (level === chapterLevel) {
          flow.push({ chapter: text });
        } else {
          flow.push({ kind: level === titleLevel ? 'heading2' : 'heading3', text, emphasis: [], image: null });
        }
        continue;
      }
      switch (node.name) {
        case 'img':
        case 'image':
          pushImage(node, '');
          break;
        case 'svg':
          findAll(node, 'image').forEach((image) => {
            pushImage(image, '');
          });
          break;
        case 'figure': {
          const caption = findAll(node, 'figcaption').map((part) => tidy(textOf(part))).join(' ');
          const pictures = [...findAll(node, 'img'), ...findAll(node, 'image')];
          pictures.forEach((image, index) => {
            pushImage(image, index === pictures.length - 1 ? caption : '');
          });
          if (pictures.length === 0 && caption !== '') {
            flow.push({ kind: 'paragraph', text: caption, emphasis: [], image: null });
          }
          break;
        }
        case 'blockquote': {
          const inner = htmlFlow(node, [], images).filter((item): item is DraftBlock => !('chapter' in item) && item.kind !== 'image');
          const text = inner.map((item) => item.text).join('\n');
          if (text !== '') {
            flow.push({ kind: 'quote', text, emphasis: inner.length === 1 ? (inner[0]?.emphasis ?? []) : [], image: null });
          }
          break;
        }
        case 'ul':
        case 'ol': {
          const items = node.children.filter((child): child is MarkupElement => typeof child !== 'string' && child.name === 'li').map((item) => tidy(textOf(item)));
          const lines = items.filter((item) => item !== '');
          if (lines.length > 0) {
            flow.push({ kind: node.name === 'ol' ? 'orderedList' : 'list', text: lines.join('\n'), emphasis: [], image: null });
          }
          break;
        }
        case 'table':
          for (const row of findAll(node, 'tr')) {
            const cells = row.children.filter((cell): cell is MarkupElement => typeof cell !== 'string').map((cell) => tidy(textOf(cell))).filter((cell) => cell !== '');
            if (cells.length > 0) {
              flow.push({ kind: 'paragraph', text: cells.join(' · '), emphasis: [], image: null });
            }
          }
          break;
        case 'pre':
          pushText([tidy(textOf(node))]);
          break;
        case 'hr':
          break;
        default:
          walk(node);
      }
    }
    flush();
  };
  walk(root);
  return flow;
}
