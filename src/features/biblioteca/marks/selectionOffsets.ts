/**
 * The offsets, in UTF-16 code units, of a selection inside one element's text, counted over its
 * text nodes in order: the element holds the block's text and nothing else
 * (`data-block-text`), so the offsets are the block's.
 */
export function offsetIn(root: Node, node: Node, offset: number): number | null {
  if (!root.contains(node)) {
    return null;
  }

  const range = document.createRange();

  range.setStart(root, 0);
  range.setEnd(node, offset);
  return range.toString().length;
}

/** The selected passage of a block, trimmed of the white space at its ends, or `null`. */
export interface SelectedPassage {
  readonly blockId: string;
  readonly start: number;
  readonly end: number;
  readonly quote: string;
}

/** The selection, when it lies inside one block's text of `within` and holds more than white space. */
export function selectedPassage(selection: Selection | null, within: Element): SelectedPassage | null {
  if (selection === null || selection.rangeCount === 0 || selection.isCollapsed) {
    return null;
  }

  const range = selection.getRangeAt(0);
  const start = range.startContainer;
  const element = (start instanceof Element ? start : start.parentElement)?.closest('[data-block-text]');

  if (element === null || element === undefined || !within.contains(element) || !element.contains(range.endContainer)) {
    return null;
  }

  const text = element.textContent;
  const from = offsetIn(element, range.startContainer, range.startOffset) ?? 0;
  const to = offsetIn(element, range.endContainer, range.endOffset) ?? 0;
  const raw = text.slice(from, to);
  const lead = raw.length - raw.trimStart().length;
  const quote = raw.trim();
  const blockId = element.closest('[data-block]')?.getAttribute('data-block') ?? null;

  if (quote === '' || blockId === null) {
    return null;
  }
  return { blockId, start: from + lead, end: from + lead + quote.length, quote };
}
