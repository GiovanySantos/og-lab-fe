import type { ReactNode } from 'react';

import { useImage } from '../../media/api/mediaApi';
import type { Block } from '../api/libraryContract';
import { styledRuns } from '../emphasisMarkup';

/** The text of a block with its bold and italic spans. */
export function StyledText({ block }: { readonly block: Pick<Block, 'text' | 'emphasis'> }) {
  return (
    <>
      {styledRuns(block.text, block.emphasis).map((run, index) => {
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

function BlockImage({ block }: { readonly block: Block }) {
  const { url, failed } = useImage(block.image?.id ?? null);
  const width = block.image?.width ?? 4;
  const height = block.image?.height ?? 3;
  const name = block.text === '' ? 'Imagem do capítulo' : block.text;

  return (
    <figure className="my-6 flex flex-col gap-2">
      <div style={{ aspectRatio: `${String(width)} / ${String(height)}` }} className="w-full overflow-hidden rounded-xl bg-current/8">
        {url === null ? (
          <span role="img" aria-label={failed ? `${name}: não foi possível carregar` : `${name}: carregando`} className="flex size-full items-center justify-center text-sm opacity-75">
            {failed ? 'Imagem indisponível' : ''}
          </span>
        ) : (
          <img src={url} alt={name} width={width} height={height} className="size-full object-contain" />
        )}
      </div>
      {block.text !== '' && <figcaption className="text-[0.875em] opacity-80">{block.text}</figcaption>}
    </figure>
  );
}

/**
 * One block of a chapter as the Foco reader draws it, in the reader's own font, size and
 * spacing (set on the column, so every size here is relative: `em`). `data-block` carries its
 * id, so the reader finds where the person stopped.
 */
export function ChapterBlock({ block }: { readonly block: Block }) {
  const data = { 'data-block': block.id };

  switch (block.type) {
    case 'heading':
      return block.level === 3 ? (
        <h3 {...data} className="mt-8 mb-2 font-[inherit] text-[1.15em] font-bold">
          {block.text}
        </h3>
      ) : (
        <h2 {...data} className="mt-10 mb-3 font-[inherit] text-[1.35em] font-bold">
          {block.text}
        </h2>
      );
    case 'quote':
      return (
        <blockquote {...data} className="my-5 border-l-4 border-current/40 pl-4 italic">
          <StyledText block={block} />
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
          <p className="whitespace-pre-line">
            <StyledText block={block} />
          </p>
        </aside>
      );
    case 'image':
      return (
        <div {...data}>
          <BlockImage block={block} />
        </div>
      );
    default:
      return (
        <p {...data} className="my-4 whitespace-pre-line">
          <StyledText block={block} />
        </p>
      );
  }
}
