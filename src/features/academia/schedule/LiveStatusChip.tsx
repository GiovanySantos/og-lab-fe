import type { LiveClassStatus } from '../api/academyContract';

/** «Ao vivo» or «Agendada», in words; the colour only reinforces them. */
export function LiveStatusChip({ status }: { readonly status: LiveClassStatus }) {
  const live = status === 'live';

  return (
    <span
      className={`flex-none rounded-full border border-transparent bg-plant-black/40 px-3 py-0.5 text-sm font-semibold whitespace-nowrap ${live ? 'text-og-gold' : ''}`}
    >
      {live ? 'Ao vivo' : 'Agendada'}
    </span>
  );
}
