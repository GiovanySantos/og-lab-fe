/**
 * A field error's classes: `alert-red` `text-sm` on a `plant-black` pill (5.8:1), opened by the
 * alert mark (`error-mark`). The pill, because every card, panel and dialog is now filled
 * (owner, 2026-12-11) and `alert-red` falls under 4.5:1 on their fills; the mark, because the
 * field has no border to turn red, so the error reads by its text and a shape, never by colour
 * alone. `text-sm`, so the room a field keeps for its error is one small line (decisions,
 * 2026-12-10, «No page scroll»).
 */
export function fieldErrorClasses(): string {
  return 'error-mark self-start rounded-pill bg-plant-black py-0.5 pr-3 text-sm text-alert-red [--mark-x:0.75rem] [--mark-y:0.125rem]';
}

/**
 * A field's fill (owner, 2026-12-11): `off-white` with `plant-black` text and no coloured border,
 * at least 3:1 against every card and the page (WCAG 1.4.11; 5.9:1 on `tile-green`, the lowest).
 * The transparent border keeps an edge in forced colours. Focus shows the kit's `og-gold` ring
 * (`:focus-visible`). Browsers paint autofilled fields in their own colours; an inset shadow and
 * the text fill colour, both tokens, keep the field's look. `scheme-light`, since the app is dark:
 * what the browser draws on the light fill (a date's calendar, a list's arrow) must be dark.
 */
export const fieldFillClasses =
  'scheme-light border border-transparent bg-off-white text-base text-plant-black caret-plant-black autofill:[box-shadow:inset_0_0_0_1000px_var(--color-off-white)] autofill:[-webkit-text-fill-color:var(--color-plant-black)]';
