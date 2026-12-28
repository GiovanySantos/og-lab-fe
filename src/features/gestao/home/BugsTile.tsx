import { useId } from 'react';

import { ButtonLink } from '../../../components/ButtonLink';
import { Tile, TileTitle } from '../../../components/Tile';
import { untriagedLabel } from '../bugs/bugFormat';
import { useUntriagedBugCount } from '../bugs/bugsApi';
import { gestaoPaths } from '../gestaoPaths';

/**
 * «Bugs» (owner, 2026-12-28): how many of the closed beta's reports wait for triage, and «Triar ›»
 * to «Bugs». This counter is how the team learns of a new report: nothing is sent by e-mail.
 * Gold while any waits, the green tile otherwise; while the count is unknown, only the link.
 */
export function BugsTile({ className = '' }: { readonly className?: string }) {
  const titleId = useId();
  const count = useUntriagedBugCount();
  const waiting = count !== null && count > 0;

  return (
    <Tile tone={waiting ? 'gold' : 'green'} labelledBy={titleId} className={className}>
      <div className="flex min-h-11 flex-wrap items-center gap-2.5">
        <TileTitle id={titleId}>Bugs</TileTitle>
        <ButtonLink to={gestaoPaths.bugs} variant={waiting ? 'on-gold' : 'secondary'} className="ml-auto gap-1.5">
          Triar <span aria-hidden="true">›</span>
        </ButtonLink>
      </div>
      <p className="text-sm">{count === null ? 'Os relatos do beta fechado.' : count === 0 ? 'Nenhum relato para triar.' : untriagedLabel(count)}</p>
    </Tile>
  );
}
