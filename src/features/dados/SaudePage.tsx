import { useIsFetching, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router';

import { Button } from '../../components/Button';
import { PageTitle } from '../../components/PageTitle';
import {
  dataKeys,
  useAcademyUsage,
  useAvailability,
  useClientErrors,
  useHealthErrors,
  useHealthRoutes,
  useHealthSummary,
  useStorage,
  useUsage,
  useVoiceUsage,
} from './api/dataApi';
import { type HealthEnvironment, healthRanges } from './api/dataContract';
import { DadosTabs } from './DadosTabs';
import { formatDataTime, rangeLabels, readEnvironment, readRange } from './dataFormat';
import { AcademyUsageTile } from './saude/AcademyUsageTile';
import { AvailabilityTile } from './saude/AvailabilityTile';
import { ErrorsTile } from './saude/ErrorsTile';
import { ImagesTile } from './saude/ImagesTile';
import { RoutesTile } from './saude/RoutesTile';
import { SignalsTile } from './saude/SignalsTile';
import { TrafficTile } from './saude/TrafficTile';
import { UsageTile } from './saude/UsageTile';
import { VoiceTile } from './saude/VoiceTile';
import { Segmented } from './Segmented';

const environmentOptions = [
  { value: 'prod', label: 'Produção' },
  { value: 'beta', label: 'Beta' },
] as const satisfies readonly { readonly value: HealthEnvironment; readonly label: string }[];

const rangeOptions = healthRanges.map((value) => ({ value, label: rangeLabels[value].short }));

/**
 * `/dados/saude`, the app's health (owner, 2026-12-12): the environment and the period, then a
 * 12-column mosaic with «Sinais vitais», «Tráfego» and «Rotas» on the left, «Disponibilidade»,
 * «Erros» and «Plano gratuito hoje» on the right, and «Imagens» (2026-12-22) and «Canais e aulas ao vivo»
 * (2026-12-28) between «Rotas» and «Plano gratuito hoje» in the last row, three columns each;
 * «Academia ao vivo» (2026-12-31) takes the last three of «Tráfego»'s eight columns.
 * Nine reads on opening; each answer is kept 60 seconds
 * and nothing refreshes by itself: «Atualizar» reads them all again.
 */
export function SaudePage() {
  const [params, setParams] = useSearchParams();
  const queryClient = useQueryClient();
  const env = readEnvironment(params.get('ambiente'));
  const range = readRange(params.get('periodo'));
  const summary = useHealthSummary(env, range);
  const routes = useHealthRoutes(env, range);
  const errors = useHealthErrors(env, range);
  const clientErrors = useClientErrors(env, range);
  const availability = useAvailability(range);
  const usage = useUsage();
  const storage = useStorage(env, range);
  const voice = useVoiceUsage(env);
  const academy = useAcademyUsage(env);
  const fetching = useIsFetching({ queryKey: dataKeys.all }) > 0;

  const choose = (name: 'ambiente' | 'periodo', value: string) => {
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.set(name, value);
        return next;
      },
      { replace: true },
    );
  };

  return (
    <>
      <title>Saúde · Dados · OGLAB</title>
      <PageTitle className="sr-only">Dados: saúde</PageTitle>
      <div className="mt-6 flex flex-col gap-2.5 md:mt-0 md:min-h-0 md:flex-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <DadosTabs />
          <Segmented
            label="Ambiente"
            options={environmentOptions}
            value={env}
            onChange={(value) => {
              choose('ambiente', value);
            }}
          />
          <Segmented
            label="Período"
            options={rangeOptions}
            value={range}
            onChange={(value) => {
              choose('periodo', value);
            }}
          />
          <div className="flex items-center gap-2.5 md:ml-auto">
            <p role="status" className="text-sm text-green-gray">
              {fetching ? 'Atualizando…' : summary.data === undefined ? '' : `Atualizado às ${formatDataTime(summary.data.generatedAt)}`}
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
        <div className="flex flex-col gap-2.5 md:grid md:min-h-0 md:flex-1 md:grid-cols-12 md:grid-rows-[minmax(0,auto)_minmax(0,1.25fr)_minmax(0,1fr)]">
          <SignalsTile summary={summary} usage={usage} range={range} className={`md:col-span-8 md:row-start-1 ${tileFit}`} />
          <TrafficTile summary={summary} className={`min-h-72 md:col-span-5 md:row-start-2 ${tileFit}`} />
          <AcademyUsageTile academy={academy} className={`md:col-span-3 md:col-start-6 md:row-start-2 ${tileFit}`} />
          <RoutesTile routes={routes} className={`md:col-span-3 md:row-start-3 ${tileFit}`} />
          {/* Its height never sizes the first row, which «Sinais vitais» sets: it fills the row and scrolls inside. */}
          <AvailabilityTile
            availability={availability}
            className="md:col-span-4 md:col-start-9 md:row-start-1 md:h-0 md:min-h-full md:scroll-inside"
          />
          <ErrorsTile errors={errors} clientErrors={clientErrors} className={`md:col-span-4 md:col-start-9 md:row-start-2 ${tileFit}`} />
          <UsageTile usage={usage} className={`md:col-span-3 md:col-start-10 md:row-start-3 ${tileFit}`} />
          <ImagesTile storage={storage} range={range} className={`md:col-span-3 md:col-start-4 md:row-start-3 ${tileFit}`} />
          <VoiceTile voice={voice} className={`md:col-span-3 md:col-start-7 md:row-start-3 ${tileFit}`} />
        </div>
      </div>
    </>
  );
}

// From `md` a tile is never taller than its share of the window: what does not fit scrolls inside it.
const tileFit = 'md:min-h-0 md:scroll-inside';
