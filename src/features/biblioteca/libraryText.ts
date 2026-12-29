import type { BlockType, ChapterStatus, CoverColor, LibraryText, TextSource, TextStatus } from './api/libraryContract';

/** The pt-BR words of the Biblioteca's screens, in one place so the tests read the same ones. */
export const coverLabels: Readonly<Record<CoverColor, string>> = {
  verde: 'Verde',
  terra: 'Terra',
  ambar: 'Âmbar',
  azul: 'Azul',
  vinho: 'Vinho',
  grafite: 'Grafite',
};

export const sourceLabels: Readonly<Record<TextSource, string>> = {
  pdf: 'PDF',
  epub: 'EPUB',
  docx: 'DOCX',
  txt: 'TXT',
  md: 'Markdown',
  app: 'Escrito no app',
};

export const textStatusLabels: Readonly<Record<TextStatus, string>> = {
  draft: 'Rascunho',
  published: 'Publicado',
  archived: 'Arquivado',
};

export const chapterStatusLabels: Readonly<Record<ChapterStatus, string>> = {
  draft: 'Rascunho',
  published: 'Publicado',
};

/** The editor's block kinds, a heading's two levels and a list's two kinds apart. */
export const blockKindLabels = {
  paragraph: 'Parágrafo',
  heading2: 'Título',
  heading3: 'Subtítulo',
  quote: 'Citação',
  list: 'Lista',
  orderedList: 'Lista numerada',
  note: 'Nota do Professor',
  image: 'Imagem',
  page: 'Página',
} as const;

export type BlockKind = keyof typeof blockKindLabels;

export function kindOf(type: BlockType, level: 2 | 3 | null, ordered: boolean | null): BlockKind {
  if (type === 'heading') {
    return level === 3 ? 'heading3' : 'heading2';
  }
  if (type === 'list') {
    return ordered === true ? 'orderedList' : 'list';
  }
  return type;
}

/** «52 min» under an hour, «2 h 40» from it, «2 h» on the hour. */
export function readingTime(minutes: number): string {
  if (minutes < 60) {
    return `${String(Math.max(minutes, 1))} min`;
  }

  const rest = minutes % 60;

  return rest === 0 ? `${String(minutes / 60)} h` : `${String(Math.floor(minutes / 60))} h ${String(rest).padStart(2, '0')}`;
}

export function chapterCount(count: number): string {
  return count === 1 ? '1 capítulo' : `${String(count)} capítulos`;
}

/** «PDF · 4 capítulos · 52 min», the line under a cover. */
export function textMeta(text: Pick<LibraryText, 'source' | 'chapterCount' | 'readingMinutes'>): string {
  const parts = [sourceLabels[text.source], chapterCount(text.chapterCount)];

  return (text.readingMinutes > 0 ? [...parts, readingTime(text.readingMinutes)] : parts).join(' · ');
}

/** «28/12/2026», in the reader's time zone. */
export function shortDate(instant: string): string {
  return new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(instant));
}

/** «23:41», in the reader's time zone. */
export function shortTime(instant: string): string {
  return new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' }).format(new Date(instant));
}

/** The one line every screen of the Biblioteca keeps about what it holds (the owner, 2026-12-28). */
export const textOnlyNote = 'A Biblioteca guarda só texto: as palavras e as imagens que estão no meio delas. Áudio e vídeo não entram.';
