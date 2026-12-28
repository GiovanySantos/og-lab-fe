import type { Chapter, LibraryText } from '../api/libraryContract';

/** How long the reader stays on a place before it is saved, so a fast scroll saves once. */
export const progressSaveDelayMs = 2500;

function wordsOf(text: string): number {
  return text.split(/\s+/).filter((word) => word !== '').length;
}

/**
 * How much of the text is behind the block (reading 9 leaves the percent to the app): the words
 * of the chapters before it, by their `wordCount`, and of the blocks before it in its chapter.
 */
export function percentAt(text: LibraryText, chapter: Chapter, blockId: string, finished = false): number {
  const total = text.chapters.reduce((sum, entry) => sum + entry.wordCount, 0);
  const at = text.chapters.findIndex((entry) => entry.id === chapter.id);
  const before = text.chapters.slice(0, Math.max(at, 0)).reduce((sum, entry) => sum + entry.wordCount, 0);
  const index = chapter.blocks.findIndex((block) => block.id === blockId);
  const within = chapter.blocks.slice(0, Math.max(index, 0)).reduce((sum, block) => sum + wordsOf(block.text), 0);

  if (finished) {
    return 100;
  }
  return total === 0 ? 0 : Math.min(99, Math.floor((100 * (before + within)) / total));
}
