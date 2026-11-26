interface UnavailableLabelProps {
  readonly label: string;
}

/** Name of an area that is not built yet, with a text cue so it never rests on colour (EXP-03). */
export function UnavailableLabel({ label }: UnavailableLabelProps) {
  return (
    <span className="flex flex-col leading-tight text-green-gray">
      <span>{label}</span>
      <span className="text-xs">Em breve</span>
    </span>
  );
}
