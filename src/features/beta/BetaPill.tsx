interface BetaPillProps {
  readonly onOpen: () => void;
  /** Reports waiting in this device's outbox. */
  readonly pending: number;
}

/**
 * The closed beta's way in on a phone (owner, 2026-12-28): a gold «BETA» button in the top bar of
 * every screen and in the bar of an open conversation, in place of the strip and the side tab,
 * which covered the feed. It opens the report.
 */
export function BetaPill({ onOpen, pending }: BetaPillProps) {
  return (
    <button
      type="button"
      data-beta-reporter=""
      onClick={onOpen}
      aria-label={pending > 0 ? `Beta fechado: relatar problema (${String(pending)} aguardando envio)` : 'Beta fechado: relatar problema'}
      className="relative flex h-11 flex-none cursor-pointer items-center"
    >
      <span className="flex h-7 items-center gap-1 rounded-lg bg-og-gold px-2 text-[0.6875rem] font-bold tracking-wide text-plant-black">
        <svg aria-hidden="true" viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 7.13v-1a3 3 0 1 1 6 0v1" />
          <path d="M12 20c-3.3 0-6-2.7-6-6v-3a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v3c0 3.3-2.7 6-6 6z" />
          <path d="M12 20v-9M6 13H2M22 13h-4" />
        </svg>
        BETA
      </span>
      {pending > 0 && (
        <span aria-hidden="true" className="absolute top-0 -right-1.5 flex size-5 items-center justify-center rounded-full bg-alert-red text-xs font-bold text-plant-black">
          {pending}
        </span>
      )}
    </button>
  );
}
