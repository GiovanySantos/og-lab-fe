import { StateChip } from '../../../components/StateChip';
import type { LiveClassStatus } from '../api/academyContract';

/** «Ao vivo» or «Agendada», in words; the colour only reinforces them. */
export function LiveStatusChip({ status }: { readonly status: LiveClassStatus }) {
  const live = status === 'live';

  return <StateChip highlighted={live}>{live ? 'Ao vivo' : 'Agendada'}</StateChip>;
}
