import type { ReactNode } from 'react';

import { type AcademiaIconName, AcademiaIcon } from './academiaIcons';

/** The small capitals over a side's title: «GRAVADO · FICA SALVO», «AO VIVO · NÃO FICA GRAVADO». */
export function Kicker({ children }: { readonly children: string }) {
  return <p className="text-xs font-bold tracking-widest whitespace-nowrap uppercase max-md:text-[0.6875rem] max-md:tracking-wider">{children}</p>;
}

/** The round badge that opens each side's head: the play mark (recorded) or the broadcast mark (live). */
export function SideBadge({ icon, className }: { readonly icon: AcademiaIconName; readonly className: string }) {
  return (
    <span aria-hidden="true" className={`flex size-12 flex-none items-center justify-center rounded-full ${className}`}>
      <AcademiaIcon name={icon} size={26} />
    </span>
  );
}

/**
 * A progress bar on a tile: an off-white fill on a dark track, which reads on every tile fill.
 * The page's `ProgressBar` keeps its outlined look for the page's own background.
 */
export function TileProgress({ label, percent }: { readonly label: string; readonly percent: number }) {
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-plant-black/35 forced-colors:border forced-colors:border-[color:CanvasText]"
    >
      <div
        className="h-full rounded-full bg-off-white forced-colors:bg-[color:Highlight] forced-colors:forced-color-adjust-none"
        style={{ width: `${String(percent)}%` }}
      />
    </div>
  );
}

/** A static chip on the live side's dark panel, such as «faltam 2 dias» or «até 30 pessoas». */
export function PanelChip({ children, gold = false }: { readonly children: ReactNode; readonly gold?: boolean }) {
  return (
    <span
      className={`inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-xs font-semibold ${
        gold ? 'bg-tile-gold/20 text-og-gold' : 'bg-off-white/10 text-off-white'
      }`}
    >
      {children}
    </span>
  );
}
