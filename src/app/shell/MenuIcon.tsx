import type { ReactNode } from 'react';

import { gearHub, gearOutline } from '../../components/gearIcon';

/** The side menu's icons, drawn on the design canvas (decisions, 2026-12-09). */
const paths = {
  home: (
    <>
      <path d="M3 10.5 12 3l9 7.5" />
      <path d="M5 9.5V21h14V9.5" />
      <path d="M10 21v-6h4v6" />
    </>
  ),
  academy: (
    <>
      <path d="M2 9l10-5 10 5-10 5z" />
      <path d="M6 11v5c3 2 9 2 12 0v-5" />
      <path d="M22 9v6" />
    </>
  ),
  discussions: (
    <>
      <path d="M3 5h11a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H8l-4 3v-3H3a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z" />
      <path d="M19 9h1a2 2 0 0 1 2 2v5a1 1 0 0 1-1 1h-1v3l-3-3h-4a2 2 0 0 1-2-2" />
    </>
  ),
  diaries: (
    <>
      <path d="M12 21v-9" />
      <path d="M12 12C12 7 8.5 4 3 4c0 5 3.5 8 9 8z" />
      <path d="M12 14.5c0-4 3-7 8.5-7 0 4.2-3 7-8.5 7z" />
    </>
  ),
  community: (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20c.5-3.5 3.2-5.5 6.5-5.5s6 2 6.5 5.5" />
      <circle cx="17" cy="9" r="2.5" />
      <path d="M16.5 14.6c2.6.2 4.5 2 5 5" />
    </>
  ),
  channels: (
    <>
      <path d="M4 15v-3a8 8 0 0 1 16 0v3" />
      <rect x="2.5" y="14" width="4.5" height="6.5" rx="1.5" />
      <rect x="17" y="14" width="4.5" height="6.5" rx="1.5" />
    </>
  ),
  library: (
    <>
      <path d="M4 4h4v16H4z" />
      <path d="M10 4h4v16h-4z" />
      <path d="M16 5.2l3.6-1 2.4 15.4-3.6 1z" />
    </>
  ),
  partners: (
    <>
      <path d="M3 9l1.5-5h15L21 9" />
      <path d="M3 9h18v1.5a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0z" />
      <path d="M5 13v8h14v-8" />
      <path d="M10 21v-4h4v4" />
    </>
  ),
  // A toothed gear (owner, 2026-12-11): the circle with rays it replaced read as a sun.
  settings: (
    <>
      <path d={gearOutline} />
      <circle {...gearHub} />
    </>
  ),
  // Two game dice for «Dados» (owner, 2026-12-12): the front one with three pips, the one
  // behind with two; the pips are filled dots.
  dice: (
    <>
      <rect x="2.5" y="10" width="11" height="11" rx="2.5" />
      <path d="M13.5 6.8V5a2.5 2.5 0 0 1 2.5-2.5h3A2.5 2.5 0 0 1 21.5 5v3a2.5 2.5 0 0 1-2.5 2.5h-2" />
      <circle cx="5.6" cy="13.1" r="1" fill="currentColor" stroke="none" />
      <circle cx="8" cy="15.5" r="1" fill="currentColor" stroke="none" />
      <circle cx="10.4" cy="17.9" r="1" fill="currentColor" stroke="none" />
      <circle cx="16.3" cy="5.3" r="1" fill="currentColor" stroke="none" />
      <circle cx="18.7" cy="7.7" r="1" fill="currentColor" stroke="none" />
    </>
  ),
  signOut: (
    <>
      <path d="M14 4h5v16h-5" />
      <path d="M9 8l-4 4 4 4" />
      <path d="M5 12h11" />
    </>
  ),
  more: (
    <>
      <rect x="4" y="4" width="6.5" height="6.5" rx="1.5" />
      <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5" />
      <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5" />
      <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5" />
    </>
  ),
  profile: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c0-4 3.6-6 8-6s8 2 8 6" />
    </>
  ),
  close: <path d="M6 6l12 12M18 6 6 18" />,
  install: (
    <>
      <path d="M12 3v12" />
      <path d="m7 10 5 5 5-5" />
      <path d="M5 20h14" />
    </>
  ),
} satisfies Record<string, ReactNode>;

export type MenuIconName = keyof typeof paths;

interface MenuIconProps {
  readonly name: MenuIconName;
}

/**
 * A 22 px stroke icon, in a 44 px box from `md` and a 44 × 28 px box on phones, where the name
 * sits under it; decorative, since every item carries its name in text.
 */
export function MenuIcon({ name }: MenuIconProps) {
  return (
    <span className="flex h-7 w-11 flex-none items-center justify-center md:h-11">
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        focusable="false"
      >
        {paths[name]}
      </svg>
    </span>
  );
}
