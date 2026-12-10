/** The error message's classes: `alert-red` on the page, or on its own `plant-black` pill on a tile. */
export function fieldErrorClasses(tone: 'plain' | 'pill'): string {
  return tone === 'pill' ? 'self-start rounded-[1.375rem] bg-plant-black px-4 py-2 text-alert-red' : 'text-alert-red';
}
