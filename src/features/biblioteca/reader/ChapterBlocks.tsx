import { type CSSProperties, type KeyboardEvent, type ReactNode, useRef, useState } from 'react';

import { Button } from '../../../components/Button';
import { Dialog } from '../../../components/Dialog';
import { useReachEdge } from '../../../lib/useReachEdge';
import { useImage } from '../../media/api/mediaApi';
import type { Block, Mark } from '../api/libraryContract';
import { type StyledRun, styledRuns } from '../emphasisMarkup';
import { markColorClasses, markColorNames, markedStretches } from '../marks/markModel';

function Runs({ runs }: { readonly runs: readonly StyledRun[] }) {
  return (
    <>
      {runs.map((run, index) => {
        let node: ReactNode = run.text;

        if (run.italic) {
          node = <em>{node}</em>;
        }
        if (run.bold) {
          node = <strong>{node}</strong>;
        }
        return <span key={index}>{node}</span>;
      })}
    </>
  );
}

/** The text of a block with its bold and italic spans. */
export function StyledText({ block }: { readonly block: Pick<Block, 'text' | 'emphasis'> }) {
  return <Runs runs={styledRuns(block.text, block.emphasis)} />;
}

/** The marks of a block and what opening one does; without them a block is drawn unmarked. */
export interface BlockMarks {
  readonly marks: readonly Mark[];
  readonly onOpen: (mark: Mark) => void;
}

/**
 * The text with the reader's marks over it (library v1, reading 14): each mark a `<mark>` in its
 * colour that opens on a click, Enter or Space, its colour's name said with its words. It adds
 * no text of its own, so the offsets of a new selection stay the block's.
 */
function MarkedText({ block, marking }: { readonly block: Pick<Block, 'text' | 'emphasis'>; readonly marking: BlockMarks | undefined }) {
  if (marking === undefined || marking.marks.length === 0) {
    return <StyledText block={block} />;
  }
  return (
    <>
      {markedStretches(block.text, block.emphasis, marking.marks).map((stretch, index) => {
        const mark = stretch.mark;

        if (mark === null) {
          return <Runs key={index} runs={stretch.runs} />;
        }

        const open = () => {
          if (window.getSelection()?.isCollapsed !== false) {
            marking.onOpen(mark);
          }
        };
        const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            marking.onOpen(mark);
          }
        };

        return (
          <mark
            key={index}
            role="button"
            tabIndex={0}
            aria-label={`${markColorNames[mark.color]}${mark.note === '' ? '' : ', com nota'}${mark.topic === null ? '' : ', tópico fixado'}: ${mark.quote}`}
            onClick={open}
            onKeyDown={onKeyDown}
            className={`cursor-pointer rounded-sm text-inherit ${markColorClasses[mark.color].fill}`}
          >
            <Runs runs={stretch.runs} />
          </mark>
        );
      })}
    </>
  );
}

/** How far below the screen an image starts to load: a long chapter downloads its pictures as the reader nears them. */
const imageMargin = '800px';

interface BlockImageProps {
  readonly block: Block;
  readonly page?: boolean;
  /** In «Páginas», how tall a page is: a PDF's page fills one, a chapter's image stays inside one. */
  readonly pageHeight?: number | undefined;
}

/** A magnifier with a plus, the zoom of a PDF's page. */
function ZoomIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <circle cx="11" cy="11" r="7" />
      <path d="M16.5 16.5 21 21M11 8v6M8 11h6" />
    </svg>
  );
}

function BlockImage({ block, page = false, pageHeight }: BlockImageProps) {
  const frame = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(() => typeof IntersectionObserver !== 'function');
  const [zoomed, setZoomed] = useState(false);
  useReachEdge(frame, () => {
    setNear(true);
  }, { enabled: !near, margin: imageMargin });
  const { url, failed } = useImage(near || pageHeight !== undefined ? (block.image?.id ?? null) : null);
  const width = block.image?.width ?? 4;
  const height = block.image?.height ?? 3;
  // A page's words are read from the text beside it, so its image says only what it is.
  const name = page ? (block.text === '' ? 'Página escaneada, sem texto' : 'Página do PDF') : block.text === '' ? 'Imagem do capítulo' : block.text;
  // In «Páginas» a PDF's page is as tall as a page allows and its frame takes the image's shape, so
  // the magnifier in its corner sits on the page; a chapter's image keeps its shape and at most
  // 70 % of a page's height, so its caption fits under it.
  const frameStyle: CSSProperties =
    pageHeight === undefined
      ? { aspectRatio: `${String(width)} / ${String(height)}` }
      : page
        ? { aspectRatio: `${String(width)} / ${String(height)}`, width: `min(100%, ${String((pageHeight * width) / height)}px)` }
        : { aspectRatio: `${String(width)} / ${String(height)}`, width: `min(100%, ${String((pageHeight * 0.7 * width) / height)}px)` };

  return (
    <figure
      data-chapter-image={page ? undefined : ''}
      style={page && pageHeight !== undefined ? { height: `${String(pageHeight)}px` } : undefined}
      className={page ? (pageHeight === undefined ? 'relative my-3 flex flex-col' : 'relative flex flex-col items-center justify-center') : 'my-6 flex flex-col gap-2'}
    >
      <div ref={frame} style={frameStyle} className={`relative w-full overflow-hidden ${pageHeight !== undefined && page ? '' : 'bg-current/8'} ${page ? 'rounded-sm' : 'rounded-xl'}`}>
        {url === null ? (
          <span role="img" aria-label={failed ? `${name}: não foi possível carregar` : `${name}: carregando`} className={`flex size-full items-center justify-center text-sm opacity-75 ${pageHeight !== undefined && page ? 'bg-current/8' : ''}`}>
            {failed ? 'Imagem indisponível' : ''}
          </span>
        ) : (
          <img src={url} alt={name} width={width} height={height} className="size-full object-contain" />
        )}
        {page && url !== null && (
          <button
            type="button"
            aria-haspopup="dialog"
            aria-label="Ampliar a página"
            onClick={() => {
              setZoomed(true);
            }}
            className="absolute top-2 right-2 flex size-11 cursor-zoom-in items-center justify-center rounded-full bg-plant-black/75 font-body text-off-white hover:bg-plant-black forced-colors:border forced-colors:border-[CanvasText]"
          >
            <ZoomIcon />
          </button>
        )}
      </div>
      {page ? (
        block.text !== '' && <figcaption className="sr-only whitespace-pre-line">{block.text}</figcaption>
      ) : (
        block.text !== '' && <figcaption className="text-[0.875em] opacity-80">{block.text}</figcaption>
      )}
      {zoomed && url !== null && (
        <PageZoom
          url={url}
          name={name}
          width={width}
          height={height}
          onClose={() => {
            setZoomed(false);
          }}
        />
      )}
    </figure>
  );
}

/**
 * A PDF's page enlarged (the canvas «Biblioteca: leitura em páginas», fourth decision): the
 * window's whole width, the page as wide as the dialog and as long as it needs, scrolled inside
 * it; on a phone a pinch enlarges it further. Escape and «Fechar» close it.
 */
function PageZoom({ url, name, width, height, onClose }: { readonly url: string; readonly name: string; readonly width: number; readonly height: number; readonly onClose: () => void }) {
  return (
    <Dialog
      title="Página ampliada"
      size="full"
      onDismiss={onClose}
      footer={
        <Button variant="secondary" onClick={onClose}>
          Fechar
        </Button>
      }
    >
      <img src={url} alt={name} width={width} height={height} data-page-zoom="" className="mx-auto h-auto w-full max-w-[2048px] rounded-sm" />
    </Dialog>
  );
}

/**
 * One block of a chapter as the Foco reader draws it, in the reader's own font, size and
 * spacing (set on the column, so every size here is relative: `em`). `data-block` carries its
 * id, so the reader finds where the person stopped; `data-block-text` is the element that holds
 * the text a reader may mark, nothing else (a list and an image are not marked).
 */
export function ChapterBlock({
  block,
  marking,
  pageHeight,
}: {
  readonly block: Block;
  readonly marking?: BlockMarks | undefined;
  /** In «Páginas», how tall a page is (`PagedChapter`). */
  readonly pageHeight?: number | undefined;
}) {
  const data = { 'data-block': block.id };
  const text = { 'data-block-text': '' };

  switch (block.type) {
    case 'heading':
      return block.level === 3 ? (
        <h3 {...data} {...text} className="mt-8 mb-2 font-[inherit] text-[1.15em] font-bold">
          <MarkedText block={block} marking={marking} />
        </h3>
      ) : (
        <h2 {...data} {...text} className="mt-10 mb-3 font-[inherit] text-[1.35em] font-bold">
          <MarkedText block={block} marking={marking} />
        </h2>
      );
    case 'quote':
      return (
        <blockquote {...data} {...text} className="my-5 border-l-4 border-current/40 pl-4 italic">
          <MarkedText block={block} marking={marking} />
        </blockquote>
      );
    case 'list': {
      const items = block.text.split('\n');
      const List = block.ordered === true ? 'ol' : 'ul';

      return (
        <List {...data} className={`my-4 flex flex-col gap-1.5 pl-6 ${block.ordered === true ? 'list-decimal' : 'list-disc'}`}>
          {items.map((item, index) => (
            <li key={index}>{item}</li>
          ))}
        </List>
      );
    }
    case 'note':
      return (
        <aside {...data} aria-label="Nota do Professor" className="my-6 rounded-xl bg-current/8 p-4">
          <p className="mb-1 text-[0.8em] font-bold tracking-wide uppercase">Nota do Professor</p>
          <p {...text} className="whitespace-pre-line">
            <MarkedText block={block} marking={marking} />
          </p>
        </aside>
      );
    case 'image':
      return (
        <div {...data}>
          <BlockImage block={block} pageHeight={pageHeight} />
        </div>
      );
    case 'page':
      // A PDF's page as it was drawn (library v1, «Block»): its words are for assistive
      // technology, the search and the audio, never shown and never marked. In «Páginas» each
      // one starts a page of its own.
      return (
        <div {...data} className={pageHeight === undefined ? undefined : 'break-before-column'}>
          <BlockImage block={block} page pageHeight={pageHeight} />
        </div>
      );
    default:
      return (
        <p {...data} {...text} className="my-4 whitespace-pre-line">
          <MarkedText block={block} marking={marking} />
        </p>
      );
  }
}
