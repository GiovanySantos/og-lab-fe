import type { ButtonHTMLAttributes, ReactNode, Ref } from 'react';

interface IconButtonProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'aria-label' | 'children' | 'className' | 'type'> {
  /** The accessible name, also shown as the visual tooltip. */
  readonly label: string;
  /** A decorative icon, hidden from assistive technology. */
  readonly icon: ReactNode;
  /** `md`: 44 px, the target size; `sm`: 36 px, for a message's actions. */
  readonly size?: 'md' | 'sm';
  /** A toggle («Fixar no início»): `aria-pressed`, drawn in `og-gold` while pressed. */
  readonly pressed?: boolean | undefined;
  /** Where the tooltip opens: under the button (default) or above it. */
  readonly tooltip?: 'below' | 'above';
  readonly ref?: Ref<HTMLButtonElement>;
  /** Placement only. */
  readonly className?: string;
}

/**
 * A round icon button of the mosaic (design-system.md, «IconButton»): a filled 44 px circle
 * (`plant-black` at 30 %, 45 % on hover), its name in `aria-label` and in a visual tooltip on
 * hover and keyboard focus, hidden from assistive technology since it repeats the name. A toggle
 * keeps its name and says its state with `aria-pressed`.
 */
export function IconButton({
  label,
  icon,
  size = 'md',
  pressed,
  tooltip = 'below',
  ref,
  className = '',
  ...rest
}: IconButtonProps) {
  const sizeClasses = size === 'md' ? 'size-11' : 'size-9';
  const stateClasses =
    pressed === true
      ? 'bg-og-gold text-tile-dark forced-colors:outline-2 forced-colors:outline-offset-2'
      : `${size === 'md' ? 'bg-plant-black/30' : 'bg-transparent'} hover:bg-plant-black/45 active:bg-plant-black/60`;

  return (
    <button
      {...rest}
      ref={ref}
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      className={`group/icon relative flex flex-none cursor-pointer items-center justify-center rounded-full border border-transparent ${sizeClasses} ${stateClasses} ${className}`}
    >
      {icon}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute right-0 z-10 hidden rounded-lg border border-transparent bg-plant-black px-3 py-1 text-sm font-normal whitespace-nowrap text-off-white group-hover/icon:block group-focus-visible/icon:block ${tooltip === 'below' ? 'top-full mt-2' : 'bottom-full mb-2'}`}
      >
        {label}
      </span>
    </button>
  );
}
