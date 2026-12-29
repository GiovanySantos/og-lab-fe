import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import chapterDefault from '../../../../contracts/library/v1/chapter.default.json';
import notFound from '../../../../contracts/library/v1/not-found.json';
import textAuthor from '../../../../contracts/library/v1/text.author.json';
import unavailable from '../../../../contracts/library/v1/unavailable.json';
import { renderRoute } from '../../../test/renderRoute';
import { server } from '../../../test/server';
import { parseChapterBody, parseTextBody } from '../api/libraryContract';
import { libraryPaths } from '../api/libraryPaths';
import { percentAt } from './readerProgress';
import { readerSettingsStorageKey } from './readerSettings';

const text = textAuthor.body.text;
const chapter = chapterDefault.body.chapter;

function serveText(progress: unknown = null) {
  const saved: unknown[] = [];

  server.use(
    http.get(libraryPaths.text(text.id), () => HttpResponse.json({ text: { ...text, progress } })),
    http.get(libraryPaths.chapter(text.id, chapter.id), () => HttpResponse.json(chapterDefault.body)),
    http.put(libraryPaths.progress(text.id), async ({ request }) => {
      saved.push(await request.json());
      return new HttpResponse(null, { status: 204 });
    }),
  );
  return saved;
}

afterEach(() => {
  window.localStorage.clear();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('the Foco reader', () => {
  it('shows the chapter in the reader\'s settings, outside the shell, and saves the place it opens at', async () => {
    const saved = serveText();

    renderRoute(`/biblioteca/${text.id}/ler/${chapter.id}`);

    const title = await screen.findByRole('heading', { level: 1, name: chapter.title });

    await waitFor(() => {
      expect(title).toHaveFocus();
    });
    expect(document.title).toBe(`${chapter.title} · ${text.title} · Biblioteca · OGLAB`);
    expect(screen.queryByRole('navigation', { name: 'Áreas' })).not.toBeInTheDocument();
    expect(document.querySelector('[data-reader-bar] [data-beta-slot]')).not.toBeNull();
    expect(screen.getByText('Cap. 2 de 4 · Montando o substrato')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'A receita base' })).toBeInTheDocument();
    expect(screen.getByText('estrutura').tagName).toBe('STRONG');
    expect(screen.getByText('três semanas').tagName).toBe('EM');
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
    expect(screen.getByRole('complementary', { name: 'Nota do Professor' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /A mistura pronta/ })).toBeInTheDocument();
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 2600));
    });
    expect(saved).toEqual([{ chapterId: chapter.id, blockId: chapter.blocks[0]?.id, percent: 20 }]);
  });

  it('opens at the saved chapter, and keeps the place it was at', async () => {
    const saved = serveText({ chapterId: chapter.id, blockId: chapter.blocks[3]?.id, percent: 40 });

    renderRoute(`/biblioteca/${text.id}/ler`);
    expect(await screen.findByRole('heading', { level: 1, name: chapter.title })).toBeInTheDocument();
    expect(saved).toEqual([]);
  });

  it('loads a chapter image only once it nears the screen', async () => {
    // Opening at the place already saved saves nothing, so no save outlives the test.
    const saved = serveText({ chapterId: chapter.id, blockId: chapter.blocks[0]?.id, percent: 20 });
    const observers: { readonly callback: (entries: { readonly isIntersecting: boolean }[]) => void; readonly margin: string | undefined }[] = [];
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(callback: (entries: { readonly isIntersecting: boolean }[]) => void, options?: { readonly rootMargin?: string }) {
          observers.push({ callback, margin: options?.rootMargin });
        }

        observe() {
          return undefined;
        }

        disconnect() {
          return undefined;
        }
      },
    );
    const asked: string[] = [];
    server.events.on('request:start', ({ request }) => {
      if (new URL(request.url).pathname.startsWith('/media/images/')) {
        asked.push(request.url);
      }
    });

    renderRoute(`/biblioteca/${text.id}/ler/${chapter.id}`);

    expect(await screen.findByRole('img', { name: /A mistura pronta.*: carregando$/ })).toBeInTheDocument();
    expect(asked).toEqual([]);
    const image = observers.find((observer) => observer.margin === '800px');
    act(() => {
      image?.callback([{ isIntersecting: false }]);
    });
    expect(asked).toEqual([]);
    act(() => {
      image?.callback([{ isIntersecting: true }]);
    });
    await waitFor(() => {
      expect(asked).toHaveLength(1);
    });
    expect(saved).toEqual([]);
    server.events.removeAllListeners();
  });

  it('shows a PDF page as its image, its words only for assistive technology', async () => {
    const image = chapter.blocks.find((block) => block.type === 'image')?.image;
    const pages = [
      { id: '7b1a0000-0000-4000-8000-0000000000a1', type: 'page', level: null, ordered: null, text: 'MÓDULO 1\nAs raízes crescem.', image, emphasis: [] },
      { id: '7b1a0000-0000-4000-8000-0000000000a2', type: 'page', level: null, ordered: null, text: '', image, emphasis: [] },
    ];
    serveText({ chapterId: chapter.id, blockId: pages[0]?.id, percent: 0 });
    server.use(http.get(libraryPaths.chapter(text.id, chapter.id), () => HttpResponse.json({ chapter: { ...chapter, blocks: pages } })));

    renderRoute(`/biblioteca/${text.id}/ler/${chapter.id}`);

    expect(await screen.findByRole('img', { name: /^Página do PDF/ })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /^Página escaneada, sem texto/ })).toBeInTheDocument();
    const words = screen.getByText(/As raízes crescem/);
    expect(words).toHaveClass('sr-only');
    expect(document.querySelector('[data-block-text]')).toBeNull();
  });

  it('changes and keeps the reading settings', async () => {
    const user = userEvent.setup();

    serveText();
    renderRoute(`/biblioteca/${text.id}/ler/${chapter.id}`);
    await screen.findByRole('heading', { level: 1, name: chapter.title });
    await user.click(screen.getByRole('button', { name: 'Ajustes de leitura' }));

    const panel = screen.getByRole('region', { name: 'Ajustes de leitura' });

    await user.click(within(panel).getByRole('button', { name: /Sépia/ }));
    await user.click(within(panel).getByRole('button', { name: /Literata/ }));
    await user.click(within(panel).getByRole('button', { name: 'Aumentar o texto' }));
    await user.click(within(panel).getByRole('button', { name: /Folgado/ }));
    await user.click(within(panel).getByRole('button', { name: /Larga/ }));

    expect(within(panel).getByRole('button', { name: /Sépia/ })).toHaveAttribute('aria-pressed', 'true');
    expect(JSON.parse(window.localStorage.getItem(readerSettingsStorageKey) ?? '{}')).toEqual({
      theme: 'sepia',
      font: 'literata',
      size: 2,
      spacing: 'folgado',
      width: 'larga',
      layout: 'rolando',
    });

    const article = screen.getByRole('article');


    expect([article.style.fontSize, article.style.lineHeight, article.style.maxWidth]).toEqual(['20px', '1.95', '52rem']);
    expect(article.style.fontFamily).toContain('Literata Variable');
    await user.click(within(panel).getByRole('button', { name: 'Diminuir o texto' }));
    expect(article.style.fontSize).toBe('18px');
  });

  it('reads the chapter aloud with the device\'s voice, and stops', async () => {
    const user = userEvent.setup();
    const spoken: string[] = [];
    const cancel = vi.fn();

    vi.stubGlobal('speechSynthesis', { speak: (utterance: { text: string }) => spoken.push(utterance.text), cancel, getVoices: () => [] });
    vi.stubGlobal(
      'SpeechSynthesisUtterance',
      class {
        public lang = '';
        public voice = null;
        public constructor(public readonly text: string) {}
      },
    );
    serveText();
    renderRoute(`/biblioteca/${text.id}/ler/${chapter.id}`);
    await screen.findByRole('heading', { level: 1, name: chapter.title });
    await user.click(screen.getByRole('button', { name: 'Ajustes de leitura' }));

    const listen = screen.getByRole('checkbox', { name: 'Ouvir o capítulo com a voz do aparelho' });

    await user.click(listen);
    expect(listen).toBeChecked();
    expect(spoken).toEqual([chapter.blocks[0]?.text]);
    await user.click(listen);
    expect(listen).not.toBeChecked();
    expect(cancel).toHaveBeenCalled();
  });

  it('offers no listening where the browser cannot speak', async () => {
    const user = userEvent.setup();

    serveText();
    renderRoute(`/biblioteca/${text.id}/ler/${chapter.id}`);
    await screen.findByRole('heading', { level: 1, name: chapter.title });
    await user.click(screen.getByRole('button', { name: 'Ajustes de leitura' }));
    expect(screen.queryByRole('checkbox', { name: 'Ouvir o capítulo com a voz do aparelho' })).not.toBeInTheDocument();
  });

  it('lists the chapters and goes to the next one', async () => {
    const user = userEvent.setup();
    const next = chapter.nextId;

    serveText();
    server.use(
      http.get(libraryPaths.chapter(text.id, next), () =>
        HttpResponse.json({ chapter: { ...chapter, id: next, title: 'Regas e microvida', previousId: chapter.id, nextId: null } }),
      ),
    );
    renderRoute(`/biblioteca/${text.id}/ler/${chapter.id}`);
    await screen.findByRole('heading', { level: 1, name: chapter.title });
    await user.click(screen.getByRole('button', { name: 'Sumário' }));
    expect(within(screen.getByRole('navigation', { name: 'Sumário' })).getAllByRole('link')).toHaveLength(text.chapters.length);
    await user.click(screen.getByRole('button', { name: 'Próximo capítulo' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Regas e microvida' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Concluir leitura' })).toBeInTheDocument();
  });

  it('tells a missing chapter from a failed one', async () => {
    server.use(http.get(libraryPaths.text(text.id), () => HttpResponse.json(notFound.body, { status: notFound.status })));
    renderRoute(`/biblioteca/${text.id}/ler/${chapter.id}`);
    expect(await screen.findByText('Este capítulo não existe ou você não tem acesso a ele.')).toBeInTheDocument();
  });

  it('offers a retry when the chapter does not load', async () => {
    serveText();
    server.use(http.get(libraryPaths.chapter(text.id, chapter.id), () => HttpResponse.json(unavailable.body, { status: unavailable.status })));
    renderRoute(`/biblioteca/${text.id}/ler/${chapter.id}`);
    expect(await screen.findByText('Não foi possível carregar o capítulo.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument();
  });
});

describe('percentAt', () => {
  const parsedText = parseTextBody(textAuthor.body);
  const parsedChapter = parseChapterBody(chapterDefault.body);

  it('counts the words of the chapters and blocks before the place', () => {
    expect(percentAt(parsedText, parsedChapter, parsedChapter.blocks[0]?.id ?? '')).toBe(Math.floor((100 * 2140) / 10_320));
    expect(percentAt(parsedText, parsedChapter, parsedChapter.blocks[1]?.id ?? '')).toBe(Math.floor((100 * (2140 + 3)) / 10_320));
    expect(percentAt(parsedText, parsedChapter, '', true)).toBe(100);
    expect(percentAt({ ...parsedText, chapters: [] }, parsedChapter, '')).toBe(0);
  });
});
