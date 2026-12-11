import { expect } from 'vitest';

/*
 * jsdom lays nothing out, so a tile's height cannot be measured in a component test. These
 * helpers check what decides it instead (design-system.md, «Layout stability»):
 *
 * - the shape of the tile's tree, every reserved slot's visible layer left out, stays the same
 *   when a status or an error shows: nothing appears or goes away around the slots;
 * - each message shown in a slot has an invisible copy in that slot, so the room kept for it fits.
 *
 * The browser audit of the pull request that added them measured the real heights.
 */

function shapeOf(element: Element): string {
  if (element.hasAttribute('data-reserved-current')) {
    return `${element.tagName}[slot]`;
  }
  // Screen-reader-only text takes no room (a field alert, a pending status), nor does what is
  // hidden or out of the flow (a badge's dot, a tooltip).
  if (element.classList.contains('sr-only') || element.hasAttribute('hidden')) {
    return `${element.tagName}[sr]`;
  }
  if (element.classList.contains('absolute') || element.classList.contains('fixed')) {
    return '';
  }
  // A text node counts as present or absent, never by its words: an empty status line that
  // fills (the bug of the pronoun's «Pronome salvo.») changes the shape, «Salvar» to «Salvando…» does not.
  const children = [...element.childNodes]
    .map((node) => (node instanceof Element ? shapeOf(node) : (node.textContent ?? '').trim() === '' ? '' : '#'))
    .filter((part) => part !== '')
    .join(',');
  return children === '' ? element.tagName : `${element.tagName}(${children})`;
}

/** The tree's tags and where it has text, with each reserved slot's visible layer as one opaque node. */
export function layoutShape(root: Element): string {
  return shapeOf(root);
}

/** The texts the slots inside `root` keep room for, in document order. */
export function reservedTexts(root: Element): readonly string[] {
  return [...root.querySelectorAll('[data-reserved-copy]')].map((copy) => copy.getAttribute('data-text') ?? '');
}

/** Fails when a message shown in a slot has no invisible copy in that slot. */
export function expectMessagesReserved(root: Element): void {
  for (const layer of root.querySelectorAll('[data-reserved-current]')) {
    const shown = layer.textContent;

    if (shown === '') {
      continue;
    }
    const slot = layer.closest('[data-reserved]');
    expect(slot, `the slot of «${shown}»`).not.toBeNull();
    const copies = slot === null ? [] : [...slot.querySelectorAll(':scope > [data-reserved-copy]')];
    expect(copies.map((copy) => copy.getAttribute('data-text')), `the room kept for «${shown}»`).toContain(shown);
  }
}

/** Fails when `root` changed shape since `before` was read, or shows a message it kept no room for. */
export function expectStableLayout(root: Element, before: string): void {
  expect(layoutShape(root)).toBe(before);
  expectMessagesReserved(root);
}
