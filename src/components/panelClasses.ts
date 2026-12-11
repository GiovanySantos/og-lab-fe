export type PanelTone = 'action' | 'alert';

// Filled, with no border of another colour (owner, 2026-12-11). The transparent border keeps an
// edge in forced colours, where fills are dropped.
const toneClasses: Readonly<Record<PanelTone, string>> = {
  action: 'bg-forest-green',
  alert: 'bg-alert-surface',
};

/**
 * The surface of a `Panel` without its padding: a filled token surface (`forest-green`, or
 * `alert-surface` for an error), off-white text, `rounded-xl`. For a box that must look like a
 * panel but holds no panel content, such as the live class room's frame host.
 */
export function panelClasses(tone: PanelTone = 'action'): string {
  return `rounded-xl border border-transparent text-off-white ${toneClasses[tone]}`;
}
