/**
 * The arithmetic of the reader's «Páginas» mode (the canvas «Biblioteca: leitura em páginas»,
 * approved by the owner on 2026-12-29): the chapter flows in CSS columns as tall as the screen,
 * each column one page, and a spread shows one page on a phone and two side by side from 1024 px.
 * Nothing here reads the DOM, so each rule is tested on its own.
 */

/** Which way a turn goes. */
export type TurnDirection = 'next' | 'previous';

/** Two pages side by side from this width (the canvas's first decision); one below it. */
export const twoPagesQuery = '(min-width: 1024px)';

/** The space between two pages: the spine of an open book, or the gap between a phone's pages. */
export function pageGap(perSpread: number): number {
  return perSpread === 2 ? 96 : 40;
}

/** The width of one page, so that `perSpread` pages and their gaps fill the viewport. */
export function pageWidth(viewportWidth: number, perSpread: number): number {
  return Math.max(0, (viewportWidth - pageGap(perSpread) * (perSpread - 1)) / perSpread);
}

/** How far one page is from the next: its width and one gap. */
export function pageStep(viewportWidth: number, perSpread: number): number {
  return pageWidth(viewportWidth, perSpread) + pageGap(perSpread);
}

/** The pages a column flow `scrollWidth` wide holds: always one at least, and one before any layout. */
export function pagesIn(scrollWidth: number, viewportWidth: number, perSpread: number): number {
  return viewportWidth <= 0 ? 1 : Math.max(1, Math.round((scrollWidth + pageGap(perSpread)) / pageStep(viewportWidth, perSpread)));
}

/** The page an element `offset` px from the flow's start begins on: the first before any layout. */
export function pageAt(offset: number, viewportWidth: number, perSpread: number): number {
  return viewportWidth <= 0 ? 0 : Math.max(0, Math.floor((offset + 1) / pageStep(viewportWidth, perSpread)));
}

/** The first page of the spread that shows `page`: the left page of an open book. */
export function spreadStart(page: number, perSpread: number): number {
  return Math.max(0, Math.floor(page / perSpread) * perSpread);
}

/** What the reader is told: «Página 3 de 28», or «Páginas 3 e 4 de 28» for a spread of two. */
export function spreadLabel(page: number, perSpread: number, pages: number): string {
  const first = page + 1;
  const last = Math.min(pages, page + perSpread);

  return last > first ? `Páginas ${String(first)} e ${String(last)} de ${String(pages)}` : `Página ${String(first)} de ${String(pages)}`;
}

/** The part of a key press read here. */
export interface TurnKey {
  readonly key: string;
  readonly shiftKey: boolean;
  readonly altKey: boolean;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
}

/**
 * The turn a key asks for: → and Page Down forward, ← and Page Up back, the space bar forward
 * and with Shift back. An arrow with Shift grows a selection, and a key with Alt, Ctrl or Meta
 * belongs to the browser, so neither turns.
 */
export function turnOfKey(press: TurnKey): TurnDirection | null {
  if (press.altKey || press.ctrlKey || press.metaKey) {
    return null;
  }
  if (press.key === ' ') {
    return press.shiftKey ? 'previous' : 'next';
  }
  if (press.shiftKey) {
    return null;
  }
  if (press.key === 'ArrowRight' || press.key === 'PageDown') {
    return 'next';
  }
  if (press.key === 'ArrowLeft' || press.key === 'PageUp') {
    return 'previous';
  }
  return null;
}

/**
 * The turn a click or a tap asks for, by where it lands across the pages (`at`, from 0 at the
 * left edge to 1 at the right). A PDF page is an image that is never marked, so on an open book
 * the left page goes back and the right one forward; anywhere else only the edge quarters turn,
 * on a phone, and the middle of the text is left to selecting and marking. On a computer the
 * text turns only by the strips beside the pages.
 */
export function turnOfPress(at: number, perSpread: number, pdf: boolean): TurnDirection | null {
  if (pdf && perSpread === 2) {
    return at < 0.5 ? 'previous' : 'next';
  }
  if (perSpread === 2) {
    return null;
  }
  if (at < 0.25) {
    return 'previous';
  }
  return at > 0.75 ? 'next' : null;
}

/** The smallest sideways move of a finger that turns the page, in px. */
export const swipeDistance = 50;

/** The turn a swipe asks for: sideways, long enough and more across than down. */
export function turnOfSwipe(dx: number, dy: number): TurnDirection | null {
  if (Math.abs(dx) < swipeDistance || Math.abs(dx) < 2 * Math.abs(dy)) {
    return null;
  }
  return dx < 0 ? 'next' : 'previous';
}

/**
 * What a press on never turns the page: a control, a mark (it opens the mark), a link, a field
 * or a chapter's image.
 */
export const keepsPageSelector = 'a, button, input, textarea, select, mark, [role="button"], [data-chapter-image]';

/**
 * Where a key press never turns the page: a field, anything editable, the reader's bar and its
 * panels, a dialog and the toolbar of a selected passage.
 */
export const keepsKeysSelector = 'input, textarea, select, [contenteditable], [data-reader-bar], dialog, [role="toolbar"]';

/** Where the space bar acts on its own: a control, a link or a mark. */
export const ownsSpaceSelector = 'a, button, [role="button"], mark';
