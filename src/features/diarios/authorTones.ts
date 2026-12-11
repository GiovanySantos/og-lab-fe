/**
 * Each author's colour in a diary's feed (owner, 2026-12-11): eight dark, filled tones, each a
 * design-system token (or two) mixed toward `plant-black`, so the bubble's `off-white` text and
 * its `green-gray` time both keep at least 4.5:1 (`authorTones.test.ts` measures every tone).
 * The class strings are written out whole so Tailwind finds them.
 */
export const authorTones = [
  // Blue.
  'bg-[color-mix(in_srgb,var(--color-info-blue)_36%,var(--color-plant-black))]',
  // Mauve: blue and red.
  'bg-[color-mix(in_srgb,color-mix(in_srgb,var(--color-info-blue)_50%,var(--color-alert-red))_40%,var(--color-plant-black))]',
  // Red.
  'bg-[color-mix(in_srgb,var(--color-alert-red)_40%,var(--color-plant-black))]',
  // Brown: red and gold.
  'bg-[color-mix(in_srgb,color-mix(in_srgb,var(--color-alert-red)_53%,var(--color-og-gold))_38%,var(--color-plant-black))]',
  // Olive gold.
  'bg-[color-mix(in_srgb,var(--color-og-gold)_30%,var(--color-plant-black))]',
  // Green.
  'bg-[color-mix(in_srgb,var(--color-success-green)_40%,var(--color-plant-black))]',
  // Teal: blue and green.
  'bg-[color-mix(in_srgb,color-mix(in_srgb,var(--color-info-blue)_50%,var(--color-success-green))_40%,var(--color-plant-black))]',
  // Forest.
  'bg-[color-mix(in_srgb,var(--color-tile-green)_70%,var(--color-plant-black))]',
] as const;

/**
 * djb2 over the nickname's code points, lower-cased as nicknames are compared, then MurmurHash3's
 * finaliser, so nicknames that differ by one letter land far apart.
 */
function nicknameHash(nickname: string): number {
  let hash = 5381;

  for (const character of nickname.toLocaleLowerCase('pt-BR')) {
    hash = (Math.imul(hash, 33) + (character.codePointAt(0) ?? 0)) >>> 0;
  }
  hash ^= hash >>> 16;
  hash = Math.imul(hash, 0x85ebca6b) >>> 0;
  hash ^= hash >>> 13;
  hash = Math.imul(hash, 0xc2b2ae35) >>> 0;
  hash ^= hash >>> 16;
  return hash >>> 0;
}

/** The same tone for a nickname in every diary and on every reload. */
export function authorTone(nickname: string): (typeof authorTones)[number] {
  return authorTones[nicknameHash(nickname) % authorTones.length] ?? authorTones[0];
}
