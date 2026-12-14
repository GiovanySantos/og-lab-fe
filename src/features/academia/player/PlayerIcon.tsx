export type PlayerIconName = 'play' | 'pause' | 'volume' | 'muted' | 'fullscreen';

interface IconShape {
  readonly d: string;
  readonly filled?: boolean;
}

const shapes: Readonly<Record<PlayerIconName, IconShape>> = {
  play: { d: 'M7 4.5v15l12-7.5z', filled: true },
  pause: { d: 'M6 5h4v14H6zM14 5h4v14h-4z', filled: true },
  volume: { d: 'M4 9.5v5h3.5L12 18V6L7.5 9.5zM15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11' },
  muted: { d: 'M4 9.5v5h3.5L12 18V6L7.5 9.5zM16 9.5l5 5M21 9.5l-5 5' },
  fullscreen: { d: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5' },
};

/** The player's icons, always decorative: the button that holds one has the name. */
export function PlayerIcon({ name, size = 22 }: { readonly name: PlayerIconName; readonly size?: number }) {
  const { d, filled = false } = shapes[name];

  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke={filled ? 'none' : 'currentColor'}
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="flex-none"
    >
      <path d={d} />
    </svg>
  );
}
