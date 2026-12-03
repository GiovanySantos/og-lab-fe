interface UnavailableLabelProps {
  readonly label: string;
}

/**
 * Name of an area that is not built yet, with "Em breve" below it so the state
 * never rests on colour (EXP-03). Same two-row grid as the navigation link.
 */
export function UnavailableLabel({ label }: UnavailableLabelProps) {
  return (
    <span className="grid justify-items-center gap-1 text-green-gray">
      <span>{label}</span>
      <span className="text-xs">Em breve</span>
    </span>
  );
}
