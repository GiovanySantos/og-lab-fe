import {
  type ButtonHTMLAttributes,
  type FocusEvent,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  type Ref,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

import { placeTooltip } from './tooltipPlacement';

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
  /** Where the tooltip opens: under the button (default) or above it, when there is room. */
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
 *
 * The tooltip is a manual popover, drawn in the top layer and placed against the window, so no
 * tile that scrolls or clips (`overflow`) and no neighbour drawn later ever hides it. Escape
 * closes it until the pointer or the focus comes back.
 */
export function IconButton({
  label,
  icon,
  size = 'md',
  pressed,
  tooltip = 'below',
  ref,
  className = '',
  onPointerEnter,
  onPointerLeave,
  onFocus,
  onBlur,
  onKeyDown,
  ...rest
}: IconButtonProps) {
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const tipRef = useRef<HTMLSpanElement>(null);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const open = (hovered || focused) && !dismissed;

  const setButton = useCallback(
    (node: HTMLButtonElement | null) => {
      buttonRef.current = node;
      if (typeof ref === 'function') {
        return ref(node);
      }
      if (ref) {
        ref.current = node;
      }
      return undefined;
    },
    [ref],
  );

  useLayoutEffect(() => {
    const button = buttonRef.current;
    const tip = tipRef.current;
    if (!open || button === null || tip === null) {
      return undefined;
    }
    tip.showPopover();
    const place = () => {
      const { top, left } = placeTooltip(button.getBoundingClientRect(), tip.getBoundingClientRect(), tooltip, {
        width: document.documentElement.clientWidth,
        height: window.innerHeight,
      });
      tip.style.top = `${String(top)}px`;
      tip.style.left = `${String(left)}px`;
    };
    place();
    // A feed or a tile that scrolls under the pointer moves the button: the tooltip follows.
    window.addEventListener('scroll', place, { capture: true, passive: true });
    window.addEventListener('resize', place);
    return () => {
      window.removeEventListener('scroll', place, { capture: true });
      window.removeEventListener('resize', place);
      tip.hidePopover();
    };
  }, [open, tooltip]);

  const sizeClasses = size === 'md' ? 'size-11' : 'size-9';
  const stateClasses =
    pressed === true
      ? 'bg-og-gold text-tile-dark forced-colors:outline-2 forced-colors:outline-offset-2'
      : `${size === 'md' ? 'bg-plant-black/30' : 'bg-transparent'} hover:bg-plant-black/45 active:bg-plant-black/60`;

  return (
    <button
      {...rest}
      ref={setButton}
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      className={`relative flex flex-none cursor-pointer items-center justify-center rounded-full border border-transparent ${sizeClasses} ${stateClasses} ${className}`}
      onPointerEnter={(event: PointerEvent<HTMLButtonElement>) => {
        // A touch has no hover: a tap only focuses, and a tap's focus is not shown either.
        if (event.pointerType !== 'touch') {
          setHovered(true);
          setDismissed(false);
        }
        onPointerEnter?.(event);
      }}
      onPointerLeave={(event: PointerEvent<HTMLButtonElement>) => {
        setHovered(false);
        onPointerLeave?.(event);
      }}
      onFocus={(event: FocusEvent<HTMLButtonElement>) => {
        if (event.currentTarget.matches(':focus-visible')) {
          setFocused(true);
          setDismissed(false);
        }
        onFocus?.(event);
      }}
      onBlur={(event: FocusEvent<HTMLButtonElement>) => {
        setFocused(false);
        onBlur?.(event);
      }}
      onKeyDown={(event: KeyboardEvent<HTMLButtonElement>) => {
        if (event.key === 'Escape' && open) {
          // Only the tooltip closes: a dialog around the button stays open.
          event.preventDefault();
          event.stopPropagation();
          setDismissed(true);
        }
        onKeyDown?.(event);
      }}
    >
      {icon}
      <span
        ref={tipRef}
        popover="manual"
        aria-hidden="true"
        data-tooltip=""
        className="pointer-events-none fixed inset-auto m-0 overflow-visible rounded-lg border border-transparent bg-plant-black px-3 py-1 text-sm font-normal whitespace-nowrap text-off-white"
      >
        {label}
      </span>
    </button>
  );
}
