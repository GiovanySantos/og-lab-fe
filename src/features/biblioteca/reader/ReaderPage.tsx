import { useQueryClient } from '@tanstack/react-query';
import { type CSSProperties, useCallback, useEffect, useEffectEvent, useId, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';

import { Button } from '../../../components/Button';
import { PageTitle } from '../../../components/PageTitle';
import { isContractError } from '../../../lib/httpErrors';
import { libraryApi, refreshLibrary, refreshMarks, useChapter, useLibraryText, useTextMarks } from '../api/libraryApi';
import { type Chapter, type LibraryText, libraryErrors, type Mark, type MarkColor, type TextProgress } from '../api/libraryContract';
import { bibliotecaPaths } from '../bibliotecaPaths';
import { ChapterMarks } from '../marks/ChapterMarks';
import { MarkEditor } from '../marks/MarkEditor';
import { type MarkDraft, markSaveErrors } from '../marks/markModel';
import { MarkToolbar } from '../marks/MarkToolbar';
import { type SelectedPassage, selectedPassage } from '../marks/selectionOffsets';
import { ChapterBlock } from './ChapterBlocks';
import { useChapterVoice } from './chapterVoice';
import { percentAt, progressSaveDelayMs } from './readerProgress';
import { ReaderSettingsPanel } from './ReaderSettingsPanel';
import { TextSearch } from './TextSearch';
import {
  loadReaderFont,
  type ReaderFont,
  type ReaderSettings,
  readerSizes,
  type ReaderSpacing,
  type ReaderTheme,
  type ReaderWidth,
  readReaderSettings,
  saveReaderSettings,
} from './readerSettings';

/** Each theme's page and ink; the muted ink keeps 5.4:1 or more on its page. */
const themeClasses: Readonly<Record<ReaderTheme, { readonly page: string; readonly muted: string; readonly bar: string }>> = {
  escuro: { page: 'bg-plant-black text-off-white', muted: 'text-green-gray', bar: 'bg-plant-black/95' },
  papel: { page: 'bg-off-white text-plant-black', muted: 'text-paper-muted', bar: 'bg-off-white/95' },
  sepia: { page: 'bg-sepia-paper text-sepia-ink', muted: 'text-sepia-muted', bar: 'bg-sepia-paper/95' },
};

const fontFamilies: Readonly<Record<ReaderFont, string>> = {
  roboto: "'Roboto Variable', ui-sans-serif, system-ui, sans-serif",
  literata: "'Literata Variable', Georgia, 'Times New Roman', serif",
  dyslexic: "'OpenDyslexic OG', 'Roboto Variable', ui-sans-serif, system-ui, sans-serif",
};

const lineHeights: Readonly<Record<ReaderSpacing, number>> = { justo: 1.45, normal: 1.7, folgado: 1.95 };
const columnWidths: Readonly<Record<ReaderWidth, string>> = { estreita: '34rem', media: '42rem', larga: '52rem' };

/**
 * The Foco reader (the canvas approved by the owner on 2026-12-28): one chapter on a quiet page,
 * outside the app's shell, with its own bar (the way back, «Sumário», «Aa» and «Sair do foco»)
 * and the reader's settings. Where the person stops is saved, and they come back there.
 */
export function ReaderPage() {
  const { textId = '', chapterId: chapterParam } = useParams();
  const text = useLibraryText(textId);
  const data = text.data;
  const placeChapter = data?.progress?.chapterId;
  const fromPlace = data?.chapters.some((entry) => entry.id === placeChapter) === true ? placeChapter : undefined;
  const chapterId = chapterParam ?? fromPlace ?? data?.chapters[0]?.id;
  const chapter = useChapter(textId, data === undefined ? undefined : chapterId);
  const [settings, setSettings] = useState<ReaderSettings>(readReaderSettings);
  const theme = themeClasses[settings.theme];

  useEffect(() => {
    void loadReaderFont(settings.font);
  }, [settings.font]);

  const change = (next: ReaderSettings) => {
    setSettings(next);
    saveReaderSettings(next);
  };

  const missing =
    (text.isError && isContractError(text.error, 404, libraryErrors.notFound)) ||
    (chapter.isError && isContractError(chapter.error, 404, libraryErrors.notFound)) ||
    (data !== undefined && chapterId === undefined);
  const failed = !missing && (text.isError || chapter.isError);

  return (
    <div className={`flex min-h-dvh flex-col ${theme.page}`}>
      {data === undefined || chapter.data === undefined || missing || failed ? (
        <>
          <title>Biblioteca · OGLAB</title>
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-5 py-8">
            <Link to={bibliotecaPaths.text(textId)} className="text-back font-semibold underline-offset-4 hover:underline">
              <span aria-hidden="true">‹ </span>Voltar ao texto
            </Link>
            <PageTitle>{data?.title ?? 'Biblioteca'}</PageTitle>
            {missing ? (
              <p role="alert">Este capítulo não existe ou você não tem acesso a ele.</p>
            ) : failed ? (
              <div className="flex flex-col items-start gap-3">
                <p role="alert">Não foi possível carregar o capítulo.</p>
                <Button
                  variant="secondary"
                  onClick={() => {
                    void text.refetch();
                    void chapter.refetch();
                  }}
                >
                  Tentar novamente
                </Button>
              </div>
            ) : (
              <p role="status">Carregando o capítulo…</p>
            )}
          </div>
        </>
      ) : (
        <Reading key={chapter.data.id} text={data} chapter={chapter.data} settings={settings} onChange={change} />
      )}
    </div>
  );
}

interface ReadingProps {
  readonly text: LibraryText;
  readonly chapter: Chapter;
  readonly settings: ReaderSettings;
  readonly onChange: (settings: ReaderSettings) => void;
}

function Reading({ text, chapter, settings, onChange }: ReadingProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const askedBlock = searchParams.get('bloco');
  const [panel, setPanel] = useState<Panel | null>(null);
  const marks = useTextMarks(text.id);
  const canMark = marks.isSuccess;
  const chapterMarks = (marks.data ?? []).filter((mark) => mark.chapterId === chapter.id);
  const [passage, setPassage] = useState<SelectedPassage | null>(null);
  const [draft, setDraft] = useState<MarkDraft | null>(null);
  const [notice, setNotice] = useState('');
  const voice = useChapterVoice(chapter.blocks);
  const articleRef = useRef<HTMLElement>(null);
  const panelId = useId();
  const theme = themeClasses[settings.theme];
  const index = text.chapters.findIndex((entry) => entry.id === chapter.id);
  const position = `Cap. ${String(index + 1)} de ${String(text.chapters.length)}`;
  const pendingPlace = useRef<TextProgress | null>(null);
  const savedPlace = useRef<string>(text.progress === null ? '' : `${text.progress.chapterId}:${text.progress.blockId}:${String(text.progress.percent)}`);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const lastBlock = chapter.blocks.at(-1);
  const titleRef = useRef<HTMLHeadingElement>(null);

  const flush = useCallback(() => {
    clearTimeout(timer.current);

    const place = pendingPlace.current;

    if (place === null) {
      return;
    }

    const key = `${place.chapterId}:${place.blockId}:${String(place.percent)}`;

    pendingPlace.current = null;
    if (key !== savedPlace.current) {
      savedPlace.current = key;
      libraryApi.saveProgress(text.id, place).then(
        () => {
          refreshLibrary(queryClient);
        },
        () => {
          // A place that could not be saved is only not remembered; reading goes on.
          savedPlace.current = '';
        },
      );
    }
  }, [queryClient, text.id]);

  const remember = useCallback(
    (blockId: string, finished = false, now = false) => {
      pendingPlace.current = { chapterId: chapter.id, blockId, percent: percentAt(text, chapter, blockId, finished) };
      clearTimeout(timer.current);
      if (now) {
        flush();
      } else {
        timer.current = setTimeout(flush, progressSaveDelayMs);
      }
    },
    [chapter, flush, text],
  );

  // Opening a chapter is a place already; leaving the page saves the last one at once. The
  // chapter's title takes focus first, as every page's h1 does (`PageTitle`).
  const open = useEffectEvent(() => {
    titleRef.current?.focus({ preventScroll: true });
    const first = chapter.blocks[0];
    const asked = chapter.blocks.find((block) => block.id === askedBlock);
    const kept = asked ?? (text.progress?.chapterId === chapter.id ? chapter.blocks.find((block) => block.id === text.progress?.blockId) : undefined);
    const element = kept === undefined ? null : document.querySelector(`[data-block="${kept.id}"]`);

    if (element !== null && typeof element.scrollIntoView === 'function') {
      element.scrollIntoView({ block: 'start' });
    } else {
      document.documentElement.scrollTop = 0;
    }
    if (first !== undefined && kept === undefined) {
      remember(first.id);
    }
  });

  useEffect(() => {
    open();
    return flush;
  }, [chapter.id, flush]);

  // A search result or a notebook card names a block: the page goes there, even in this chapter.
  useEffect(() => {
    const element = askedBlock === null ? null : document.querySelector(`[data-block="${askedBlock}"]`);

    if (element !== null && typeof element.scrollIntoView === 'function') {
      element.scrollIntoView({ block: 'start' });
    }
  }, [askedBlock]);

  // The block at the top of the page is where the person is.
  useEffect(() => {
    let frame = 0;

    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const top = document.querySelector('[data-reader-bar]')?.getBoundingClientRect().bottom ?? 0;
        const blocks = Array.from(document.querySelectorAll<HTMLElement>('[data-block]'));
        const current = blocks.find((element) => element.getBoundingClientRect().bottom > top + 8);
        const id = current?.dataset['block'];

        if (id !== undefined) {
          remember(id);
        }
      });
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll);
    };
  }, [remember]);

  const goTo = (target: string | null) => {
    if (target !== null) {
      flush();
      void navigate(bibliotecaPaths.read(text.id, target));
    }
  };

  const columnStyle: CSSProperties = {
    fontFamily: fontFamilies[settings.font],
    fontSize: `${String(readerSizes[settings.size] ?? 18)}px`,
    lineHeight: lineHeights[settings.spacing],
    maxWidth: columnWidths[settings.width],
  };

  const toggle = (which: Panel) => {
    setPanel((open) => (open === which ? null : which));
  };

  // A passage selected in one block's text offers the toolbar; anything else hides it.
  useEffect(() => {
    if (!canMark) {
      return undefined;
    }

    const onSelection = () => {
      const article = articleRef.current;
      setPassage(article === null ? null : selectedPassage(window.getSelection(), article));
    };

    document.addEventListener('selectionchange', onSelection);
    return () => {
      document.removeEventListener('selectionchange', onSelection);
    };
  }, [canMark]);

  const clearSelection = () => {
    window.getSelection()?.removeAllRanges();
    setPassage(null);
  };

  const markNow = (color: MarkColor) => {
    if (passage === null) {
      return;
    }
    clearSelection();
    setNotice('');
    libraryApi.createMark(text.id, { chapterId: chapter.id, ...passage, color, note: '', topic: null, hidden: null }).then(
      () => {
        refreshMarks(queryClient);
        setNotice('Trecho marcado.');
      },
      (error: unknown) => {
        setNotice(isContractError(error, 409, libraryErrors.limitReached) ? markSaveErrors.limit : markSaveErrors.failed);
      },
    );
  };

  const openEditor = (pin: boolean) => {
    if (passage !== null) {
      setDraft({ kind: 'new', chapterId: chapter.id, passage, color: 'importante', pin });
      clearSelection();
    }
  };

  const copyQuote = () => {
    if (passage !== null) {
      const quotation = `“${passage.quote}” (${text.title}, ${chapter.title})`;

      clearSelection();
      navigator.clipboard.writeText(quotation).then(
        () => {
          setNotice('Citação copiada.');
        },
        () => {
          setNotice('Não foi possível copiar a citação.');
        },
      );
    }
  };

  const openMark = (mark: Mark) => {
    setDraft({ kind: 'edit', mark });
  };

  const goToMark = (mark: Mark) => {
    setPanel(null);
    const element = document.querySelector(`[data-block="${mark.blockId ?? ''}"]`);

    if (element !== null && typeof element.scrollIntoView === 'function') {
      element.scrollIntoView({ block: 'center' });
    }
  };

  return (
    <>
      <title>{`${chapter.title} · ${text.title} · Biblioteca · OGLAB`}</title>
      <header data-reader-bar="" className={`sticky top-0 z-10 border-b border-current/15 backdrop-blur ${theme.bar}`}>
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2">
          <Link to={bibliotecaPaths.text(text.id)} className="min-w-0 flex-1 truncate font-semibold underline-offset-4 hover:underline">
            <span aria-hidden="true">‹ </span>
            {text.title}
          </Link>
          <span className={`hidden text-sm sm:inline ${theme.muted}`}>{`${position} · ${chapter.title}`}</span>
          <div className="flex gap-1">
            <BarButton expanded={panel === 'sumario'} controls={panelId} onClick={() => { toggle('sumario'); }}>
              Sumário
            </BarButton>
            {canMark && (
              <BarButton expanded={panel === 'caderno'} controls={panelId} onClick={() => { toggle('caderno'); }}>
                Caderno
              </BarButton>
            )}
            <BarButton expanded={panel === 'busca'} controls={panelId} label="Buscar neste texto" onClick={() => { toggle('busca'); }}>
              Buscar
            </BarButton>
            <BarButton expanded={panel === 'ajustes'} controls={panelId} label="Ajustes de leitura" onClick={() => { toggle('ajustes'); }}>
              Aa
            </BarButton>
            <Link to={bibliotecaPaths.text(text.id)} className="flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold hover:bg-current/10">
              Sair do foco
            </Link>
          </div>
          {/* The closed beta's «BETA» button on phones, drawn here by its own root (src/features/beta). */}
          <div data-beta-slot="" className="flex flex-none md:hidden" />
        </div>
        <div id={panelId}>
          {panel === 'sumario' && (
            <nav aria-label="Sumário" className="mx-auto max-w-5xl px-4 pb-3">
              <ol className="flex max-h-[60dvh] flex-col gap-0.5 overflow-y-auto">
                {text.chapters.map((entry, at) => (
                  <li key={entry.id}>
                    <Link
                      to={bibliotecaPaths.read(text.id, entry.id)}
                      aria-current={entry.id === chapter.id ? 'page' : undefined}
                      onClick={() => {
                        flush();
                        setPanel(null);
                      }}
                      className="flex min-h-11 items-center gap-3 rounded-lg px-3 hover:bg-current/10 aria-[current=page]:font-bold"
                    >
                      <span className={`w-6 text-right ${theme.muted}`}>{at + 1}</span>
                      {entry.title}
                    </Link>
                  </li>
                ))}
              </ol>
            </nav>
          )}
          {panel === 'ajustes' && (
            <ReaderSettingsPanel
              settings={settings}
              onChange={onChange}
              voice={voice.available ? { speaking: voice.speaking, onToggle: (on) => { if (on) { voice.start(); } else { voice.stop(); } } } : undefined}
            />
          )}
          {panel === 'caderno' && <ChapterMarks marks={chapterMarks} mutedClass={theme.muted} onGo={goToMark} onOpen={openMark} />}
          {panel === 'busca' && (
            <TextSearch
              text={text}
              mutedClass={theme.muted}
              onGo={() => {
                flush();
                setPanel(null);
              }}
            />
          )}
        </div>
      </header>
      <main className="flex-1 px-5 py-10">
        <article ref={articleRef} style={columnStyle} className="mx-auto">
          <p className={`text-[0.8em] font-semibold tracking-wide uppercase ${theme.muted}`}>{`Capítulo ${String(index + 1)}`}</p>
          <h1 ref={titleRef} tabIndex={-1} className="mt-1 mb-6 font-[inherit] text-[1.8em] leading-tight font-bold wrap-break-word">
            {chapter.title}
          </h1>
          {chapter.blocks.length === 0 ? (
            <p className={theme.muted}>Este capítulo ainda não tem texto.</p>
          ) : (
            chapter.blocks.map((block) => (
              <ChapterBlock
                key={block.id}
                block={block}
                marking={canMark ? { marks: chapterMarks.filter((mark) => mark.blockId === block.id), onOpen: openMark } : undefined}
              />
            ))
          )}
          <nav aria-label="Capítulos" className="mt-12 flex flex-wrap justify-between gap-3 border-t border-current/15 pt-6 font-body text-base">
            {chapter.previousId === null ? <span /> : <Button variant="secondary" onClick={() => { goTo(chapter.previousId); }}>Capítulo anterior</Button>}
            {chapter.nextId !== null ? (
              <Button onClick={() => { goTo(chapter.nextId); }}>Próximo capítulo</Button>
            ) : (
              lastBlock !== undefined && (
                <Button
                  onClick={() => {
                    remember(lastBlock.id, true, true);
                    void navigate(bibliotecaPaths.text(text.id));
                  }}
                >
                  Concluir leitura
                </Button>
              )
            )}
          </nav>
        </article>
      </main>
      <p role="status" className="sr-only">
        {notice}
      </p>
      {passage !== null && draft === null && (
        <MarkToolbar
          onColor={markNow}
          onNote={() => {
            openEditor(false);
          }}
          onPin={() => {
            openEditor(true);
          }}
          onCopy={copyQuote}
        />
      )}
      {draft !== null && (
        <MarkEditor
          textId={text.id}
          draft={draft}
          onDone={() => {
            setDraft(null);
          }}
        />
      )}
    </>
  );
}

type Panel = 'sumario' | 'ajustes' | 'caderno' | 'busca';

interface BarButtonProps {
  readonly expanded: boolean;
  readonly controls: string;
  readonly label?: string;
  readonly onClick: () => void;
  readonly children: string;
}

function BarButton({ expanded, controls, label, onClick, children }: BarButtonProps) {
  return (
    <button
      type="button"
      aria-expanded={expanded}
      aria-controls={controls}
      aria-label={label}
      onClick={onClick}
      className="flex min-h-11 cursor-pointer items-center rounded-lg px-3 text-sm font-semibold hover:bg-current/10 aria-expanded:bg-current/15"
    >
      {children}
    </button>
  );
}
