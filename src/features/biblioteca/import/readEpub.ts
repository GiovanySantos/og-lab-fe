import { type FlowItem, type ImportedText, ImportRefusedError, chaptersOf, checkLimits, emptyReport, tidy } from './importModel';
import { headingLevels, htmlFlow } from './htmlFlow';
import { type MarkupElement, findAll, parseMarkup, textOf } from './markupTree';
import { readZip } from './zip';

const imageTypes: Readonly<Record<string, string>> = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml' };

/** A path inside the zip, from `href` relative to the file at `base`. */
export function resolvePath(base: string, href: string): string {
  const parts = base.split('/').slice(0, -1);
  let target = href.split('#')[0] ?? '';
  try {
    target = decodeURIComponent(target);
  } catch {
    // A malformed escape is kept as written.
  }
  for (const part of target.split('/')) {
    if (part === '..') {
      parts.pop();
    } else if (part !== '.' && part !== '') {
      parts.push(part);
    }
  }
  return parts.join('/');
}

const refuse = () => new ImportRefusedError('Não conseguimos ler este EPUB. Ele pode estar danificado.');

/**
 * Reads an EPUB on the device: a zip of XHTML pages. The package file says the reading order
 * (the spine), the title and the author; each page goes through `htmlFlow`, its images taken
 * from the zip. A book protected by DRM is refused: it cannot be read.
 */
export function readEpub(bytes: Uint8Array, fileTitle: string): ImportedText {
  const entries = readZip(bytes);
  const decode = (path: string) => {
    const entry = entries.get(path);
    return entry === undefined ? null : new TextDecoder().decode(entry);
  };
  const encryption = decode('META-INF/encryption.xml');
  if (encryption !== null && findAll(parseMarkup(encryption), 'encrypteddata').length > 0) {
    throw new ImportRefusedError('Este EPUB tem proteção contra cópia (DRM) e não pode ser lido. Envie uma versão sem proteção.');
  }
  const container = decode('META-INF/container.xml');
  const packagePath = container === null ? undefined : findAll(parseMarkup(container), 'rootfile')[0]?.attributes.get('full-path');
  const packageText = packagePath === undefined ? null : decode(packagePath);
  if (packagePath === undefined || packageText === null) {
    throw refuse();
  }
  const opf = parseMarkup(packageText);
  const manifest = new Map(findAll(opf, 'item').map((item) => [item.attributes.get('id') ?? '', item]));
  const meta = (name: string) => tidy(findAll(opf, name).map(textOf)[0] ?? '');
  const title = meta('title') || fileTitle;

  const pages: { path: string; body: MarkupElement }[] = [];
  for (const itemref of findAll(opf, 'itemref')) {
    const item = manifest.get(itemref.attributes.get('idref') ?? '');
    const href = item?.attributes.get('href');
    if (itemref.attributes.get('linear') === 'no' || href === undefined || (item?.attributes.get('properties') ?? '').split(' ').includes('nav')) {
      continue;
    }
    const path = resolvePath(packagePath, href);
    const page = decode(path);
    if (page !== null) {
      const root = parseMarkup(page);
      pages.push({ path, body: findAll(root, 'body')[0] ?? root });
    }
  }
  if (pages.length === 0) {
    throw refuse();
  }

  const book: MarkupElement = { name: '#root', attributes: new Map(), children: pages.map((page) => page.body) };
  const levels = headingLevels(book);
  const flow: FlowItem[] = [];
  let unnamed = 0;
  pages.forEach((page) => {
    const images = (src: string) => {
      const path = resolvePath(page.path, src);
      const entry = entries.get(path);
      const type = imageTypes[path.split('.').pop()?.toLowerCase() ?? ''];
      return entry === undefined || type === undefined || type === 'image/svg+xml' ? null : new Blob([new Uint8Array(entry)], { type });
    };
    const pageFlow = htmlFlow(page.body, levels, images);
    if (levels.length === 0 && pageFlow.length > 0) {
      unnamed += 1;
      flow.push({ chapter: `Capítulo ${String(unnamed)}` });
    }
    flow.push(...pageFlow);
  });
  return checkLimits({ title, author: meta('creator'), source: 'epub', chapters: chaptersOf(flow, title), report: emptyReport });
}
