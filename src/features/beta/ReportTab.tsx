interface ReportTabProps {
  readonly onOpen: () => void;
  /** Reports waiting in this device's outbox. */
  readonly pending: number;
  /** Below `md`, hidden: the app's bars hold the «BETA» button instead. */
  readonly phoneHidden?: boolean;
}

/**
 * The floating tab on the window's right edge, over every page and every state of the app. On a
 * phone only its icon shows, 32 × 44 px, so it covers as little as it can; from `md` it reads
 * «Relatar problema» down the edge.
 */
export function ReportTab({ onOpen, pending, phoneHidden = false }: ReportTabProps) {
  return (
    <button
      type="button"
      data-beta-reporter=""
      data-beta-tab={phoneHidden ? 'wide' : 'all'}
      onClick={onOpen}
      aria-label={pending > 0 ? `Relatar problema (${String(pending)} aguardando envio)` : 'Relatar problema'}
      className={`${phoneHidden ? 'max-md:hidden ' : ''}fixed top-[58%] right-0 z-40 flex h-11 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-l-lg bg-og-gold text-plant-black shadow-[0_8px_24px_rgb(16_21_16/55%)] hover:bg-off-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-off-white md:top-1/2 md:h-auto md:w-11 md:flex-col md:gap-2 md:rounded-l-xl md:py-3`}
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M8 2l1.88 1.88M14.12 3.88L16 2M9 7.13v-1a3 3 0 1 1 6 0v1" />
        <path d="M12 20c-3.3 0-6-2.7-6-6v-3a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v3c0 3.3-2.7 6-6 6z" />
        <path d="M12 20v-9M6.53 9C4.6 8.8 3 7.1 3 5M6 13H2M3 21c0-2.1 1.7-3.9 3.8-4M20.97 5c0 2.1-1.6 3.8-3.5 4M22 13h-4M17.2 17c2.1.1 3.8 1.9 3.8 4" />
      </svg>
      <span aria-hidden="true" className="hidden rotate-180 text-sm font-semibold [writing-mode:vertical-rl] md:inline">
        Relatar problema
      </span>
      {pending > 0 && (
        <span aria-hidden="true" className="absolute -top-2 -left-2 flex size-5 items-center justify-center rounded-full bg-alert-red text-xs font-bold text-plant-black">
          {pending}
        </span>
      )}
    </button>
  );
}
