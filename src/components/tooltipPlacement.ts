/** The room the tooltip keeps from the button and from the window's edges, in px. */
const tooltipGap = 8;

/**
 * Where the tooltip goes, in the window's coordinates: on the side `side` asks for, or on the
 * other when it does not fit there and fits there; its right edge on the button's, moved back
 * inside the window when it would leave it.
 */
export function placeTooltip(
  button: { readonly top: number; readonly bottom: number; readonly right: number },
  tip: { readonly width: number; readonly height: number },
  side: 'below' | 'above',
  viewport: { readonly width: number; readonly height: number },
): { readonly top: number; readonly left: number } {
  const below = button.bottom + tooltipGap;
  const above = button.top - tooltipGap - tip.height;
  const fitsBelow = below + tip.height <= viewport.height - tooltipGap;
  const fitsAbove = above >= tooltipGap;
  const top = side === 'below' ? (fitsBelow || !fitsAbove ? below : above) : fitsAbove || !fitsBelow ? above : below;
  const left = Math.max(tooltipGap, Math.min(button.right - tip.width, viewport.width - tooltipGap - tip.width));
  return { top, left };
}
