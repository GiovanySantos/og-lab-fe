interface StateChipProps {
  readonly children: string;
  /** Gold text for the one state that is happening now; the word already says it. */
  readonly highlighted?: boolean;
}

/** The state of an item of a list or of a title, always in words. */
export function StateChip({ children, highlighted = false }: StateChipProps) {
  return (
    <span
      className={`flex-none rounded-full border border-transparent bg-plant-black/40 px-3 py-0.5 text-sm font-semibold whitespace-nowrap ${highlighted ? 'text-og-gold' : ''}`}
    >
      {children}
    </span>
  );
}
