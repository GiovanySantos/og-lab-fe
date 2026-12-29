/** One stretch of an excerpt, `hit` where it holds a word of the search. */
export interface ExcerptPart {
  readonly text: string;
  readonly hit: boolean;
}

/** A character lower case and without its accents: «Á» is «a». */
const fold = (char: string) => char.normalize('NFD').replace(/\p{Mn}/gu, '').toLowerCase();

/**
 * The excerpt cut where the words of `query` appear, accents and case ignored. og-lab-be finds
 * a block by Portuguese stems (library v1, reading 16), so each word is looked for by its first
 * letters too: «raízes» lights «raiz» up.
 */
export function highlightParts(excerpt: string, query: string): readonly ExcerptPart[] {
  const chars = Array.from(excerpt);
  let folded = '';
  const origin: number[] = [];

  chars.forEach((char, index) => {
    for (const unit of fold(char)) {
      folded += unit;
      origin.push(index);
    }
  });

  const words = [...new Set(Array.from(query.split(/\s+/), (word) => Array.from(word).map(fold).join('')))]
    .filter((word) => word.length >= 2)
    .map((word) => (word.length > 4 ? word.slice(0, word.length - 2) : word));
  const lit = new Array<boolean>(chars.length).fill(false);

  for (const word of words) {
    for (let at = folded.indexOf(word); at !== -1; at = folded.indexOf(word, at + 1)) {
      for (let unit = at; unit < at + word.length; unit += 1) {
        lit[origin[unit] ?? 0] = true;
      }
    }
  }

  const parts: { text: string; hit: boolean }[] = [];

  chars.forEach((char, index) => {
    const hit = lit[index] === true;
    const last = parts.at(-1);

    if (last !== undefined && last.hit === hit) {
      last.text += char;
    } else {
      parts.push({ text: char, hit });
    }
  });
  return parts;
}
