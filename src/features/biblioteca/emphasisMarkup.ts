import type { Emphasis } from './api/libraryContract';

/*
 * The editor writes bold and italic as marks in the text, `**negrito**` and `*itálico*`, with
 * `\` before a literal `*` or `\`; a block's `emphasis` spans (contract, «The model») are made
 * from them on saving and turned back into them on opening. Each mark toggles its style, so
 * marks of the two styles may cross, and spans of one style never overlap.
 */

const BOLD = '**';
const ITALIC = '*';

/** The text with its spans written as marks, and every literal `*` and `\` escaped. */
export function toMarkup(text: string, emphasis: readonly Emphasis[]): string {
  const toggles = new Map<number, { bold: number; italic: number }>();

  for (const span of emphasis) {
    for (const at of [span.start, span.end]) {
      const entry = toggles.get(at) ?? { bold: 0, italic: 0 };

      entry[span.style] += 1;
      toggles.set(at, entry);
    }
  }

  const marks = (at: number) => {
    const entry = toggles.get(at);

    if (entry === undefined) {
      return '';
    }
    // A span that ends where another of its style starts toggles twice: no mark at all.
    return (entry.bold % 2 === 1 ? BOLD : '') + (entry.italic % 2 === 1 ? ITALIC : '');
  };

  let out = '';

  for (let at = 0; at < text.length; at += 1) {
    const char = text.charAt(at);

    out += marks(at) + (char === '*' || char === '\\' ? `\\${char}` : char);
  }
  return out + marks(text.length);
}

/** The plain text and its spans, read back from the marks; a mark left open closes at the end. */
export function fromMarkup(markup: string): { readonly text: string; readonly emphasis: readonly Emphasis[] } {
  let text = '';
  const open: { bold: number | null; italic: number | null } = { bold: null, italic: null };
  const spans: Emphasis[] = [];

  const toggle = (style: 'bold' | 'italic') => {
    const start = open[style];

    if (start === null) {
      open[style] = text.length;
    } else {
      if (start < text.length) {
        spans.push({ start, end: text.length, style });
      }
      open[style] = null;
    }
  };

  for (let at = 0; at < markup.length; at += 1) {
    const char = markup.charAt(at);

    if (char === '\\' && at + 1 < markup.length) {
      text += markup.charAt(at + 1);
      at += 1;
    } else if (markup.startsWith(BOLD, at)) {
      toggle('bold');
      at += 1;
    } else if (char === ITALIC) {
      toggle('italic');
    } else {
      text += char;
    }
  }
  if (open.bold !== null) {
    toggle('bold');
  }
  if (open.italic !== null) {
    toggle('italic');
  }
  return { text, emphasis: spans.sort((a, b) => a.start - b.start || a.end - b.end) };
}

/** A run of text and the styles over it, for drawing a block. */
export interface StyledRun {
  readonly text: string;
  readonly bold: boolean;
  readonly italic: boolean;
}

/** The text cut where any span starts or ends, each run with its styles. */
export function styledRuns(text: string, emphasis: readonly Emphasis[]): readonly StyledRun[] {
  const cuts = [...new Set([0, text.length, ...emphasis.flatMap((span) => [span.start, span.end])])].sort((a, b) => a - b);
  const runs: StyledRun[] = [];

  for (let index = 0; index + 1 < cuts.length; index += 1) {
    const start = cuts[index] ?? 0;
    const end = cuts[index + 1] ?? start;
    const covers = (style: 'bold' | 'italic') => emphasis.some((span) => span.style === style && span.start <= start && span.end >= end);

    if (end > start) {
      runs.push({ text: text.slice(start, end), bold: covers('bold'), italic: covers('italic') });
    }
  }
  return runs;
}
