import type { ReactNode, Ref } from 'react';

/** The mosaic's four fills (design-system.md, «Mosaic»). */
export type TileTone = 'green' | 'deep-green' | 'gold' | 'dark';

// Every tile is filled, with no border of another colour (owner, 2026-12-11): the dark one is
// `forest-green`, a step above the page. Text is off-white on the greens, tile-dark on gold.
// The transparent border gives every tile an edge in forced colours, where fills are dropped.
const toneClasses: Readonly<Record<TileTone, string>> = {
  green: 'bg-tile-green text-off-white border-transparent',
  'deep-green': 'bg-tile-deep-green text-off-white border-transparent',
  gold: 'bg-tile-gold text-tile-dark border-transparent',
  dark: 'bg-forest-green text-off-white border-transparent',
};

interface TileProps {
  readonly tone: TileTone;
  readonly as?: 'section' | 'div' | 'form';
  /** The id of the tile's heading, which names it. */
  readonly labelledBy?: string | undefined;
  /** A name for a tile without a heading, such as the greeting («Saudação»). */
  readonly label?: string | undefined;
  /** Grid placement and layout only; never the colours. */
  readonly className?: string;
  readonly children: ReactNode;
}

/**
 * A tile of the mosaic: 32 px corners, 20 px padding, 10 px between its items, no drop shadow,
 * a minimum width of zero so a long word wraps instead of widening the grid.
 */
export function Tile({ tone, as: Container = 'section', labelledBy, label, className = '', children }: TileProps) {
  return (
    <Container
      aria-labelledby={labelledBy}
      aria-label={labelledBy === undefined ? label : undefined}
      className={`flex min-w-0 flex-col gap-2.5 rounded-[2rem] border p-5 short:gap-1.5 short:p-4 ${toneClasses[tone]} ${className}`}
    >
      {children}
    </Container>
  );
}

/** A still placeholder line while a tile loads: no shimmer, nothing moves, hidden from screen readers. */
export function TilePlaceholder({ className = '' }: { readonly className?: string }) {
  return <div aria-hidden="true" className={`rounded-[1.375rem] bg-off-white/8 ${className}`} />;
}

interface TileTitleProps {
  readonly id: string;
  readonly children: string;
  readonly icon?: ReactNode;
  /** For a tile that sends focus to its heading, such as after a page change. */
  readonly titleRef?: Ref<HTMLHeadingElement> | undefined;
}

/** A tile's h2, in the canvas's 20 px bold. */
export function TileTitle({ id, children, icon, titleRef }: TileTitleProps) {
  return (
    <div className="flex items-center gap-2.5">
      {icon !== undefined && (
        <span aria-hidden="true" className="flex size-11 flex-none items-center justify-center rounded-full bg-plant-black/25">
          {icon}
        </span>
      )}
      <h2 ref={titleRef} id={id} tabIndex={-1} className="text-card-title font-bold wrap-break-word">
        {children}
      </h2>
    </div>
  );
}

interface TileEmptyStateProps {
  /** A decorative icon, hidden from assistive technology. */
  readonly icon: ReactNode;
  /** What is missing, such as «Nenhum feed fixado.». */
  readonly title: string;
  /** One line on how it gets filled. */
  readonly hint: string;
}

/**
 * A tile with nothing to show yet (owner, 2026-12-11): an icon, the sentence and a line of
 * guidance, centred in the room the tile has, rather than a strip at the top and the rest empty.
 */
export function TileEmptyState({ icon, title, hint }: TileEmptyStateProps) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2 px-2 py-4 text-center">
      <span aria-hidden="true" className="flex size-11 items-center justify-center rounded-full bg-plant-black/25">
        {icon}
      </span>
      <p className="font-semibold">{title}</p>
      <p className="max-w-80 text-sm">{hint}</p>
    </div>
  );
}
