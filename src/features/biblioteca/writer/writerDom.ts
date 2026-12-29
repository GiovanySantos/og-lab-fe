import type { Block, Emphasis } from '../api/libraryContract';
import { styledRuns } from '../emphasisMarkup';
import { inlineText } from '../import/htmlFlow';
import { type DraftChapter, type FlowItem, tidy } from '../import/importModel';
import type { MarkupNode } from '../import/markupTree';
import { type BlockKind, kindOf } from '../libraryText';

/*
 * The writer's page is one editable document (the canvas approved on 2026-12-29). Its top-level
 * elements are the text's blocks: `<h1>` starts a chapter and is its title, `<h2>` and `<h3>`
 * are «Subtítulo», `<p>` a paragraph with its bold and italic, `<blockquote>` a quote, `<aside>`
 * a «Nota do Professor», `<ul>` and `<ol>` lists and `<figure>` an image of media v1, or with
 * `data-page` a PDF's page drawn as an image, the words read from it in `data-page-text`. A block
 * the server knows carries its id in `data-block`, a chapter's `<h1>` in `data-chapter`, an
 * image its id in `data-image`. The blocks before the first `<h1>` are a chapter titled as the
 * text: a text without chapter titles is one chapter.
 *
 * Everything is built with `createElement` and `textContent`: the app's Trusted Types policy
 * allows no HTML parsing sink, so pasted HTML is read with `parseMarkup` and rebuilt here.
 */

/** A block as the page holds it, with the element it was read from. */
export interface WriterBlock {
  readonly id: string | null;
  readonly kind: BlockKind;
  readonly text: string;
  readonly emphasis: readonly Emphasis[];
  readonly imageId: string | null;
  /** The block's own element, `null` for loose words beside other blocks. */
  readonly element: Element | null;
}

/** A chapter as the page holds it: `heading` is its `<h1>`, `null` for the blocks before the first one. */
export interface WriterChapter {
  readonly id: string | null;
  readonly title: string;
  readonly heading: Element | null;
  readonly blocks: readonly WriterBlock[];
}

/** What a block is drawn from: a saved block, or one read from a file or a paste. */
export interface BlockSource {
  readonly id: string | null;
  readonly kind: BlockKind;
  readonly text: string;
  readonly emphasis: readonly Emphasis[];
  readonly imageId: string | null;
}

const tags: Readonly<Record<BlockKind, string>> = {
  paragraph: 'p',
  heading2: 'h2',
  heading3: 'h3',
  quote: 'blockquote',
  note: 'aside',
  list: 'ul',
  orderedList: 'ol',
  image: 'figure',
  page: 'figure',
};

/** A DOM node as the import's markup tree, for `inlineText`. */
export function markupOf(node: Node): MarkupNode {
  if (!(node instanceof Element)) {
    return node.textContent ?? '';
  }
  const attributes = new Map<string, string>();
  const style = node.getAttribute('style');
  if (style !== null) {
    attributes.set('style', style);
  }
  return { name: node.localName, attributes, children: Array.from(node.childNodes, markupOf) };
}

const inlineOf = (nodes: readonly Node[]) => inlineText(nodes.map(markupOf));

/** The runs of a text with its bold and italic, as `<strong>` and `<em>`. */
export function appendRuns(element: Element, text: string, emphasis: readonly Emphasis[]): void {
  const document = element.ownerDocument;
  for (const run of styledRuns(text, emphasis)) {
    let node: Node = document.createTextNode(run.text);
    if (run.italic) {
      const em = document.createElement('em');
      em.append(node);
      node = em;
    }
    if (run.bold) {
      const strong = document.createElement('strong');
      strong.append(node);
      node = strong;
    }
    element.append(node);
  }
}

/** A chapter's title element. */
export function chapterElement(document: Document, id: string | null, title: string): HTMLElement {
  const heading = document.createElement('h1');
  if (id !== null) {
    heading.dataset['chapter'] = id;
  }
  heading.textContent = title;
  return heading;
}

/** A block's element; an image's `<img>` gets its address later (`data-image`). */
export function blockElement(document: Document, block: BlockSource): HTMLElement {
  const element = document.createElement(tags[block.kind]);
  if (block.id !== null) {
    element.dataset['block'] = block.id;
  }
  switch (block.kind) {
    case 'list':
    case 'orderedList':
      for (const line of block.text.split('\n')) {
        const item = document.createElement('li');
        item.textContent = line;
        element.append(item);
      }
      break;
    case 'quote':
    case 'note': {
      const lines = block.text.split('\n');
      for (const line of lines) {
        const paragraph = document.createElement('p');
        appendRuns(paragraph, line, lines.length === 1 ? block.emphasis : []);
        element.append(paragraph);
      }
      break;
    }
    case 'image': {
      element.setAttribute('contenteditable', 'false');
      element.dataset['image'] = block.imageId ?? '';
      const image = document.createElement('img');
      image.alt = block.text;
      element.append(image);
      if (block.text !== '') {
        const caption = document.createElement('figcaption');
        caption.textContent = block.text;
        element.append(caption);
      }
      break;
    }
    case 'page': {
      // A PDF's page: its image, and its words kept for search and the audio, never shown.
      element.setAttribute('contenteditable', 'false');
      element.dataset['image'] = block.imageId ?? '';
      element.dataset['page'] = '';
      element.dataset['pageText'] = block.text;
      const image = document.createElement('img');
      image.alt = 'Página do PDF';
      element.append(image);
      break;
    }
    default:
      appendRuns(element, block.text, block.emphasis);
  }
  return element;
}

/** A saved block as the page draws it. */
export function sourceOfBlock(block: Block): BlockSource {
  return { id: block.id, kind: kindOf(block.type, block.level, block.ordered), text: block.text, emphasis: block.emphasis, imageId: block.image?.id ?? null };
}

/**
 * The elements of a saved text, chapter after chapter. A text of one chapter titled as the
 * text itself is drawn without its title, as it was written (`leadId` names that chapter).
 */
export function textElements(
  document: Document,
  textTitle: string,
  chapters: readonly { readonly id: string; readonly title: string; readonly blocks: readonly BlockSource[] }[],
): { readonly nodes: HTMLElement[]; readonly leadId: string | null } {
  const [only] = chapters;
  const lead = chapters.length === 1 && only !== undefined && only.title === textTitle ? only.id : null;
  const nodes = chapters.flatMap((chapter) => [
    ...(chapter.id === lead ? [] : [chapterElement(document, chapter.id, chapter.title)]),
    ...chapter.blocks.map((block) => blockElement(document, block)),
  ]);
  return { nodes, leadId: lead };
}

const isElement = (node: Node): node is Element => node instanceof Element;
const blockTags = new Set(['p', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'aside', 'ul', 'ol', 'figure', 'section', 'article', 'pre', 'table']);
const isBlockNode = (node: Node) => isElement(node) && blockTags.has(node.localName);

/** The lines of a quote or a note: each child block one line, the text between them another. */
function linesOf(element: Element): { text: string; emphasis: readonly Emphasis[] } {
  const lines: { text: string; emphasis: Emphasis[] }[] = [];
  let inline: Node[] = [];
  const flush = () => {
    const line = inlineOf(inline);
    if (line.text !== '') {
      lines.push(line);
    }
    inline = [];
  };
  for (const node of Array.from(element.childNodes)) {
    if (isBlockNode(node)) {
      flush();
      inline = [node];
      flush();
    } else if (isElement(node) && node.localName === 'br') {
      flush();
    } else {
      inline.push(node);
    }
  }
  flush();
  return { text: lines.map((line) => line.text).join('\n'), emphasis: lines.length === 1 ? (lines[0]?.emphasis ?? []) : [] };
}

/**
 * Reads the page into its chapters, in order. Empty blocks are left out; a block or chapter id
 * met twice (a browser copies `data-*` when it splits an element) is kept on the first only,
 * and an image met twice is left out the second time.
 */
export function readWriter(root: Element, textTitle: string, leadId: string | null): WriterChapter[] {
  const chapters: { id: string | null; title: string; heading: Element | null; blocks: WriterBlock[] }[] = [];
  const seenBlocks = new Set<string>();
  const seenChapters = new Set<string>();
  const seenImages = new Set<string>();
  let current: (typeof chapters)[number] | null = null;

  const once = (seen: Set<string>, id: string | undefined) => {
    if (id === undefined || id === '' || seen.has(id)) {
      return null;
    }
    seen.add(id);
    return id;
  };
  const push = (element: Element | null, kind: BlockKind, text: string, emphasis: readonly Emphasis[], imageId: string | null = null) => {
    if (text === '' && kind !== 'image' && kind !== 'page') {
      return;
    }
    if (current === null) {
      current = { id: leadId, title: tidy(textTitle) || 'Texto', heading: null, blocks: [] };
      chapters.push(current);
    }
    const id = once(seenBlocks, element instanceof HTMLElement ? element.dataset['block'] : undefined);
    current.blocks.push({ id, kind, text, emphasis, imageId, element });
  };

  const walk = (container: Element) => {
    let inline: Node[] = [];
    const flush = () => {
      if (inline.length > 0) {
        const { text, emphasis } = inlineOf(inline);
        push(null, 'paragraph', text, emphasis);
      }
      inline = [];
    };
    for (const node of Array.from(container.childNodes)) {
      if (!(node instanceof HTMLElement) || !isBlockNode(node)) {
        if (!(isElement(node) && node.localName === 'br' && inline.length === 0)) {
          inline.push(node);
        }
        continue;
      }
      flush();
      const element = node;
      switch (element.localName) {
        case 'h1': {
          const title = tidy(element.textContent);
          if (title !== '') {
            current = { id: once(seenChapters, element.dataset['chapter']), title, heading: element, blocks: [] };
            chapters.push(current);
          }
          break;
        }
        case 'h2':
          push(element, 'heading2', tidy(element.textContent), []);
          break;
        case 'h3':
        case 'h4':
        case 'h5':
        case 'h6':
          push(element, 'heading3', tidy(element.textContent), []);
          break;
        case 'blockquote':
        case 'aside': {
          const { text, emphasis } = linesOf(element);
          push(element, element.localName === 'aside' ? 'note' : 'quote', text, emphasis);
          break;
        }
        case 'ul':
        case 'ol': {
          const lines = Array.from(element.children)
            .filter((child) => child.localName === 'li')
            .map((item) => tidy(item.textContent))
            .filter((line) => line !== '');
          push(element, element.localName === 'ol' ? 'orderedList' : 'list', lines.join('\n'), []);
          break;
        }
        case 'figure': {
          const imageId = once(seenImages, element.dataset['image']);
          const pageText = element.dataset['pageText'];
          if (imageId !== null && element.dataset['page'] !== undefined) {
            push(element, 'page', pageText ?? '', [], imageId);
          } else if (imageId !== null) {
            push(element, 'image', tidy(element.querySelector('figcaption')?.textContent ?? ''), [], imageId);
          }
          break;
        }
        default:
          if (Array.from(element.childNodes).some(isBlockNode)) {
            walk(element);
          } else {
            const { text, emphasis } = inlineOf(Array.from(element.childNodes));
            push(element, 'paragraph', text, emphasis);
          }
      }
    }
    flush();
  };
  walk(root);
  return chapters;
}

/** The top-level element of `root` that holds `node`, or `null`. */
export function topLevelOf(root: Element, node: Node | null): Element | null {
  let at = node;
  while (at !== null && at.parentNode !== root) {
    at = at.parentNode;
  }
  return at instanceof Element ? at : null;
}

/** The kinds of block the toolbar turns a block into. */
export type BlockTag = 'h1' | 'h2' | 'blockquote' | 'aside' | 'ul' | 'ol';

/** The inline content of a block, one entry per line: a list's items, a quote's or a note's lines. */
function linesOfBlock(element: Element): Node[][] {
  if (element.localName === 'ul' || element.localName === 'ol' || element.localName === 'blockquote' || element.localName === 'aside') {
    const parts = Array.from(element.children).map((child) => Array.from(child.childNodes));
    return parts.length > 0 ? parts : [Array.from(element.childNodes)];
  }
  return [Array.from(element.childNodes)];
}

/**
 * Turns a top-level block into another kind, keeping its words and, but for a chapter title,
 * its id: a paragraph into a chapter title, a «Subtítulo», a quote, a note or a list, and the
 * same tag again back into paragraphs. An image is left as it is.
 */
export function retag(element: Element, tag: BlockTag): Element {
  if (element.localName === 'figure') {
    return element;
  }
  const document = element.ownerDocument;
  const lines = linesOfBlock(element);
  const block = element instanceof HTMLElement ? element.dataset['block'] : undefined;
  const keepId = (next: HTMLElement) => {
    if (block !== undefined && next.localName !== 'h1') {
      next.dataset['block'] = block;
    }
    return next;
  };
  const withLines = (outer: string, inner: string) => {
    const next = keepId(document.createElement(outer));
    for (const line of lines) {
      const part = document.createElement(inner);
      part.append(...line);
      next.append(part);
    }
    return next;
  };
  let nodes: HTMLElement[];
  if (element.localName === tag) {
    nodes = lines.map((line, index) => {
      const paragraph = document.createElement('p');
      paragraph.append(...line);
      return index === 0 ? keepId(paragraph) : paragraph;
    });
  } else if (tag === 'ul' || tag === 'ol') {
    nodes = [withLines(tag, 'li')];
  } else if (tag === 'blockquote' || tag === 'aside') {
    nodes = [withLines(tag, 'p')];
  } else {
    const next = keepId(document.createElement(tag));
    lines.forEach((line, index) => {
      next.append(...(index === 0 ? line : [document.createTextNode(' '), ...line]));
    });
    nodes = [next];
  }
  element.replaceWith(...nodes);
  return nodes[0] ?? element;
}

/** The element of `name` (or its pair, `b` for `strong`, `i` for `em`) around `node` inside `block`. */
function styleAround(block: Element, node: Node, names: readonly string[]): Element | null {
  let at: Node | null = node;
  while (at !== null && at !== block) {
    if (at instanceof Element && names.includes(at.localName)) {
      return at;
    }
    at = at.parentNode;
  }
  return null;
}

/**
 * «Negrito» and «Itálico» on the selection, inside one block: a selection already in bold
 * (italic) loses that run's style; any other is wrapped. A selection over two blocks, or none,
 * changes nothing. Returns whether the page changed.
 */
export function toggleStyle(root: Element, range: Range, tag: 'strong' | 'em'): boolean {
  const names = tag === 'strong' ? ['strong', 'b'] : ['em', 'i'];
  const block = topLevelOf(root, range.startContainer);
  if (block === null || block !== topLevelOf(root, range.endContainer) || block.localName === 'figure') {
    return false;
  }
  const styled = styleAround(block, range.commonAncestorContainer, names);
  if (styled !== null) {
    styled.replaceWith(...Array.from(styled.childNodes));
    return true;
  }
  if (range.collapsed) {
    return false;
  }
  const wrapper = root.ownerDocument.createElement(tag);
  wrapper.append(range.extractContents());
  range.insertNode(wrapper);
  range.selectNodeContents(wrapper);
  return true;
}

/** Puts plain words where the selection is, in place of what it covers, the caret after them. */
export function insertWords(range: Range, words: string): void {
  range.deleteContents();
  const node = range.startContainer.ownerDocument?.createTextNode(words) ?? null;
  if (node === null) {
    return;
  }
  range.insertNode(node);
  range.setStartAfter(node);
  range.collapse(true);
}

/** A file's chapters as the page's flow: a file of one chapter titled as the text has no title line. */
export function flowOfChapters(chapters: readonly DraftChapter[], textTitle: string): FlowItem[] {
  const [only] = chapters;
  const lead = chapters.length === 1 && only !== undefined && only.title === textTitle;
  return chapters.flatMap((chapter) => [...(lead ? [] : [{ chapter: chapter.title }]), ...chapter.blocks]);
}
