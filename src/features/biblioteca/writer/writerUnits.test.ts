import { describe, expect, it, vi } from 'vitest';

import textAuthor from '../../../../contracts/library/v1/text.author.json';
import { type Chapter, type ChapterSave, parseText } from '../api/libraryContract';
import { dataImage, pastedFlow } from './pasteFlow';
import {
  blockElement,
  chapterElement,
  flowOfChapters,
  insertWords,
  readWriter,
  retag,
  sourceOfBlock,
  textElements,
  toggleStyle,
  topLevelOf,
} from './writerDom';
import { type WriterServices, problemOf, saveOf, savedTextOf, signatureOf, syncText } from './writerSync';

const ID = (n: number) => `7b1a0000-0000-4000-8000-${String(n).padStart(12, '0')}`;

/** A page of the writer holding `children`, attached so `isConnected` holds. */
function page(...children: Node[]): HTMLDivElement {
  const root = document.createElement('div');
  root.append(...children);
  document.body.replaceChildren(root);
  return root;
}

function el(tag: string, text = '', data: Record<string, string> = {}): HTMLElement {
  const element = document.createElement(tag);
  element.textContent = text;
  Object.assign(element.dataset, data);
  return element;
}

function chapterOf(id: string, blocks: Chapter['blocks'], version = 1, status: Chapter['status'] = 'draft'): Chapter {
  return { id, textId: ID(99), title: 'T', status, version, blocks, previousId: null, nextId: null, updatedAt: '2026-12-29T00:00:00.000Z' };
}

describe('the writer page', () => {
  it('draws every kind of block and reads them back', () => {
    const kinds = [
      { id: ID(1), kind: 'paragraph', text: 'Um texto forte.', emphasis: [{ start: 9, end: 14, style: 'bold' }], imageId: null },
      { id: ID(2), kind: 'heading2', text: 'Sinais', emphasis: [], imageId: null },
      { id: ID(3), kind: 'heading3', text: 'Menor', emphasis: [], imageId: null },
      { id: ID(4), kind: 'quote', text: 'Uma linha\nOutra', emphasis: [], imageId: null },
      { id: ID(5), kind: 'note', text: 'Nota em itálico', emphasis: [{ start: 0, end: 4, style: 'italic' }], imageId: null },
      { id: ID(6), kind: 'list', text: 'um\ndois', emphasis: [], imageId: null },
      { id: ID(7), kind: 'orderedList', text: 'primeiro', emphasis: [], imageId: null },
      { id: ID(8), kind: 'image', text: 'Uma folha', emphasis: [], imageId: ID(50) },
      { id: ID(9), kind: 'image', text: '', emphasis: [], imageId: ID(51) },
      { id: ID(10), kind: 'page', text: 'MÓDULO 1\nTexto', emphasis: [], imageId: ID(52) },
    ] as const;
    const root = page(chapterElement(document, ID(20), 'Capítulo'), ...kinds.map((block) => blockElement(document, block)));

    expect(root.querySelector('figure[data-page]')?.getAttribute('contenteditable')).toBe('false');
    expect(root.querySelector('figure[data-page] img')?.getAttribute('alt')).toBe('Página do PDF');
    const [chapter] = readWriter(root, 'Texto', null);
    expect(chapter?.id).toBe(ID(20));
    expect(chapter?.blocks.map((block) => [block.id, block.kind, block.text, block.emphasis, block.imageId])).toEqual(kinds.map((block) => [block.id, block.kind, block.text, block.emphasis, block.imageId]));
  });

  it('reads loose words, nested blocks, the lead chapter and ids met twice', () => {
    const div = el('div');
    div.append(el('p', 'Dentro'), el('h4', 'Fundo'));
    const twin = el('p', 'Gêmeo', { block: ID(1) });
    const root = page(
      document.createTextNode('Solto '),
      el('strong', 'forte'),
      document.createElement('br'),
      el('p', 'Primeiro', { block: ID(1) }),
      twin,
      div,
      el('p', ''),
      el('h1', '  '),
      el('h1', 'Dois', { chapter: ID(30) }),
      el('h1', 'Três', { chapter: ID(30) }),
      el('figure', '', { image: ID(50) }),
      el('figure', '', { image: ID(50) }),
      el('span', 'Inline'),
    );
    const chapters = readWriter(root, '  ', ID(40));

    expect(chapters.map((chapter) => [chapter.id, chapter.title])).toEqual([
      [ID(40), 'Texto'],
      [ID(30), 'Dois'],
      [null, 'Três'],
    ]);
    expect(chapters[0]?.blocks.map((block) => [block.id, block.kind, block.text])).toEqual([
      [null, 'paragraph', 'Solto forte'],
      [ID(1), 'paragraph', 'Primeiro'],
      [null, 'paragraph', 'Gêmeo'],
      [null, 'paragraph', 'Dentro'],
      [null, 'heading3', 'Fundo'],
    ]);
    expect(chapters[2]?.blocks.map((block) => [block.kind, block.imageId, block.text])).toEqual([
      ['image', ID(50), ''],
      ['paragraph', null, 'Inline'],
    ]);
    expect(topLevelOf(root, div.firstChild)).toBe(div);
    expect(topLevelOf(root, document.body)).toBeNull();
  });

  it('draws a saved text, without the title of a lone chapter named as the text', () => {
    const block = sourceOfBlock({ id: ID(1), type: 'list', level: null, ordered: true, text: 'a', image: null, emphasis: [] });
    expect(block.kind).toBe('orderedList');
    const lone = textElements(document, 'Texto', [{ id: ID(2), title: 'Texto', blocks: [block] }]);
    expect(lone.leadId).toBe(ID(2));
    expect(lone.nodes.map((node) => node.localName)).toEqual(['ol']);
    const two = textElements(document, 'Texto', [
      { id: ID(2), title: 'Um', blocks: [] },
      { id: ID(3), title: 'Dois', blocks: [block] },
    ]);
    expect(two.leadId).toBeNull();
    expect(two.nodes.map((node) => node.localName)).toEqual(['h1', 'h1', 'ol']);
    expect(flowOfChapters([{ title: 'Texto', blocks: [] }], 'Texto')).toEqual([]);
    expect(flowOfChapters([{ title: 'Um', blocks: [] }], 'Texto')).toEqual([{ chapter: 'Um' }]);
  });

  it('turns a block into another kind and back, keeping its words and id', () => {
    const paragraph = el('p', 'Palavras', { block: ID(1) });
    const root = page(paragraph);

    const list = retag(paragraph, 'ul');
    expect(list.outerHTML).toBe(`<ul data-block="${ID(1)}"><li>Palavras</li></ul>`);
    const back = retag(list, 'ul');
    expect(back.outerHTML).toBe(`<p data-block="${ID(1)}">Palavras</p>`);
    const quote = retag(back, 'blockquote');
    expect(quote.outerHTML).toBe(`<blockquote data-block="${ID(1)}"><p>Palavras</p></blockquote>`);
    const heading = retag(quote, 'h1');
    expect(heading.outerHTML).toBe('<h1>Palavras</h1>');
    const twoLines = el('ol');
    twoLines.append(el('li', 'a'), el('li', 'b'));
    root.append(twoLines);
    expect(retag(twoLines, 'h2').textContent).toBe('a b');
    const figure = el('figure', '', { image: ID(50) });
    expect(retag(figure, 'h1')).toBe(figure);
    const bare = el('aside');
    root.append(bare);
    expect(retag(bare, 'aside').localName).toBe('p');
  });

  it('puts bold or italic on a selection inside one block, and takes it off', () => {
    const paragraph = el('p', 'um dois');
    const root = page(paragraph, el('p', 'outro'));
    const words = paragraph.firstChild;
    if (words === null) {
      throw new Error('no words');
    }
    const range = document.createRange();
    range.setStart(words, 3);
    range.setEnd(words, 7);

    expect(toggleStyle(root, range, 'strong')).toBe(true);
    expect(paragraph.innerHTML).toBe('um <strong>dois</strong>');
    expect(toggleStyle(root, range, 'strong')).toBe(true);
    expect(paragraph.innerHTML).toBe('um dois');

    range.setStart(paragraph, 0);
    range.collapse(true);
    expect(toggleStyle(root, range, 'em')).toBe(false);
    range.setStart(paragraph, 0);
    range.setEnd(root.lastChild ?? root, 0);
    expect(toggleStyle(root, range, 'em')).toBe(false);
  });

  it('puts plain words where the caret is', () => {
    const paragraph = el('p', 'ab');
    page(paragraph);
    const range = document.createRange();
    range.setStart(paragraph.firstChild ?? paragraph, 1);
    range.collapse(true);
    insertWords(range, 'XY');
    expect(paragraph.textContent).toBe('aXYb');
  });
});

describe('saving the writer', () => {
  const chapter = (blocks: Parameters<typeof readWriter>[0][], title = 'Um') => readWriter(page(el('h1', title), ...blocks), 'Texto', null)[0];

  it('sends a chapter as the contract takes it, or says why it cannot', () => {
    const save = saveOf(chapter([el('p', 'Texto'), blockElement(document, { id: null, kind: 'page', text: 'Página', emphasis: [], imageId: ID(50) })]) ?? { id: null, title: '', heading: null, blocks: [] }, 3);
    expect(save).toEqual({
      title: 'Um',
      expectedVersion: 3,
      blocks: [
        { id: null, type: 'paragraph', level: null, ordered: null, text: 'Texto', imageId: null, emphasis: [] },
        { id: null, type: 'page', level: null, ordered: null, text: 'Página', imageId: ID(50), emphasis: [] },
      ],
    });
    const long = el('ul');
    long.append(...Array.from({ length: 201 }, () => el('li', 'x')));
    expect(saveOf(chapter([long]) ?? { id: null, title: '', heading: null, blocks: [] }, 1)).toBe('No capítulo «Um»: uma lista tem até 200 itens. Divida-a em duas.');
    expect(saveOf(chapter([el('h2', 'a'.repeat(301))]) ?? { id: null, title: '', heading: null, blocks: [] }, 1)).toContain('título de até 300 caracteres');
    expect(saveOf({ id: null, title: 'a'.repeat(201), heading: null, blocks: [] }, 1)).toContain('o título tem até 200');
    const many = { id: null, title: 'Muitos', heading: null, blocks: Array.from({ length: 2001 }, () => ({ id: null, kind: 'paragraph' as const, text: 'x', emphasis: [], imageId: null, element: null })) };
    expect(saveOf(many, 1)).toContain('até 2.000 blocos');
    const heavy = { id: null, title: 'Pesado', heading: null, blocks: Array.from({ length: 11 }, () => ({ id: null, kind: 'paragraph' as const, text: 'a'.repeat(19_000), emphasis: [], imageId: null, element: null })) };
    expect(saveOf(heavy, 1)).toContain('até 200.000 caracteres');
    expect(problemOf([many])).toContain('blocos');
    expect(problemOf(Array.from({ length: 301 }, () => ({ id: null, title: 'C', heading: null, blocks: [] })))).toContain('até 300 capítulos');
    expect(problemOf([{ id: null, title: 'C', heading: null, blocks: [] }])).toBeNull();
  });

  it('creates, saves, publishes, deletes and orders what changed', async () => {
    const services: WriterServices = {
      createChapter: vi.fn((_text: string, title: string) => Promise.resolve({ ...chapterOf(ID(31), []), title })),
      saveChapter: vi.fn((_text: string, id: string, save: ChapterSave) =>
        Promise.resolve(chapterOf(id, save.blocks.map((block, index) => ({ id: ID(60 + index), type: block.type, level: block.level, ordered: block.ordered, text: block.text, image: null, emphasis: [] })), save.expectedVersion + 1)),
      ),
      deleteChapter: vi.fn(() => Promise.resolve(null)),
      orderChapters: vi.fn(() => Promise.reject(new Error('not used'))),
      setChapterStatus: vi.fn((_text: string, id: string) => Promise.resolve(chapterOf(id, [], 9, 'published'))),
    };
    const paragraph = el('p', 'Novo');
    const root = page(el('h1', 'Primeiro', { chapter: ID(30) }), el('p', 'Igual', { block: ID(70) }), el('h1', 'Segundo'), paragraph);
    const [kept, created] = readWriter(root, 'Texto', null);
    const keptSave = saveOf(kept ?? { id: null, title: '', heading: null, blocks: [] }, 2);
    if (typeof keptSave === 'string') {
      throw new Error(keptSave);
    }
    const saved = savedTextOf([chapterOf(ID(30), [], 2), chapterOf(ID(32), [], 1)], new Map([[ID(30), signatureOf(keptSave)]]));
    const heard: string[] = [];

    const next = await syncText(services, ID(99), [kept, created].flatMap((each) => each ?? []), saved, {
      publish: true,
      onChapterId: (_chapter, id) => heard.push(id),
    });

    expect(heard).toEqual([ID(31)]);
    expect(services.saveChapter).toHaveBeenCalledTimes(1);
    expect(paragraph.dataset['block']).toBe(ID(60));
    expect(services.setChapterStatus).toHaveBeenCalledTimes(2);
    expect(services.deleteChapter).toHaveBeenCalledWith(ID(99), ID(32));
    expect(services.orderChapters).not.toHaveBeenCalled();
    expect(next.order).toEqual([ID(30), ID(31)]);
    expect(next.chapters.get(ID(31))).toMatchObject({ version: 9, status: 'published' });

    // Moved first, the new chapter's place is sent; a chapter that cannot be sent stops the save.
    const order = vi.fn(() => Promise.resolve(parseText(textAuthor.body.text)));
    const moved = await syncText({ ...services, orderChapters: order }, ID(99), [created, kept].flatMap((each) => each ?? []), next, { publish: false, onChapterId: () => undefined });
    expect(order).toHaveBeenCalledWith(ID(99), [ID(31), ID(30)]);
    expect(moved.order).toEqual([ID(31), ID(30)]);
    await expect(syncText(services, ID(99), [{ id: ID(30), title: 'a'.repeat(201), heading: null, blocks: [] }], next, { publish: false, onChapterId: () => undefined })).rejects.toThrow('o título tem até 200');
  });
});

describe('pasting', () => {
  it('keeps a data: image and counts the others as missing', () => {
    expect(dataImage('data:image/png;base64,AAEC')?.type).toBe('image/png');
    expect(dataImage('data:image/png;base64,%%%')).toBeNull();
    expect(dataImage('data:image/png;base64,A')).toBeNull();
    expect(dataImage('https://site/x.png')).toBeNull();

    const pasted = pastedFlow('<h1>Um</h1><p>Texto <b>forte</b></p><img src="https://x/y.png"><img src="data:image/gif;base64,R0lG">', '', []);
    expect(pasted.missingImages).toBe(1);
    expect(pasted.flow.map((item) => ('chapter' in item ? `# ${item.chapter}` : item.kind))).toEqual(['# Um', 'paragraph', 'image']);
  });

  it('reads plain text by its blank lines, and adds pasted image files', () => {
    const file = new Blob(['x'], { type: 'image/png' });
    const pasted = pastedFlow('', 'Um\nainda um\n\n\nDois', [file, new Blob(['t'], { type: 'text/plain' })]);
    expect(pasted.flow.map((item) => ('chapter' in item ? '' : item.text))).toEqual(['Um ainda um', 'Dois', '']);
    expect(pastedFlow('<p>só texto</p>', '', [file]).flow.map((item) => ('chapter' in item ? '' : item.kind))).toEqual(['paragraph', 'image']);
  });
});
