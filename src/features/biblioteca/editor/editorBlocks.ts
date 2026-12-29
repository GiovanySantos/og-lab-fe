import type { Block, BlockInput, ChapterSave } from '../api/libraryContract';
import { libraryLimits } from '../api/libraryContract';
import { fromMarkup, toMarkup } from '../emphasisMarkup';
import { type BlockKind, blockKindLabels, kindOf } from '../libraryText';

/**
 * A block as the editor holds it: its id (`null` until saved), its kind and what the author
 * types, bold and italic written as marks (`emphasisMarkup.ts`). An image block holds a media
 * v1 image sent for the library (reading 7); only its caption is typed.
 */
export interface EditorBlock {
  /** Stable while the editor lives, for React and for focus. */
  readonly key: string;
  readonly id: string | null;
  readonly kind: BlockKind;
  readonly value: string;
  readonly imageId: string | null;
}

/** The kinds a typed block can take; an image block is added by sending an image, never typed. */
export const writableKinds: readonly Exclude<BlockKind, 'image'>[] = ['paragraph', 'heading2', 'heading3', 'quote', 'list', 'orderedList', 'note'];

/** Whether the kind's text carries bold and italic: a heading, a list and an image do not. */
export function takesEmphasis(kind: BlockKind): boolean {
  return kind === 'paragraph' || kind === 'quote' || kind === 'note';
}

let keys = 0;

export function newKey(): string {
  keys += 1;
  return `b${String(keys)}`;
}

export function editorBlockOf(block: Block): EditorBlock {
  const kind = kindOf(block.type, block.level, block.ordered);

  return {
    key: newKey(),
    id: block.id,
    kind,
    value: takesEmphasis(kind) ? toMarkup(block.text, block.emphasis) : block.text,
    imageId: block.image?.id ?? null,
  };
}

function typeOf(kind: BlockKind): Pick<BlockInput, 'type' | 'level' | 'ordered'> {
  switch (kind) {
    case 'heading2':
      return { type: 'heading', level: 2, ordered: null };
    case 'heading3':
      return { type: 'heading', level: 3, ordered: null };
    case 'list':
      return { type: 'list', level: null, ordered: false };
    case 'orderedList':
      return { type: 'list', level: null, ordered: true };
    default:
      return { type: kind, level: null, ordered: null };
  }
}

const count = (value: string) => Array.from(value).length;

/**
 * What the author typed, as the contract takes it: NFC, a tab as a space, and no other control
 * or format character but the line feed (a pasted zero-width space, a carriage return).
 */
export function cleanText(value: string): string {
  return Array.from(value.normalize('NFC').replace(/\r\n?/g, '\n').replace(/\t/g, ' '))
    .filter((char) => char === '\n' || !/[\p{Cc}\p{Cf}]/u.test(char))
    .join('');
}

/** The block as a save sends it, or why it cannot be sent, in pt-BR. */
export function blockInputOf(block: EditorBlock): BlockInput | string {
  const shape = typeOf(block.kind);
  const value = cleanText(block.value);
  const read = takesEmphasis(block.kind) ? fromMarkup(value) : { text: value, emphasis: [] };
  const label = blockKindLabels[block.kind];

  if (block.kind === 'list' || block.kind === 'orderedList') {
    const items = value
      .split('\n')
      .map((item) => item.trim())
      .filter((item) => item !== '');

    if (items.length === 0) {
      return `${label}: escreva ao menos um item.`;
    }
    if (items.length > libraryLimits.listLines) {
      return `${label}: até ${String(libraryLimits.listLines)} itens.`;
    }
    return { id: block.id, ...shape, text: items.join('\n'), imageId: null, emphasis: [] };
  }

  const text = block.kind === 'heading2' || block.kind === 'heading3' || block.kind === 'image' ? read.text.replace(/\s*\n\s*/g, ' ').trim() : read.text.trim();
  const trimmedStart = read.text.length - read.text.trimStart().length;
  const emphasis = read.emphasis
    .map((span) => ({ ...span, start: Math.max(span.start - trimmedStart, 0), end: Math.min(span.end - trimmedStart, text.length) }))
    .filter((span) => span.start < span.end);
  const max = block.kind === 'image' ? libraryLimits.caption : block.kind === 'heading2' || block.kind === 'heading3' ? libraryLimits.heading : libraryLimits.blockText;

  if (text === '' && block.kind !== 'image') {
    return `${label}: o bloco está vazio.`;
  }
  if (count(text) > max) {
    return `${label}: até ${max.toLocaleString('pt-BR')} caracteres.`;
  }
  return { id: block.id, ...shape, text, imageId: block.kind === 'image' ? block.imageId : null, emphasis };
}

/** The whole save, or the first problem found, with the block's position («Bloco 3: …»). */
export function chapterSaveOf(title: string, expectedVersion: number, blocks: readonly EditorBlock[]): ChapterSave | string {
  const trimmed = cleanText(title).replace(/\s*\n\s*/g, ' ').trim();

  if (trimmed === '') {
    return 'Dê um título ao capítulo.';
  }
  if (count(trimmed) > libraryLimits.chapterTitle) {
    return `O título do capítulo tem até ${String(libraryLimits.chapterTitle)} caracteres.`;
  }
  if (blocks.length > libraryLimits.blocks) {
    return `Um capítulo tem até ${libraryLimits.blocks.toLocaleString('pt-BR')} blocos. Divida-o em dois.`;
  }

  const inputs: BlockInput[] = [];

  for (const [index, block] of blocks.entries()) {
    const input = blockInputOf(block);

    if (typeof input === 'string') {
      return `Bloco ${String(index + 1)}: ${input}`;
    }
    inputs.push(input);
  }
  if (inputs.reduce((sum, input) => sum + count(input.text), 0) > libraryLimits.chapterCharacters) {
    return `Um capítulo tem até ${libraryLimits.chapterCharacters.toLocaleString('pt-BR')} caracteres. Divida-o em dois.`;
  }
  return { title: trimmed, expectedVersion, blocks: inputs };
}
