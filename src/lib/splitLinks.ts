/** A run of the text: plain, or an `http`/`https` URL that becomes a link. */
export type TextPart = { readonly kind: 'text'; readonly text: string } | { readonly kind: 'link'; readonly href: string };

// Candidates only: anything that starts with the scheme and runs to a space or an angle bracket.
const candidatePattern = /https?:\/\/[^\s<>"]+/giu;
// Punctuation that ends a sentence rather than the URL.
const trailingPunctuation = /[.,;:!?)\]}'»”’]+$/u;

/**
 * Splits plain text into runs, with each `http://` or `https://` URL as a link run (contract
 * home v1, readings chosen 5). Any other scheme (`javascript:`, `data:`, `mailto:`) and a bare
 * `www.` stay text; nothing is ever read as HTML or markdown.
 */
export function splitLinks(text: string): readonly TextPart[] {
  const parts: TextPart[] = [];
  let cursor = 0;

  for (const match of text.matchAll(candidatePattern)) {
    const start = match.index;
    const href = match[0].replace(trailingPunctuation, '');
    const url = URL.canParse(href) ? new URL(href) : null;

    if (url === null || (url.protocol !== 'http:' && url.protocol !== 'https:') || url.hostname === '') {
      continue;
    }
    if (start > cursor) {
      parts.push({ kind: 'text', text: text.slice(cursor, start) });
    }
    parts.push({ kind: 'link', href });
    cursor = start + href.length;
  }
  if (cursor < text.length) {
    parts.push({ kind: 'text', text: text.slice(cursor) });
  }
  return parts;
}
