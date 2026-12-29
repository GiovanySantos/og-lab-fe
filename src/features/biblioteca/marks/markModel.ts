import { type Emphasis, libraryLimits, type Mark, type MarkColor } from '../api/libraryContract';
import { type StyledRun, styledRuns } from '../emphasisMarkup';
import type { SelectedPassage } from './selectionOffsets';

/** Each colour's name, as the toolbar, the notebook and screen readers say it. */
export const markColorNames: Readonly<Record<MarkColor, string>> = {
  importante: 'Importante',
  definicao: 'Definição',
  duvida: 'Dúvida',
  revisar: 'Revisar',
};

/**
 * Each colour's fill over the text and its dot: the tokens at 35 % keep the page's ink readable
 * on every reader theme, and the colour's name is always said too, never the colour alone.
 */
export const markColorClasses: Readonly<Record<MarkColor, { readonly fill: string; readonly dot: string }>> = {
  importante: { fill: 'bg-og-gold/35', dot: 'bg-og-gold' },
  definicao: { fill: 'bg-success-green/35', dot: 'bg-success-green' },
  duvida: { fill: 'bg-info-blue/35', dot: 'bg-info-blue' },
  revisar: { fill: 'bg-alert-red/35', dot: 'bg-alert-red' },
};

/** Where a mark lies in its block's text now: its own offsets while they still hold its quote, else the quote's first place. */
export function placeOf(text: string, mark: Pick<Mark, 'start' | 'end' | 'quote' | 'changed'>): { readonly start: number; readonly end: number } | null {
  if (mark.changed) {
    return null;
  }
  if (text.slice(mark.start, mark.end) === mark.quote) {
    return { start: mark.start, end: mark.end };
  }

  const start = text.indexOf(mark.quote);

  return start === -1 ? null : { start, end: start + mark.quote.length };
}

/** A stretch of a block's text under one mark, or under none, cut into its styled runs. */
export interface MarkedStretch {
  readonly mark: Mark | null;
  readonly runs: readonly StyledRun[];
}

/**
 * The block's text cut where a mark or a style starts or ends: a stretch per mark, the later
 * mark on top where two cross, so each one can be opened.
 */
export function markedStretches(text: string, emphasis: readonly Emphasis[], marks: readonly Mark[]): readonly MarkedStretch[] {
  const placed = marks.flatMap((mark) => {
    const place = placeOf(text, mark);
    return place === null ? [] : [{ mark, ...place }];
  });
  const cuts = [...new Set([0, text.length, ...placed.flatMap((each) => [each.start, each.end])])].sort((a, b) => a - b);
  const stretches: { mark: Mark | null; start: number; end: number }[] = [];

  for (let index = 0; index + 1 < cuts.length; index += 1) {
    const start = cuts[index] ?? 0;
    const end = cuts[index + 1] ?? start;
    const over = placed.filter((each) => each.start <= start && each.end >= end).at(-1)?.mark ?? null;
    const last = stretches.at(-1);

    if (last !== undefined && last.mark === over) {
      last.end = end;
    } else {
      stretches.push({ mark: over, start, end });
    }
  }

  return stretches.map(({ mark, start, end }) => ({
    mark,
    runs: styledRuns(text.slice(start, end), emphasis.flatMap((span) => {
      const from = Math.max(span.start, start) - start;
      const to = Math.min(span.end, end) - start;
      return to > from ? [{ ...span, start: from, end: to }] : [];
    })),
  }));
}

/** A topic's name from the passage: its first words, at most 80 characters. */
export function topicFromQuote(quote: string): string {
  const words = quote.replace(/\s+/g, ' ').trim();

  return Array.from(words).length <= 80 ? words : `${Array.from(words).slice(0, 79).join('').trimEnd()}…`;
}

/** What the editor opens on: a passage just selected, or a mark the reader has. */
/**
 * The words of a passage a reader may hide in review (reading 17): letters and digits, with
 * inner hyphens or apostrophes, of 2 or more characters, each once, in the passage's order.
 */
export function hideableWords(quote: string): readonly string[] {
  const words = quote.match(/[\p{L}\p{N}]+(?:[-'’][\p{L}\p{N}]+)*/gu) ?? [];
  return [...new Set(words)].filter((word) => {
    const size = Array.from(word).length;
    return size >= 2 && size <= libraryLimits.hidden;
  });
}

export type MarkDraft =
  | { readonly kind: 'new'; readonly chapterId: string; readonly passage: SelectedPassage; readonly color: MarkColor; readonly pin: boolean }
  | { readonly kind: 'edit'; readonly mark: Mark };

export const markSaveErrors = {
  limit: `Você chegou a ${libraryLimits.marks.toLocaleString('pt-BR')} marcações. Exclua algumas no seu caderno para marcar mais.`,
  gone: 'Este trecho não está mais disponível. Selecione o texto de novo.',
  failed: 'Não foi possível salvar a marcação. Tente de novo.',
  deleteFailed: 'Não foi possível excluir a marcação. Tente de novo.',
} as const;
