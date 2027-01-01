/** The Academia's stroke icons, inline SVG drawn on the canvas, always `aria-hidden`. */
export type AcademiaIconName = 'play-circle' | 'live' | 'play' | 'lock' | 'bell' | 'check' | 'clock' | 'headphones' | 'plus';

const paths: Readonly<Record<AcademiaIconName, readonly string[]>> = {
  'play-circle': ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', 'M10 8.5v7l5.5-3.5z'],
  live: [
    'M12 12h.01',
    'M8.5 15.5a5 5 0 0 1 0-7',
    'M15.5 8.5a5 5 0 0 1 0 7',
    'M5.6 18.4a9 9 0 0 1 0-12.8',
    'M18.4 5.6a9 9 0 0 1 0 12.8',
  ],
  play: ['M8 5v14l11-7z'],
  lock: ['M6 11h12v10H6z', 'M8 11V7a4 4 0 0 1 8 0v4'],
  bell: ['M6 16v-5a6 6 0 0 1 12 0v5l2 2H4z', 'M10 21h4'],
  check: ['M5 12l5 5L20 7'],
  clock: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', 'M12 7v5l3 2'],
  headphones: ['M4 15v-3a8 8 0 0 1 16 0v3', 'M4 15h3v6H5a1 1 0 0 1-1-1z', 'M20 15h-3v6h2a1 1 0 0 0 1-1z'],
  plus: ['M12 5v14', 'M5 12h14'],
};

interface AcademiaIconProps {
  readonly name: AcademiaIconName;
  readonly size?: number;
  /** Filled shapes, such as the play triangle on the video's button. */
  readonly filled?: boolean;
}

export function AcademiaIcon({ name, size = 22, filled = false }: AcademiaIconProps) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="flex-none"
    >
      {paths[name].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}
