export type ButtonVariant = 'primary' | 'secondary' | 'bar' | 'danger';

// §8: 46 px tall, 17 px text; every variant shares the geometry.
const baseClasses =
  'inline-flex min-h-11.5 items-center justify-center rounded-lg border px-5 text-center text-button font-semibold';

// One cursor rule: whatever acts, a button or a link styled as one, shows the pointer.
const variantClasses: Readonly<Record<ButtonVariant, string>> = {
  primary:
    'cursor-pointer border-success-green bg-success-green text-plant-black hover:border-botanical-green hover:bg-botanical-green',
  secondary: 'cursor-pointer border-action-green bg-plant-black text-off-white hover:bg-forest-green',
  // On the oglab-green live class band, where the secondary fill and hover barely differ from it.
  bar: 'cursor-pointer border-off-white bg-transparent text-off-white hover:bg-plant-black',
  /*
   * An action that ends sessions or deletes (owner, 2026-12-01). Hover and press invert to an
   * alert-red fill: alert-red text on any other token fill falls under 4.5:1.
   */
  danger:
    'cursor-pointer border-alert-red bg-plant-black text-alert-red hover:bg-alert-red hover:text-plant-black active:bg-alert-red active:text-plant-black',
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
