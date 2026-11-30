export type ButtonVariant = 'primary' | 'secondary' | 'bar';

// §8: 46 px tall, 17 px text; every variant shares the geometry.
const baseClasses =
  'inline-flex min-h-11.5 items-center justify-center rounded-lg border px-5 text-center text-button font-semibold';

// One cursor rule: whatever acts, a button or a link styled as one, shows the pointer.
const variantClasses: Readonly<Record<ButtonVariant, string>> = {
  primary:
    'cursor-pointer border-success-green bg-success-green text-plant-black hover:border-botanical-green hover:bg-botanical-green',
  secondary: 'cursor-pointer border-action-green bg-plant-black text-off-white hover:bg-forest-green',
  // On the oglab-green top bar, where the secondary fill and hover barely differ from the bar.
  bar: 'cursor-pointer border-off-white bg-transparent text-off-white hover:bg-plant-black',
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
