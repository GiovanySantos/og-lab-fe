export type ButtonVariant = 'primary' | 'secondary' | 'bar' | 'danger' | 'on-gold';

// §8: 46 px tall, 17 px text; every variant shares the geometry.
const baseClasses =
  'inline-flex min-h-11.5 items-center justify-center rounded-lg border px-5 text-center text-button font-semibold';

// One cursor rule: whatever acts, a button or a link styled as one, shows the pointer.
const variantClasses: Readonly<Record<ButtonVariant, string>> = {
  primary:
    'cursor-pointer border-success-green bg-success-green text-plant-black hover:border-botanical-green hover:bg-botanical-green',
  // Tonal: a filled off-white tint, no outline (owner, 2026-12-11), on the page and on cards.
  secondary: 'cursor-pointer border-transparent bg-off-white/12 text-off-white hover:bg-off-white/20 active:bg-off-white/25',
  // On the oglab-green live class band, where the secondary fill and hover barely differ from it.
  bar: 'cursor-pointer border-off-white bg-transparent text-off-white hover:bg-plant-black',
  // On a gold tile («Gestão»'s «Denúncias»): the secondary's tonal fill in tile-dark, with tile-dark text.
  'on-gold': 'cursor-pointer border-transparent bg-tile-dark/14 text-tile-dark hover:bg-tile-dark/24 active:bg-tile-dark/30',
  /*
   * An action that ends sessions or deletes (owner, 2026-12-01): tonal like the secondary, on
   * the filled `alert-surface` with off-white text (owner, 2026-12-11). Hover and press turn to
   * an alert-red fill with plant-black text.
   */
  danger:
    'cursor-pointer border-transparent bg-alert-surface text-off-white hover:bg-alert-red hover:text-plant-black active:bg-alert-red active:text-plant-black',
};

// Whatever the variant: no fill, a dashed outline, no hover or pointer cue, so it never looks available.
const unavailableClasses = 'border-dashed border-green-gray bg-transparent text-green-gray';

/**
 * The look of a `Button`, shared with `ButtonLink`, a link that leads to a screen but looks
 * like a button. `unavailable` applies to buttons only.
 */
export function buttonClasses(variant: ButtonVariant, unavailable = false): string {
  return `${baseClasses} ${unavailable ? unavailableClasses : variantClasses[variant]}`;
}
