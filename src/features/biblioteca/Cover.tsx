import type { CoverColor, TextSummary } from './api/libraryContract';

/** Each cover's fill and its text: off-white on every one, tile-dark on «ambar» (5.94:1 or more). */
const coverClasses: Readonly<Record<CoverColor, string>> = {
  verde: 'bg-tile-green text-off-white',
  terra: 'bg-cover-terra text-off-white',
  ambar: 'bg-tile-gold text-tile-dark',
  azul: 'bg-cover-azul text-off-white',
  vinho: 'bg-cover-vinho text-off-white',
  grafite: 'bg-cover-grafite text-off-white',
};

interface CoverProps {
  readonly text: Pick<TextSummary, 'title' | 'author' | 'topic' | 'cover' | 'creatorNickname'>;
  /** `small` for a row of «Continuar lendo» or of «Meus textos»: the title alone. */
  readonly size?: 'shelf' | 'small';
  readonly className?: string;
}

/**
 * A text's cover, drawn from its colour, topic, title and author (contract, «The model»): no
 * image. Decorative next to a link that names the text, so it is hidden from screen readers.
 */
export function Cover({ text, size = 'shelf', className = '' }: CoverProps) {
  const small = size === 'small';

  return (
    <div
      aria-hidden="true"
      data-cover={text.cover}
      className={`flex aspect-[3/4] min-w-0 flex-col justify-between overflow-hidden rounded-xl border border-transparent ${small ? 'w-14 flex-none p-1.5' : 'p-3'} ${coverClasses[text.cover]} ${className}`}
    >
      {!small && <span className="text-xs font-semibold tracking-wide uppercase opacity-90">{text.topic}</span>}
      <span className={`font-bold wrap-break-word ${small ? 'line-clamp-4 text-[0.625rem] leading-tight' : 'line-clamp-5 text-base leading-snug'}`}>
        {text.title}
      </span>
      {!small && <span className="truncate text-sm">{text.author === '' ? `@${text.creatorNickname}` : text.author}</span>}
    </div>
  );
}
