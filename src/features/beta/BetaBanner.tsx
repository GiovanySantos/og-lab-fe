interface BetaBannerProps {
  readonly onReport: () => void;
}

/**
 * The closed beta's strip above every page, the sign-in included: says the app is being tested by
 * invited people and leads to the report, from `md` only: on a phone the «BETA» button of the
 * app's top bar takes its place (owner, 2026-12-28). It never closes. Its height is `--beta-h`
 * (src/styles/index.css), which the shell takes off the window's.
 */
export function BetaBanner({ onReport }: BetaBannerProps) {
  return (
    <div
      role="region"
      aria-label="Beta fechado"
      className="flex h-10 items-center justify-center gap-3 overflow-hidden bg-oglab-green px-4 text-sm text-off-white max-md:hidden"
    >
      <span className="flex-none rounded-md bg-og-gold px-2 py-0.5 text-xs font-bold tracking-wide text-plant-black uppercase">
        Beta fechado
      </span>
      <span className="min-w-0">
        O OG Lab está em teste com um grupo convidado. Algo pode falhar, e cada relato ajuda a corrigir.{' '}
        <button type="button" onClick={onReport} className="cursor-pointer font-semibold text-og-gold underline underline-offset-4">
          Relatar problema
        </button>
      </span>
    </div>
  );
}
