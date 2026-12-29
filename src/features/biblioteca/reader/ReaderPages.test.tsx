import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse, type JsonBodyType } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import chapterDefault from '../../../../contracts/library/v1/chapter.default.json';
import marksDefault from '../../../../contracts/library/v1/marks.default.json';
import searchDefault from '../../../../contracts/library/v1/search.default.json';
import textAuthor from '../../../../contracts/library/v1/text.author.json';
import { renderRoute } from '../../../test/renderRoute';
import { server } from '../../../test/server';
import { libraryPaths } from '../api/libraryPaths';
import { pageGap } from './pagedLayout';
import { readerSettingsStorageKey } from './readerSettings';

const text = textAuthor.body.text;
const chapter = chapterDefault.body.chapter;
const blocks = chapter.blocks;
const next = chapter.nextId;
const previous = chapter.previousId;
const hintKey = 'oglab.reader.pagesHint';

/** The width the stubbed layout gives the pages, and how many pages sit side by side. */
const viewportWidth = 1200;
let perSpread = 2;

function step(): number {
  return (viewportWidth - pageGap(perSpread) * (perSpread - 1)) / perSpread + pageGap(perSpread);
}

/**
 * jsdom lays nothing out, so the layout is stubbed: the pages' viewport is 1200 × 600, and the
 * chapter's blocks each begin a page of their own, the n-th block on the n-th page, so a chapter
 * of 7 blocks has 7 pages.
 */
function stubLayout() {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function width(this: HTMLElement) {
    return this.matches('[data-pages-viewport], [data-pages-viewport] > article') ? viewportWidth : 0;
  });
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function height(this: HTMLElement) {
    return this.matches('[data-pages-viewport]') ? 600 : 0;
  });
  vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function scrollWidth(this: HTMLElement) {
    const count = this.querySelectorAll('[data-block]').length;

    return this.matches('[data-pages-viewport] > article') ? count * step() - pageGap(perSpread) : 0;
  });
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function rect(this: Element) {
    const block = this.closest('[data-block]');
    const at = block === null ? -1 : Array.from(document.querySelectorAll('[data-block]')).indexOf(block);
    const left = at < 0 ? 0 : at * step();
    const width = this.matches('[data-pages-viewport]') ? viewportWidth : 10;

    return DOMRect.fromRect({ x: left, y: 0, width, height: 10 });
  });
}

/** One page or two: `matchMedia` answers the reader's 1024 px query. */
function stubScreen(wide: boolean) {
  perSpread = wide ? 2 : 1;
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: wide, media: query, addEventListener: () => undefined, removeEventListener: () => undefined }));
}

function serve({ progress = null, chapterBody = chapterDefault.body }: { progress?: JsonBodyType; chapterBody?: JsonBodyType } = {}) {
  const saved: unknown[] = [];

  server.use(
    http.get(libraryPaths.text(text.id), () => HttpResponse.json({ text: { ...text, progress } })),
    http.get(libraryPaths.chapter(text.id, chapter.id), () => HttpResponse.json(chapterBody)),
    http.get(libraryPaths.chapter(text.id, next), () =>
      HttpResponse.json({ chapter: { ...chapter, id: next, title: 'Regas e microvida', previousId: chapter.id, nextId: null } }),
    ),
    http.get(libraryPaths.chapter(text.id, previous), () =>
      HttpResponse.json({ chapter: { ...chapter, id: previous, title: 'Por que solo vivo', previousId: null, nextId: chapter.id } }),
    ),
    http.get(libraryPaths.textMarks(text.id), () => HttpResponse.json(marksDefault.body)),
    http.put(libraryPaths.progress(text.id), async ({ request }) => {
      saved.push(await request.json());
      return new HttpResponse(null, { status: 204 });
    }),
  );
  return saved;
}

async function open(path = `/biblioteca/${text.id}/ler/${chapter.id}`, title = chapter.title) {
  renderRoute(path);
  await screen.findByRole('heading', { level: 1, name: title });
}

function shown(): string {
  return within(document.querySelector('footer') ?? document.body).getByRole('status').textContent;
}

function press(key: string, init: KeyboardEventInit = {}) {
  act(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key, cancelable: true, ...init }));
  });
}

beforeEach(() => {
  window.localStorage.setItem(readerSettingsStorageKey, JSON.stringify({ layout: 'paginas' }));
  window.localStorage.setItem(hintKey, 'visto');
  stubScreen(true);
  stubLayout();
});

afterEach(() => {
  window.localStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('reading as pages', () => {
  it('shows two pages side by side and turns them with the keys', async () => {
    serve();
    await open();

    expect(shown()).toBe('Páginas 1 e 2 de 7');
    expect(screen.getByRole('button', { name: 'Página anterior' })).toBeInTheDocument();
    expect(screen.getByText('← → ou clique nas margens')).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Capítulos' })).not.toBeInTheDocument();

    press('ArrowRight');
    expect(shown()).toBe('Páginas 3 e 4 de 7');
    expect(screen.getByRole('article').style.transform).toBe(`translateX(-${String(2 * step())}px)`);
    press('PageDown');
    expect(shown()).toBe('Páginas 5 e 6 de 7');
    press(' ', { shiftKey: true });
    expect(shown()).toBe('Páginas 3 e 4 de 7');
    press(' ');
    expect(shown()).toBe('Páginas 5 e 6 de 7');
    press('PageUp');
    press('ArrowLeft');
    expect(shown()).toBe('Páginas 1 e 2 de 7');

    // An arrow with Shift grows a selection, and the browser's own shortcuts stay the browser's.
    press('ArrowRight', { shiftKey: true });
    press('ArrowRight', { ctrlKey: true });
    press('Enter');
    expect(shown()).toBe('Páginas 1 e 2 de 7');
  });

  it('turns by the strips, offers the next chapter on the last spread and opens it past the end', async () => {
    const user = userEvent.setup();
    const saved = serve();

    await open();
    await user.click(screen.getByRole('button', { name: 'Próxima página' }));
    await user.click(screen.getByRole('button', { name: 'Próxima página' }));
    await user.click(screen.getByRole('button', { name: 'Próxima página' }));
    expect(shown()).toBe('Página 7 de 7');
    expect(screen.getByRole('button', { name: 'Próximo capítulo' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Página anterior' }));
    expect(shown()).toBe('Páginas 5 e 6 de 7');
    press('ArrowRight');
    press('ArrowRight');
    expect(await screen.findByRole('heading', { level: 1, name: 'Regas e microvida' })).toBeInTheDocument();
    expect(saved.at(-1)).toMatchObject({ chapterId: chapter.id, blockId: blocks[6]?.id });
  });

  it('opens the previous chapter at its last page, and does nothing past the last chapter', async () => {
    serve();
    await open(`/biblioteca/${text.id}/ler/${next}`, 'Regas e microvida');
    for (let turn = 0; turn < 4; turn += 1) {
      press('ArrowRight');
    }
    expect(shown()).toBe('Página 7 de 7');
    expect(screen.getByRole('heading', { level: 1, name: 'Regas e microvida' })).toBeInTheDocument();

    for (let turn = 0; turn < 4; turn += 1) {
      press('ArrowLeft');
    }
    expect(await screen.findByRole('heading', { level: 1, name: chapter.title })).toBeInTheDocument();
    await waitFor(() => {
      expect(shown()).toBe('Página 7 de 7');
    });

    for (let turn = 0; turn < 4; turn += 1) {
      press('ArrowLeft');
    }
    expect(await screen.findByRole('heading', { level: 1, name: 'Por que solo vivo' })).toBeInTheDocument();
    for (let turn = 0; turn < 5; turn += 1) {
      press('ArrowLeft');
    }
    expect(screen.getByRole('heading', { level: 1, name: 'Por que solo vivo' })).toBeInTheDocument();
  });

  it('opens at the saved place, and at a block a search names', async () => {
    serve({ progress: { chapterId: chapter.id, blockId: blocks[3]?.id, percent: 40 } });
    await open();
    expect(shown()).toBe('Páginas 3 e 4 de 7');
  });

  it('opens at the block in the address over the saved place', async () => {
    serve({ progress: { chapterId: chapter.id, blockId: blocks[3]?.id, percent: 40 } });
    await open(`/biblioteca/${text.id}/ler/${chapter.id}?bloco=${blocks[5]?.id ?? ''}`);
    expect(shown()).toBe('Páginas 5 e 6 de 7');
  });

  it('goes to the page of a mark chosen in the notebook', async () => {
    const user = userEvent.setup();

    serve();
    await open();
    await user.click(await screen.findByRole('button', { name: 'Caderno' }));
    await user.click(within(screen.getByRole('region', { name: 'Caderno do capítulo' })).getByRole('button', { name: 'Solo é organismo' }));
    expect(shown()).toBe('Páginas 3 e 4 de 7');
  });

  it('goes to the page of a search result in this chapter', async () => {
    const user = userEvent.setup();

    serve();
    server.use(http.get(`/library/texts/${text.id}/search`, () => HttpResponse.json(searchDefault.body)));
    await open();
    await user.click(screen.getByRole('button', { name: 'Buscar neste texto' }));
    const panel = screen.getByRole('region', { name: 'Buscar neste texto' });

    await user.type(within(panel).getByRole('searchbox', { name: 'Buscar neste texto' }), 'três{Enter}');
    const results = await within(panel).findAllByRole('link');

    await user.click(results[1] ?? panel);
    await waitFor(() => {
      expect(shown()).toBe('Páginas 5 e 6 de 7');
    });
  });

  it('finishes the last chapter from its last spread', async () => {
    const user = userEvent.setup();
    const saved = serve();

    await open(`/biblioteca/${text.id}/ler/${chapter.id}`);
    for (let turn = 0; turn < 3; turn += 1) {
      press('ArrowRight');
    }
    await user.click(screen.getByRole('button', { name: 'Próximo capítulo' }));
    await screen.findByRole('heading', { level: 1, name: 'Regas e microvida' });
    for (let turn = 0; turn < 3; turn += 1) {
      press('ArrowRight');
    }
    await user.click(screen.getByRole('button', { name: 'Concluir leitura' }));
    expect(await screen.findByRole('heading', { level: 1, name: text.title })).toBeInTheDocument();
    expect(saved.at(-1)).toMatchObject({ chapterId: next, blockId: blocks[6]?.id, percent: 100 });
  });

  it('keeps the keys of a field, and the space bar of a control', async () => {
    const user = userEvent.setup();

    serve();
    await open();
    await user.click(screen.getByRole('button', { name: 'Buscar neste texto' }));
    const field = screen.getByRole('searchbox');

    field.focus();
    fireEvent.keyDown(field, { key: 'ArrowRight' });
    expect(shown()).toBe('Páginas 1 e 2 de 7');

    const strip = screen.getByRole('button', { name: 'Próxima página' });
    fireEvent.keyDown(strip, { key: ' ' });
    expect(shown()).toBe('Páginas 1 e 2 de 7');
  });

  it('never turns the text by a click on a computer', async () => {
    const user = userEvent.setup();

    serve();
    await open();
    await user.click(screen.getByText(/Um bom substrato vivo/));
    expect(shown()).toBe('Páginas 1 e 2 de 7');
  });

  it('brings the page of a mark that takes the focus', async () => {
    serve();
    await open();
    const mark = await screen.findByRole('button', { name: /^Revisar/ });

    act(() => {
      mark.focus();
    });
    expect(shown()).toBe('Páginas 5 e 6 de 7');
    act(() => {
      screen.getByRole('heading', { level: 1, name: chapter.title }).focus();
    });
    expect(shown()).toBe('Páginas 5 e 6 de 7');
  });

  it('keeps the same block in view when the text grows', async () => {
    const user = userEvent.setup();

    serve();
    await open();
    press('ArrowRight');
    await user.click(screen.getByRole('button', { name: 'Ajustes de leitura' }));
    const panel = screen.getByRole('region', { name: 'Ajustes de leitura' });

    expect(within(panel).getByText('Em páginas, a largura é a da página.')).toBeInTheDocument();
    expect(within(panel).getByRole('button', { name: /Larga/ })).toBeDisabled();
    await user.click(within(panel).getByRole('button', { name: 'Aumentar o texto' }));
    expect(shown()).toBe('Páginas 3 e 4 de 7');
    expect(screen.getByRole('article').style.fontSize).toBe('20px');

    await user.click(within(panel).getByRole('button', { name: /Rolando/ }));
    expect(screen.getByRole('navigation', { name: 'Capítulos' })).toBeInTheDocument();
    expect(within(panel).getByText('O capítulo numa página só, que desce rolando.')).toBeInTheDocument();
    await user.click(within(panel).getByRole('button', { name: /Páginas/ }));
    expect(JSON.parse(window.localStorage.getItem(readerSettingsStorageKey) ?? '{}')).toMatchObject({ layout: 'paginas', size: 2 });
  });

  it('turns along with the voice reading the chapter', async () => {
    const user = userEvent.setup();
    const utterances: { readonly text: string; onend: (() => void) | null }[] = [];

    vi.stubGlobal('speechSynthesis', { speak: (utterance: { readonly text: string; onend: (() => void) | null }) => utterances.push(utterance), cancel: vi.fn(), getVoices: () => [] });
    vi.stubGlobal(
      'SpeechSynthesisUtterance',
      class {
        public lang = '';
        public voice = null;
        public onend: (() => void) | null = null;
        public constructor(public readonly text: string) {}
      },
    );
    serve();
    await open();
    await user.click(screen.getByRole('button', { name: 'Ajustes de leitura' }));
    await user.click(screen.getByRole('checkbox', { name: 'Ouvir o capítulo com a voz do aparelho' }));
    // The heading, the paragraph and the list's three items, then the quote: the fourth block.
    for (let part = 0; part < 5; part += 1) {
      act(() => {
        utterances.at(-1)?.onend?.();
      });
    }
    expect(shown()).toBe('Páginas 3 e 4 de 7');
  });
});

describe('a PDF read as pages', () => {
  const image = blocks.find((block) => block.type === 'image')?.image;
  const pages = Array.from({ length: 5 }, (_, at) => ({
    id: `7b1a0000-0000-4000-8000-0000000000b${String(at)}`,
    type: 'page',
    level: null,
    ordered: null,
    text: `Página ${String(at + 1)}.`,
    image,
    emphasis: [],
  }));
  const pdfBody = { chapter: { ...chapter, blocks: pages } };

  it('opens on its first page, its title only read, and turns by a click on either page', async () => {
    serve({ chapterBody: pdfBody });
    await open();

    expect(screen.getByRole('heading', { level: 1, name: chapter.title }).parentElement).toHaveClass('sr-only');
    expect(shown()).toBe('Páginas 1 e 2 de 5');
    expect(screen.getByText('← → ou clique na página')).toBeInTheDocument();
    const viewport = document.querySelector('[data-pages-viewport]');

    fireEvent.pointerDown(viewport ?? document.body);
    fireEvent.click(viewport ?? document.body, { clientX: 900 });
    expect(shown()).toBe('Páginas 3 e 4 de 5');
    fireEvent.click(viewport ?? document.body, { clientX: 300 });
    expect(shown()).toBe('Páginas 1 e 2 de 5');
  });

  it('enlarges a page, and closes it', async () => {
    const user = userEvent.setup();

    serve({ chapterBody: pdfBody });
    server.use(http.get('/media/images/:id', () => new HttpResponse(new Uint8Array([1, 2, 3]), { headers: { 'Content-Type': 'image/png' } })));
    await open();
    const zoom = await screen.findAllByRole('button', { name: 'Ampliar a página' });
    // The magnifier sits in the corner of a frame shaped as the page, never past the page's edge.
    const frame = zoom[0]?.parentElement;

    expect(frame).toContainElement(screen.getAllByRole('img', { name: /^Página do PDF/ })[0] ?? null);
    expect(frame?.style.aspectRatio).toMatch(/^\d+ \/ \d+$/);
    expect(frame?.style.width).toMatch(/^min\(100%, [\d.]+px\)$/);

    await user.click(zoom[0] ?? document.body);
    const dialog = screen.getByRole('dialog', { name: 'Página ampliada' });

    expect(within(dialog).getByRole('img', { name: /^Página do PDF/ })).toBeInTheDocument();
    expect(shown()).toBe('Páginas 1 e 2 de 5');
    press('ArrowRight');
    await user.click(within(dialog).getByRole('button', { name: 'Fechar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('reading as pages on a phone', () => {
  beforeEach(() => {
    stubScreen(false);
  });

  it('shows how to turn the first time, once', async () => {
    const user = userEvent.setup();

    window.localStorage.removeItem(hintKey);
    serve();
    await open();

    expect(shown()).toBe('Página 1 de 7');
    const hint = screen.getByRole('group', { name: 'Como virar a página' });

    await user.click(within(hint).getByRole('button', { name: 'Entendi' }));
    expect(screen.queryByRole('group', { name: 'Como virar a página' })).not.toBeInTheDocument();
    expect(window.localStorage.getItem(hintKey)).toBe('visto');
  });

  it('turns by a tap on the edges and a swipe, never by the middle, a mark or a selection', async () => {
    serve();
    await open();
    const viewport = document.querySelector('[data-pages-viewport]') ?? document.body;

    expect(screen.getByRole('button', { name: 'Próxima página' })).toHaveClass('sr-only');
    fireEvent.click(viewport, { clientX: 1100 });
    expect(shown()).toBe('Página 2 de 7');
    fireEvent.click(viewport, { clientX: 100 });
    expect(shown()).toBe('Página 1 de 7');
    fireEvent.click(viewport, { clientX: 600 });
    expect(shown()).toBe('Página 1 de 7');

    fireEvent.click(await screen.findByRole('button', { name: /^Definição/ }), { clientX: 1100 });
    expect(shown()).toBe('Página 1 de 7');

    fireEvent.touchStart(viewport, { touches: [{ clientX: 300, clientY: 200 }] });
    fireEvent.touchEnd(viewport, { changedTouches: [{ clientX: 100, clientY: 210 }] });
    expect(shown()).toBe('Página 2 de 7');
    fireEvent.touchStart(viewport, { touches: [{ clientX: 100, clientY: 200 }] });
    fireEvent.touchEnd(viewport, { changedTouches: [{ clientX: 300, clientY: 200 }] });
    expect(shown()).toBe('Página 1 de 7');
    fireEvent.touchStart(viewport, { touches: [{ clientX: 100, clientY: 200 }] });
    fireEvent.touchEnd(viewport, { changedTouches: [{ clientX: 120, clientY: 400 }] });
    fireEvent.touchEnd(viewport, { changedTouches: [] });
    fireEvent.touchStart(viewport, { touches: [] });
    fireEvent.touchEnd(viewport, { changedTouches: [{ clientX: 120, clientY: 400 }] });
    expect(shown()).toBe('Página 1 de 7');

    // A selected passage is only cleared by the press that ends it.
    const words = screen.getByText(/Um bom substrato vivo/).firstChild ?? document.body;
    const range = document.createRange();
    range.setStart(words, 0);
    range.setEnd(words, 6);
    window.getSelection()?.removeAllRanges();
    window.getSelection()?.addRange(range);
    fireEvent.pointerDown(viewport);
    window.getSelection()?.removeAllRanges();
    fireEvent.click(viewport, { clientX: 1100 });
    expect(shown()).toBe('Página 1 de 7');
    window.getSelection()?.addRange(range);
    fireEvent.touchStart(viewport, { touches: [{ clientX: 300, clientY: 200 }] });
    fireEvent.touchEnd(viewport, { changedTouches: [{ clientX: 100, clientY: 200 }] });
    expect(shown()).toBe('Página 1 de 7');
    window.getSelection()?.removeAllRanges();
  });
});
