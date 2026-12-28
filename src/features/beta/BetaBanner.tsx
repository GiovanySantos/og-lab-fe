interface BetaBannerProps {
  readonly onReport: () => void;
}

/**
 * The closed beta's strip above every page, the sign-in included: says the app is being tested by
 * invited people and, from `md`, leads to the report. On a phone it is one short line, 28 px
 * tall, with no link (the tab is the way in there); it never closes. Its height is
 * `--beta-h` (src/styles/index.css), which the shell takes off the window's.
 */
export function BetaBanner({ onReport }: BetaBannerProps) {
  return (
    <div
      role="region"
      aria-label="Beta fechado"
      className="flex h-7 items-center justify-center gap-2 overflow-hidden bg-oglab-green px-3 text-xs text-off-white md:h-10 md:gap-3 md:px-4 md:text-sm"
    >
      <span className="flex-none rounded bg-og-gold px-1.5 font-bold tracking-wide text-plant-black uppercase md:rounded-md md:px-2 md:py-0.5 md:text-xs">
        Beta fechado
      </span>
      <span className="min-w-0 truncate md:hidden">Em teste com convidados</span>
      <span className="hidden min-w-0 md:inline">
        O OG Lab está em teste com um grupo convidado. Algo pode falhar, e cada relato ajuda a corrigir.{' '}
        <button type="button" onClick={onReport} className="cursor-pointer font-semibold text-og-gold underline underline-offset-4">
          Relatar problema
        </button>
      </span>
    </div>
  );
}
