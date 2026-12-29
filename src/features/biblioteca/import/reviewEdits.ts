import { libraryLimits } from '../api/libraryContract';
import { type DraftChapter, clip, tidy } from './importModel';

/*
 * What the Professor changes in «Conferir» before sending (the plan's phase 4): a chapter's
 * name, two chapters made one, and one chapter split in two before a block. Each returns new
 * chapters; nothing is sent until «Publicar» or «Salvar rascunho».
 */

/** The chapter renamed; an empty name keeps the old one. */
export function renameChapter(chapters: readonly DraftChapter[], index: number, title: string): DraftChapter[] {
  const name = clip(tidy(title), libraryLimits.chapterTitle);
  return chapters.map((chapter, at) => (at === index && name !== '' ? { ...chapter, title: name } : chapter));
}

/** Whether the chapter at `index` can take the next one in: both fit one save together. */
export function canMerge(chapters: readonly DraftChapter[], index: number): boolean {
  const first = chapters[index];
  const second = chapters[index + 1];
  if (first === undefined || second === undefined) {
    return false;
  }
  const blocks = [...first.blocks, ...second.blocks];
  const characters = blocks.reduce((sum, block) => sum + Array.from(block.text).length, 0);
  return blocks.length <= libraryLimits.blocks && characters <= libraryLimits.chapterCharacters;
}

/** The chapter at `index` with the next one's blocks after its own, under its name. */
export function mergeWithNext(chapters: readonly DraftChapter[], index: number): DraftChapter[] {
  const first = chapters[index];
  const second = chapters[index + 1];
  if (first === undefined || second === undefined || !canMerge(chapters, index)) {
    return [...chapters];
  }
  return [...chapters.slice(0, index), { title: first.title, blocks: [...first.blocks, ...second.blocks] }, ...chapters.slice(index + 2)];
}

/**
 * The chapter split before its block `blockIndex`: the second part is named after that block
 * when it is a heading followed by more, which then leaves the text, or «<name> (continuação)».
 */
export function splitChapter(chapters: readonly DraftChapter[], index: number, blockIndex: number): DraftChapter[] {
  const chapter = chapters[index];
  if (chapter === undefined || blockIndex <= 0 || blockIndex >= chapter.blocks.length) {
    return [...chapters];
  }
  let tail = chapter.blocks.slice(blockIndex);
  const opening = tail[0];
  let title = clip(`${chapter.title} (continuação)`, libraryLimits.chapterTitle);
  if (opening !== undefined && (opening.kind === 'heading2' || opening.kind === 'heading3') && tail.length > 1) {
    title = clip(opening.text, libraryLimits.chapterTitle);
    tail = tail.slice(1);
  }
  return [...chapters.slice(0, index), { title: chapter.title, blocks: chapter.blocks.slice(0, blockIndex) }, { title, blocks: tail }, ...chapters.slice(index + 1)];
}
