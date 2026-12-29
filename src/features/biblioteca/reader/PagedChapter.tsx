import {
  type CSSProperties,
  type FocusEvent,
  type MouseEvent,
  type ReactNode,
  type RefObject,
  type TouchEvent,
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

import { Button } from '../../../components/Button';
import { useMediaQuery } from '../../../lib/useMediaQuery';
import {
  keepsKeysSelector,
  keepsPageSelector,
  ownsSpaceSelector,
  pageAt,
  pageGap,
  pagesIn,
  pageWidth,
  spreadLabel,
  spreadStart,
  type TurnDirection,
  turnOfKey,
  turnOfPress,
  turnOfSwipe,
  twoPagesQuery,
} from './pagedLayout';

/**
 * Where the pages open: at the first page, at the last (coming back from the next chapter), or at
 * the page that holds a block. `seq` tells two asks for the same place apart.
 */
export type PageTarget =
  | { readonly seq: number; readonly kind: 'start' }
  | { readonly seq: number; readonly kind: 'end' }
  | { readonly seq: number; readonly kind: 'block'; readonly blockId: string };

interface PagedChapterProps {
  /** Every block is a PDF's page: the left page goes back and the right one forward. */
  readonly pdf: boolean;
  readonly target: PageTarget;
  /** While a dialog is open over the reader, the keys are its own. */
  readonly keysOff: boolean;
  readonly articleRef: RefObject<HTMLElement | null>;
  /** The reader's font, size and spacing, set on the flow. */
  readonly articleStyle: CSSProperties;
  /** Changes whenever the flow may break into other pages (the font, its size, the spacing). */
  readonly layoutKey: string;
  readonly mutedClass: string;
  /** The block at the top of the spread, each time it changes: where the person is. */
  readonly onPlace: (blockId: string) => void;
  /** A turn past the chapter's first or last page. */
  readonly onBeyond: (direction: TurnDirection) => void;
  /** Shown beside the count on the chapter's last spread: the next chapter, or the end. */
  readonly ending: ReactNode;
  /** The chapter, drawn for pages as tall as `pageHeight`. */
  readonly children: (pageHeight: number) => ReactNode;
}

function element(target: EventTarget | null): Element | null {
  return target instanceof Element ? target : null;
}

/** Whether a passage is selected now. */
function selecting(): boolean {
  return window.getSelection()?.isCollapsed === false;
}

/**
 * The chapter as pages (the canvas «Biblioteca: leitura em páginas», approved 2026-12-29): the
 * blocks flow in CSS columns as tall as the screen, two side by side from 1024 px and one below,
 * and the flow slides sideways a spread at a time. The pages turn by ← and →, Page Up and Page
 * Down and the space bar, by the strips beside the pages, by a tap on a phone's edge quarters, by a
 * swipe and, on a PDF, by a click on its left or right page. Selecting, a mark, a link and an
 * image never turn it. The flow is clipped (`overflow: clip`), so neither focus nor a selection can
 * scroll it: a control that takes focus on another page brings its page instead.
 */
export function PagedChapter({ pdf, target, keysOff, articleRef, articleStyle, layoutKey, mutedClass, onPlace, onBeyond, ending, children }: PagedChapterProps) {
  const perSpread = useMediaQuery(twoPagesQuery, true) ? 2 : 1;
  const viewportRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [pages, setPages] = useState(1);
  const [page, setPage] = useState(0);
  const selectingAtPress = useRef(false);
  const touchStart = useRef<{ readonly x: number; readonly y: number } | null>(null);
  const [hint, setHint] = useState(() => perSpread === 1 && !hintSeen());
  const width = pageWidth(size.width, perSpread);
  const gap = pageGap(perSpread);
  const lastSpread = spreadStart(pages - 1, perSpread);
  const shown = Math.min(page, lastSpread);

  const measureSize = useCallback(() => {
    const viewport = viewportRef.current;

    if (viewport !== null) {
      const next = { width: viewport.clientWidth, height: viewport.clientHeight };
      setSize((current) => (current.width === next.width && current.height === next.height ? current : next));
    }
  }, []);

  const measurePages = useCallback(() => {
    const article = articleRef.current;

    if (article !== null) {
      setPages(pagesIn(article.scrollWidth, article.clientWidth, perSpread));
    }
  }, [articleRef, perSpread]);

  useEffect(() => {
    measureSize();
    window.addEventListener('resize', measureSize);
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(measureSize) : null;
    if (viewportRef.current !== null) {
      observer?.observe(viewportRef.current);
    }
    return () => {
      window.removeEventListener('resize', measureSize);
      observer?.disconnect();
    };
  }, [measureSize]);

  // Every render may move the flow (an image that arrived, a mark): the page count follows it.
  useLayoutEffect(() => {
    measurePages();
  });

  /** The page an element of the flow begins on. */
  const pageOf = useCallback(
    (node: Element): number => {
      const article = articleRef.current;

      return article === null ? 0 : pageAt(node.getBoundingClientRect().left - article.getBoundingClientRect().left, article.clientWidth, perSpread);
    },
    [articleRef, perSpread],
  );

  const blockPage = useCallback(
    (blockId: string): number | null => {
      const node = Array.from(articleRef.current?.querySelectorAll<HTMLElement>('[data-block]') ?? []).find((entry) => entry.dataset['block'] === blockId);

      return node === undefined ? null : pageOf(node);
    },
    [articleRef, pageOf],
  );

  // The block the spread starts with: the first that begins on it, or the one running onto it.
  const placeOf = useCallback(
    (spread: number): string | null => {
      const blocks = Array.from(articleRef.current?.querySelectorAll<HTMLElement>('[data-block]') ?? []);
      const starts = blocks.map((node) => ({ id: node.dataset['block'] ?? '', at: pageOf(node) }));
      const begins = starts.find((entry) => entry.at >= spread && entry.at < spread + perSpread);
      const running = starts.filter((entry) => entry.at < spread).at(-1);

      return (begins ?? running)?.id ?? null;
    },
    [articleRef, pageOf, perSpread],
  );

  const anchor = useRef<string | null>(null);
  const appliedTarget = useRef(-1);

  // The block the shown spread starts with, kept as each spread shows, before any later change of
  // the flow is measured, so that change keeps this spread's block. Not before the pages opened
  // where they were asked to: the first page is not a place yet.
  const placeShown = useCallback(() => {
    const place = appliedTarget.current === target.seq ? placeOf(shown) : null;

    if (place !== null) {
      anchor.current = place;
    }
  }, [placeOf, shown, target.seq]);

  useLayoutEffect(() => {
    placeShown();
  }, [placeShown, pages]);

  // The flow broke into other pages (another size, font or screen): the same block stays in view.
  const keepAnchor = useCallback(() => {
    const kept = anchor.current === null ? null : blockPage(anchor.current);

    if (kept !== null) {
      setPage(spreadStart(kept, perSpread));
    }
  }, [blockPage, perSpread]);

  useLayoutEffect(() => {
    keepAnchor();
  }, [keepAnchor, layoutKey, size]);


  // A new place to open at, once the pages have their size: the start, the end, or a block's
  // page. Each ask is applied once, so a later change of the flow never pulls the pages back.
  const goToTarget = useCallback(() => {
    const article = articleRef.current;

    if (article === null || size.width <= 0 || appliedTarget.current === target.seq) {
      return;
    }
    appliedTarget.current = target.seq;
    const last = pagesIn(article.scrollWidth, article.clientWidth, perSpread) - 1;
    const wanted = target.kind === 'start' ? 0 : target.kind === 'end' ? last : (blockPage(target.blockId) ?? 0);

    setPage(spreadStart(wanted, perSpread));
  }, [articleRef, blockPage, perSpread, size.width, target]);

  useLayoutEffect(() => {
    goToTarget();
  }, [goToTarget]);

  const report = useEffectEvent(() => {
    if (anchor.current !== null) {
      onPlace(anchor.current);
    }
  });

  useEffect(() => {
    report();
  }, [shown, pages, size]);

  const turn = useCallback(
    (direction: TurnDirection) => {
      if (direction === 'next') {
        if (shown + perSpread < pages) {
          setPage(shown + perSpread);
        } else {
          onBeyond('next');
        }
      } else if (shown > 0) {
        setPage(Math.max(0, shown - perSpread));
      } else {
        onBeyond('previous');
      }
    },
    [onBeyond, pages, perSpread, shown],
  );

  useEffect(() => {
    if (keysOff) {
      return undefined;
    }

    const onKeyDown = (event: KeyboardEvent) => {
      const direction = turnOfKey(event);
      const at = element(event.target);

      if (direction === null || event.defaultPrevented || at?.closest(keepsKeysSelector) != null || (event.key === ' ' && at?.closest(ownsSpaceSelector) != null)) {
        return;
      }
      event.preventDefault();
      turn(direction);
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [keysOff, turn]);

  // A press that clears a selection only clears it: whether one was there is read as it starts.
  const onPointerDown = () => {
    selectingAtPress.current = selecting();
  };

  const onClick = (event: MouseEvent<HTMLDivElement>) => {
    const viewport = viewportRef.current;

    if (viewport === null || selectingAtPress.current || selecting() || element(event.target)?.closest(keepsPageSelector) != null) {
      return;
    }

    const box = viewport.getBoundingClientRect();
    const direction = box.width <= 0 ? null : turnOfPress((event.clientX - box.left) / box.width, perSpread, pdf);

    if (direction !== null) {
      turn(direction);
    }
  };

  const onTouchStart = (event: TouchEvent<HTMLDivElement>) => {
    const touch = event.touches[0];
    touchStart.current = touch === undefined ? null : { x: touch.clientX, y: touch.clientY };
  };

  const onTouchEnd = (event: TouchEvent<HTMLDivElement>) => {
    const start = touchStart.current;
    const touch = event.changedTouches[0];

    touchStart.current = null;
    if (start === null || touch === undefined || selecting()) {
      return;
    }

    const direction = turnOfSwipe(touch.clientX - start.x, touch.clientY - start.y);
    if (direction !== null) {
      turn(direction);
    }
  };

  // Tab reaching a mark or a button on another page brings that page.
  // The chapter's title, which takes focus as the chapter opens, never moves the pages.
  const onFocus = (event: FocusEvent<HTMLDivElement>) => {
    const at = element(event.target);

    if (at === null || at.getAttribute('tabindex') === '-1') {
      return;
    }

    const spread = spreadStart(pageOf(at), perSpread);

    if (spread !== shown) {
      setPage(spread);
    }
  };

  const flowStyle: CSSProperties = {
    ...articleStyle,
    height: `${String(size.height)}px`,
    columnWidth: `${String(width)}px`,
    columnGap: `${String(gap)}px`,
    columnFill: 'auto',
    transform: `translateX(-${String(shown * (width + gap))}px)`,
  };
  const label = spreadLabel(shown, perSpread, pages);
  const percent = pages <= perSpread ? 100 : Math.round(((shown + perSpread) / pages) * 100);

  return (
    <>
      <main className="relative flex min-h-0 flex-1 items-stretch pt-5 pr-[calc(1.25rem+var(--beta-tab-w,0px))] pl-5 lg:px-(--beta-tab-w)">
        <TurnStrip direction="previous" visible={perSpread === 2} onTurn={turn} />
        <div
          ref={viewportRef}
          data-pages-viewport=""
          onPointerDown={onPointerDown}
          onClick={onClick}
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
          onFocus={onFocus}
          className={`mx-auto min-w-0 flex-1 overflow-clip lg:max-w-[75rem] ${pdf ? 'cursor-pointer' : ''}`}
        >
          <article
            ref={articleRef}
            style={flowStyle}
            className={`motion-safe:transition-transform motion-safe:duration-300 ${perSpread === 2 ? '[column-rule:1px_solid_color-mix(in_srgb,currentColor_12%,transparent)]' : ''} [&_figure]:break-inside-avoid [&_h2]:break-after-avoid [&_h3]:break-after-avoid [&_li]:break-inside-avoid`}
          >
            {children(size.height)}
          </article>
        </div>
        <TurnStrip direction="next" visible={perSpread === 2} onTurn={turn} />
        {hint && perSpread === 1 && (
          <TurnHint
            onDone={() => {
              rememberHint();
              setHint(false);
            }}
          />
        )}
      </main>
      <footer className="flex h-16 flex-none items-center gap-x-5 px-5 font-body lg:px-30">
        <p role="status" className={`text-sm whitespace-nowrap ${mutedClass}`}>
          {label}
        </p>
        <div aria-hidden="true" className="h-1 min-w-8 flex-1 rounded-full bg-current/12">
          <div className="h-full rounded-full bg-og-gold" style={{ width: `${String(percent)}%` }} />
        </div>
        {shown >= lastSpread ? ending : <p className={`hidden text-sm lg:block ${mutedClass}`}>{pdf ? '← → ou clique na página' : '← → ou clique nas margens'}</p>}
      </footer>
    </>
  );
}

const hintStorageKey = 'oglab.reader.pagesHint';

/** Whether this device was already shown how a phone turns the pages. */
function hintSeen(): boolean {
  try {
    return window.localStorage.getItem(hintStorageKey) === 'visto';
  } catch {
    return false;
  }
}

function rememberHint(): void {
  try {
    window.localStorage.setItem(hintStorageKey, 'visto');
  } catch {
    // Shown again next time, nothing more.
  }
}

/**
 * The first time a phone reads as pages (the canvas, board 5): the edge quarters that turn, and
 * that the middle is for marking. «Entendi» closes it for good on this device.
 */
function TurnHint({ onDone }: { readonly onDone: () => void }) {
  const zone = 'flex w-1/4 items-center justify-center border-dashed border-og-gold bg-og-gold/14 text-center text-sm leading-snug font-semibold text-og-gold';

  return (
    <div role="group" aria-label="Como virar a página" className="absolute inset-0 z-10 flex bg-plant-black/80 font-body text-off-white">
      <p aria-hidden="true" className={`${zone} border-r-2`}>
        ‹<br />
        Toque
        <br />
        volta
      </p>
      <div className="flex flex-1 flex-col items-center justify-center gap-3 px-3 text-center">
        <p className="font-semibold">Toque nas bordas ou deslize para virar</p>
        <p className="text-sm text-green-gray">No meio, segure o dedo para marcar um trecho</p>
        <Button onClick={onDone}>Entendi</Button>
      </div>
      <p aria-hidden="true" className={`${zone} border-l-2`}>
        ›<br />
        Toque
        <br />
        avança
      </p>
    </div>
  );
}

const turnLabels: Readonly<Record<TurnDirection, { readonly label: string; readonly glyph: string }>> = {
  previous: { label: 'Página anterior', glyph: '‹' },
  next: { label: 'Próxima página', glyph: '›' },
};

/**
 * The strip beside the pages that turns them: the whole height is the button, with its arrow in
 * the middle. On a phone it is only read, never drawn: the page's edges and a swipe turn there.
 */
function TurnStrip({ direction, visible, onTurn }: { readonly direction: TurnDirection; readonly visible: boolean; readonly onTurn: (direction: TurnDirection) => void }) {
  const { label, glyph } = turnLabels[direction];

  return (
    <button
      type="button"
      aria-label={label}
      onClick={() => {
        onTurn(direction);
      }}
      className={visible ? 'group flex w-18 flex-none cursor-pointer items-center justify-center' : 'sr-only'}
    >
      <span
        aria-hidden="true"
        className="flex size-12 items-center justify-center rounded-full border border-current/25 bg-current/6 pb-1 text-[1.6rem] group-hover:bg-current/15"
      >
        {glyph}
      </span>
    </button>
  );
}
