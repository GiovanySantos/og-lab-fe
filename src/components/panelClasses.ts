export type PanelTone = 'action' | 'alert';

const toneClasses: Readonly<Record<PanelTone, string>> = {
  action: 'border-action-green',
  alert: 'border-alert-red',
};

/**
 * The surface of a `Panel` without its padding: plant-black fill, 1 px border in the tone's
 * colour, `rounded-xl`. For a box that must look like a panel but holds no panel content,
 * such as the live class room's frame host.
 */
export function panelClasses(tone: PanelTone = 'action'): string {
  return `rounded-xl border bg-plant-black ${toneClasses[tone]}`;
}
