/** The pill that holds a row of segments, shared by `Segmented` and by tabs that are links. */
export const segmentedClasses = 'inline-flex flex-none gap-0.5 rounded-pill bg-plant-black/35 p-0.75';

/**
 * One segment, without its inline padding. The chosen one is told apart by its fill, never by a
 * coloured border (design-system.md, «Mosaic»); forced colours drop fills, so it takes a system
 * colour border there. Its radius is the pill's less the pill's 3 px padding.
 */
export function segmentClasses(chosen: boolean): string {
  return `grid h-9.5 items-center rounded-[1.1875rem] border border-transparent font-medium whitespace-nowrap ${chosen ? 'bg-off-white font-semibold text-plant-black forced-colors:border-[Highlight]' : 'hover:bg-off-white/10'}`;
}
