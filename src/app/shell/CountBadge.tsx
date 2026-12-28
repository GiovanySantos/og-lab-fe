interface CountBadgeProps {
  /** How many wait; the caller draws the badge only above 0. */
  readonly count: number;
}

/**
 * A red count on an icon's top right corner (owner, 2026-12-28: the reports of the closed beta that
 * wait for triage, on «Gestão» and on the phone's «Mais»). The number is for the eye only; screen
 * readers hear a `CountNote` as the item's description, so the item's name stays as it was. Its
 * parent must be `relative`.
 */
export function CountBadge({ count }: CountBadgeProps) {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute -top-1.5 right-0 flex h-5 min-w-5 items-center justify-center rounded-full bg-alert-red px-1 text-xs leading-none font-bold text-plant-black forced-colors:border forced-colors:border-[CanvasText]"
    >
      {count > 99 ? '99+' : count}
    </span>
  );
}

/**
 * What a `CountBadge` means, for the item's `aria-describedby`: never shown, and kept outside the
 * item, so it adds nothing to the item's name.
 */
export function CountNote({ id, children }: { readonly id: string; readonly children: string }) {
  return (
    <span id={id} hidden>
      {children}
    </span>
  );
}
