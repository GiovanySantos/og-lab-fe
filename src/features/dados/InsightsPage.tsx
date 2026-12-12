import { useId } from 'react';

import { PageTitle } from '../../components/PageTitle';
import { Tile, TileEmptyState, TileTitle } from '../../components/Tile';
import { DadosTabs } from './DadosTabs';

/**
 * `/dados/insights`: the product's numbers (diaries, strains, members, posts, classes and the
 * members' journey) come in the next steps of the plan approved on 2026-12-12; until then the
 * tab says so.
 */
export function InsightsPage() {
  const titleId = useId();

  return (
    <>
      <title>Insights · Dados · OGLAB</title>
      <PageTitle className="sr-only">Dados: insights</PageTitle>
      <div className="mt-6 flex flex-col gap-2.5 md:mt-0 md:min-h-0 md:flex-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <DadosTabs />
        </div>
        <Tile tone="dark" labelledBy={titleId} className="md:min-h-0 md:flex-1">
          <TileTitle id={titleId}>Insights</TileTitle>
          <TileEmptyState
            icon={<ChartGlyph />}
            title="Os insights chegam na próxima etapa."
            hint="Diários, genéticas levadas, membros, posts, curtidas, fotos, aulas e a jornada de cada membro, a partir dos dados do app."
          />
        </Tile>
      </div>
    </>
  );
}

function ChartGlyph() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
    </svg>
  );
}
