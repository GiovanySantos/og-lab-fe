/*
 * A small, forgiving reader of HTML and XML into a tree, for the pages of an EPUB, its
 * manifest, and the HTML mammoth writes from a DOCX. It runs nothing and builds no DOM: the
 * app's Trusted Types policy allows no HTML parsing sink, and a file's markup must never reach
 * one. Comments, processing instructions, doctypes, CDATA, `<script>` and `<style>` are dropped.
 */

export interface MarkupElement {
  readonly name: string;
  readonly attributes: ReadonlyMap<string, string>;
  readonly children: MarkupNode[];
}

export type MarkupNode = MarkupElement | string;

const voidElements = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const rawElements = new Set(['script', 'style', 'title', 'head']);

const named: Readonly<Record<string, string>> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', shy: '\u00ad', mdash: '—', ndash: '–', hellip: '…', laquo: '«', raquo: '»', ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’' };

/** The text with its character references read; an unknown one stays as written. */
export function decodeEntities(value: string): string {
  return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, ref: string) => {
    if (ref.startsWith('#')) {
      const code = ref[1] === 'x' || ref[1] === 'X' ? parseInt(ref.slice(2), 16) : parseInt(ref.slice(1), 10);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    }
    return named[ref.toLowerCase()] ?? whole;
  });
}

const localName = (name: string) => name.toLowerCase().replace(/^.*:/, '');

/** Parses markup into a root element named `#root`; tags left open are closed at the end. */
export function parseMarkup(source: string): MarkupElement {
  const root: MarkupElement = { name: '#root', attributes: new Map(), children: [] };
  const stack: MarkupElement[] = [root];
  const top = () => stack[stack.length - 1] ?? root;
  const pattern = /<!--[\s\S]*?(?:-->|$)|<!\[CDATA\[[\s\S]*?(?:\]\]>|$)|<[!?][\s\S]*?>|<\/\s*([\w:.-]+)\s*>|<([\w:.-]+)((?:[^>"']|"[^"]*"|'[^']*')*)>/g;
  let at = 0;
  let skipUntil: string | null = null;

  for (const match of source.matchAll(pattern)) {
    // The tag's rest is read with disjoint alternatives, so the pattern runs in linear time;
    // a final `/` makes the element self-closing.
    const [whole, closing, opening, rest = ''] = match;
    const trimmed = rest.trimEnd();
    const selfClosing = trimmed.endsWith('/') ? '/' : '';
    const attributeText = selfClosing === '/' ? trimmed.slice(0, -1) : trimmed;
    const index = match.index;
    if (skipUntil === null && index > at) {
      top().children.push(decodeEntities(source.slice(at, index)));
    }
    at = index + whole.length;
    if (closing !== undefined) {
      const name = localName(closing);
      if (skipUntil !== null) {
        skipUntil = skipUntil === name ? null : skipUntil;
        continue;
      }
      const open = stack.map((element) => element.name).lastIndexOf(name);
      if (open > 0) {
        stack.length = open;
      }
      continue;
    }
    if (opening === undefined || skipUntil !== null) {
      continue;
    }
    const name = localName(opening);
    // Only an unprefixed `<title>` is HTML's: `<dc:title>` is a book's title, and is kept.
    if (rawElements.has(opening.toLowerCase())) {
      skipUntil = selfClosing === '/' ? null : name;
      continue;
    }
    const attributes = new Map<string, string>();
    for (const attribute of attributeText.matchAll(/([^\s=>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) {
      attributes.set(localName(attribute[1] ?? ''), decodeEntities(attribute[2] ?? attribute[3] ?? attribute[4] ?? ''));
    }
    const element: MarkupElement = { name, attributes, children: [] };
    top().children.push(element);
    if (selfClosing !== '/' && !voidElements.has(name)) {
      stack.push(element);
    }
  }
  if (skipUntil === null && at < source.length) {
    top().children.push(decodeEntities(source.slice(at)));
  }
  return root;
}

/** Every element under `node` (itself included) named `name`, in document order. */
export function findAll(node: MarkupElement, name: string): MarkupElement[] {
  const found: MarkupElement[] = node.name === name ? [node] : [];
  for (const child of node.children) {
    if (typeof child !== 'string') {
      found.push(...findAll(child, name));
    }
  }
  return found;
}

/** The text under a node, as written (no whitespace folded). */
export function textOf(node: MarkupNode): string {
  return typeof node === 'string' ? node : node.children.map(textOf).join('');
}
