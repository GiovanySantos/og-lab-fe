import { useId } from 'react';

import { ButtonLink } from '../../../components/ButtonLink';
import { Tile, TileTitle } from '../../../components/Tile';
import { academiaPaths } from '../../academia/academiaPaths';

/**
 * «Academia» (owner, 2027-01-02, «precisamos disponibilizar a gestão da academia na aba de gestão»):
 * the way from the panel to «Gestão › Academia», where the live agenda, the video requests, the
 * tracks and the month's usage are.
 */
export function AcademiaTile({ className = '' }: { readonly className?: string }) {
  const titleId = useId();

  return (
    <Tile tone="green" labelledBy={titleId} className={className}>
      <div className="flex min-h-11 flex-wrap items-center gap-2.5">
        <TileTitle id={titleId}>Academia</TileTitle>
        <ButtonLink to={academiaPaths.manage} variant="secondary" className="ml-auto gap-1.5">
          Gerir <span aria-hidden="true">›</span>
        </ButtonLink>
      </div>
      <p className="text-sm">Agenda ao vivo, pedidos de vídeo, trilhas e o uso do mês.</p>
    </Tile>
  );
}
