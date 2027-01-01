import { useIsFetching, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router';

import { Button } from '../../components/Button';
import { PageTitle } from '../../components/PageTitle';
import {
  dataKeys,
  useAcademyCoursesInsights,
  useAcademyInsights,
  useAcademyLiveInsights,
  useActivityInsights,
  useCommunityInsights,
  useDiaryInsights,
  useJourneyInsights,
  useModerationInsights,
  useRetentionInsights,
} from './api/dataApi';
import { insightRanges } from './api/insightsContract';
import { DadosTabs } from './DadosTabs';
import { formatDataTime } from './dataFormat';
import { AcademyCoursesTile } from './insights/AcademyCoursesTile';
import { AcademyLiveTile } from './insights/AcademyLiveTile';
import { AcademyTile } from './insights/AcademyTile';
import { ActivityTile } from './insights/ActivityTile';
import { CommunityTile } from './insights/CommunityTile';
import { DiariesTile } from './insights/DiariesTile';
import { JourneyTile } from './insights/JourneyTile';
import { ModerationTile } from './insights/ModerationTile';
import { PeopleTile } from './insights/PeopleTile';
import { RetentionTile } from './insights/RetentionTile';
import { RhythmTile } from './insights/RhythmTile';
import { StrainsTile } from './insights/StrainsTile';
import { insightRangeLabels, readInsightRange } from './insightsFormat';
import { Segmented } from './Segmented';

const rangeOptions = insightRanges.map((value) => ({ value, label: insightRangeLabels[value].short }));

/**
 * `/dados/insights`, what the community does (owner, 2026-12-12, the plan's phases 3 and 4),
 * read from the database of the environment the app runs in: the period, then a 12-column
 * mosaic with «Comunidade» and «Jornada», «Membros ativos» and «Retenção», «Diários» and «Ritmo
 * da semana», then «Genéticas», «Destaques», «Aulas ao vivo» and «Moderação», then «Academia ao
 * vivo» and «Academia gravada» (2026-12-31), each across a row. Unlike «Saúde», the page scrolls:
 * each tile takes the height its numbers need. Nine reads on opening; each
 * answer is kept 60 seconds and nothing refreshes by itself.
 */
export function InsightsPage() {
  const [params, setParams] = useSearchParams();
  const queryClient = useQueryClient();
  const range = readInsightRange(params.get('periodo'));
  const community = useCommunityInsights(range);
  const journey = useJourneyInsights(range);
  const diaries = useDiaryInsights(range);
  const academy = useAcademyInsights(range);
  const academyLive = useAcademyLiveInsights(range);
  const academyCourses = useAcademyCoursesInsights(range);
  const moderation = useModerationInsights(range);
  const activity = useActivityInsights(range);
  const retention = useRetentionInsights(range);
  const fetching = useIsFetching({ queryKey: dataKeys.all }) > 0;

  return (
    <>
      <title>Insights · Dados · OGLAB</title>
      <PageTitle className="sr-only">Dados: insights</PageTitle>
      <div className="mt-6 flex flex-col gap-2.5 md:mt-0">
        <div className="flex flex-wrap items-center gap-2.5">
          <DadosTabs />
          <Segmented
            label="Período"
            options={rangeOptions}
            value={range}
            onChange={(value) => {
              setParams(
                (current) => {
                  const next = new URLSearchParams(current);
                  next.set('periodo', value);
                  return next;
                },
                { replace: true },
              );
            }}
          />
          <div className="flex items-center gap-2.5 md:ml-auto">
            <p role="status" className="text-sm text-green-gray">
              {fetching ? 'Atualizando…' : community.data === undefined ? '' : `Atualizado às ${formatDataTime(community.data.generatedAt)}`}
            </p>
            <Button
              variant="secondary"
              onClick={() => {
                void queryClient.invalidateQueries({ queryKey: dataKeys.all });
              }}
            >
              Atualizar
            </Button>
          </div>
        </div>
        <div className="flex flex-col gap-2.5 md:grid md:grid-cols-12">
          <CommunityTile community={community} range={range} className="md:col-span-8" />
          <JourneyTile journey={journey} range={range} className="md:col-span-4" />
          <ActivityTile activity={activity} className="md:col-span-7" />
          <RetentionTile retention={retention} className="md:col-span-5" />
          <DiariesTile diaries={diaries} className="md:col-span-8" />
          <RhythmTile diaries={diaries} className="md:col-span-4" />
          <StrainsTile diaries={diaries} className="md:col-span-6 xl:col-span-3" />
          <PeopleTile diaries={diaries} className="md:col-span-6 xl:col-span-3" />
          <AcademyTile academy={academy} className="md:col-span-6 xl:col-span-3" />
          <ModerationTile moderation={moderation} className="md:col-span-6 xl:col-span-3" />
          <AcademyLiveTile academyLive={academyLive} className="md:col-span-12" />
          <AcademyCoursesTile academyCourses={academyCourses} className="md:col-span-12" />
        </div>
      </div>
    </>
  );
}
