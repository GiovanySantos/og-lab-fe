import { initialsOf } from './spaceText';

/**
 * A product's photo in v1: there is no image storage yet, so every `photoUrl` is `null` and the
 * place keeps a still placeholder, named for screen readers as provisional.
 */
export function PhotoPlaceholder({ className = '' }: { readonly className?: string }) {
  return (
    <div
      role="img"
      aria-label="Foto do produto (provisória)"
      className={`flex flex-none flex-col items-center justify-center gap-1 rounded-[1.375rem] border border-transparent bg-plant-black/32 text-xs text-off-white/80 ${className}`}
    >
      <svg
        aria-hidden="true"
        focusable="false"
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M4 6h16v12H4z" />
        <path d="m4 16 5-5 4 4 3-3 4 4" />
      </svg>
      <span aria-hidden="true">Foto</span>
    </div>
  );
}

/** A space's image in v1: its initials in a round fill, decorative. */
export function SpaceAvatar({ name, size = 'md' }: { readonly name: string; readonly size?: 'md' | 'lg' }) {
  return (
    <span
      aria-hidden="true"
      className={`flex flex-none items-center justify-center rounded-full border border-transparent bg-tile-dark font-bold text-off-white ${size === 'lg' ? 'size-24 text-[2rem]' : 'size-11 text-sm'}`}
    >
      {initialsOf(name)}
    </span>
  );
}
