import { useId } from 'react';

import { Tile, TileTitle } from '../../../components/Tile';
import type { useAcademyLiveInsights } from '../api/dataApi';
import { DataState } from '../DataState';
import { formatCount, formatDecimal } from '../dataFormat';
import { formatGroup, formatNickname } from '../insightsFormat';
import { RankList } from './RankList';
import { Stat } from './Stat';

interface AcademyLiveTileProps {
  readonly academyLive: ReturnType<typeof useAcademyLiveInsights>;
  readonly className?: string;
}

/**
 * «Academia ao vivo» (data v1, `academyLive`): the Academia's live classes whose room opened in
 * the period, as seven numbers on cards, then each teacher's classes by @apelido. Counts only:
 * nobody's presence is listed, and who opened the camera or shared the screen reads «menos de 5»
 * for fewer than five people.
 */
export function AcademyLiveTile({ academyLive, className = '' }: AcademyLiveTileProps) {
  const titleId = useId();

  return (
    <Tile tone="green" labelledBy={titleId} className={className}>
      <TileTitle id={titleId}>Academia ao vivo</TileTitle>
      <DataState query={academyLive} loading="Carregando as aulas ao vivo da Academia…">
        {(data) => (
          <div className="flex min-h-0 flex-col gap-2.5 lg:flex-row">
            <dl className="grid flex-1 grid-cols-2 gap-2.5 sm:grid-cols-4 min-[90rem]:grid-cols-7">
              <Stat name="Aulas" value={formatCount(data.classes)} note="com a sala aberta" />
              <Stat name="Pessoas" value={formatCount(data.people)} note="contas diferentes" />
              <Stat name="Pessoas-hora" value={formatDecimal(data.personHours)} note="de presença medida" />
              <Stat
                name="Tempo médio"
                value={data.averageMinutes === null ? '—' : `${formatCount(data.averageMinutes)} min`}
                note="de uma pessoa numa aula"
              />
              <Stat name="Pico" value={formatCount(data.peak)} note="pessoas ao mesmo tempo" />
              <Stat name="Câmera" value={formatGroup(data.openedCamera)} note="pessoas abriram" />
              <Stat name="Tela" value={formatGroup(data.sharedScreen)} note="pessoas compartilharam" />
            </dl>
            <div className="flex min-w-0 flex-col gap-2.5 rounded-[1.375rem] bg-plant-black/25 px-4 py-2.5 lg:w-72 lg:flex-none">
              <h3 className="text-sm font-semibold">Professores</h3>
              {data.teachers.length === 0 ? (
                <p className="text-sm">Nenhuma aula ao vivo abriu no período.</p>
              ) : (
                <RankList
                  label="Aulas por professor"
                  items={data.teachers.map((teacher, index) => ({
                    key: `${String(index)} ${teacher.nickname ?? ''}`,
                    label: formatNickname(teacher.nickname),
                    value: teacher.classes,
                    text: teacher.classes === 1 ? '1 aula' : `${formatCount(teacher.classes)} aulas`,
                  }))}
                />
              )}
            </div>
          </div>
        )}
      </DataState>
    </Tile>
  );
}
