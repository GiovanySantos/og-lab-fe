import type { ReactNode } from 'react';

/** The mosaic's four fills (design-system.md, «Mosaic»). */
export type TileTone = 'green' | 'deep-green' | 'gold' | 'dark';

// Text is off-white on the greens and the dark tile, tile-dark on gold. The transparent border
// of the others gives every tile an edge in forced colours, where fills are dropped.
const toneClasses: Readonly<Record<TileTone, string>> = {
  green: 'bg-tile-green text-off-white border-transparent',
  'deep-green': 'bg-tile-deep-green text-off-white border-transparent',
  gold: 'bg-tile-gold text-tile-dark border-transparent',
  dark: 'bg-tile-dark text-off-white border-tile-dark-edge',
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
      className={`flex min-w-0 flex-col gap-2.5 rounded-[2rem] border p-5 ${toneClasses[tone]} ${className}`}
    >
      {children}
    </Container>
  );
}

/** A still placeholder line while a tile loads: no shimmer, nothing moves, hidden from screen readers. */
export function TilePlaceholder({ className = '' }: { readonly className?: string }) {
  return <div aria-hidden="true" className={`rounded-[1.375rem] bg-off-white/8 ${className}`} />;
}

/** A tile's h2, in the canvas's 20 px bold. */
export function TileTitle({ id, children, icon }: { readonly id: string; readonly children: string; readonly icon?: ReactNode }) {
  return (
    <div className="flex items-center gap-2.5">
      {icon !== undefined && (
        <span aria-hidden="true" className="flex size-11 flex-none items-center justify-center rounded-full bg-plant-black/25">
          {icon}
        </span>
      )}
      <h2 id={id} tabIndex={-1} className="text-card-title font-bold wrap-break-word">
        {children}
      </h2>
    </div>
  );
}
