import { type ReactNode, useId } from 'react';

import { ProgressBar } from '../../../components/ProgressBar';
import { Tile, TileTitle } from '../../../components/Tile';
import type { useStorage } from '../api/dataApi';
import { type Allowance, type HealthRange, storageNeedsAttention } from '../api/dataContract';
import { DataState } from '../DataState';
import { formatBytes, formatCount, formatDataInstant, formatShare, rangeLabels } from '../dataFormat';

interface ImagesTileProps {
  readonly storage: ReturnType<typeof useStorage>;
  readonly range: HealthRange;
  readonly className?: string;
}

/**
 * «Imagens»: the account's R2 this month against the free tier, the environment's bucket, the
 * uploads in the period by answer and whether the hourly removal keeps up. Gold when an
 * allowance reaches 80 %, an operation failed or the removal fell behind (data v1, `storage`).
 */
export function ImagesTile({ storage, range, className = '' }: ImagesTileProps) {
  const titleId = useId();
  const warning = storage.data !== undefined && storageNeedsAttention(storage.data);

  return (
    <Tile tone={warning ? 'gold' : 'dark'} labelledBy={titleId} className={className}>
      <TileTitle id={titleId}>Imagens</TileTitle>
      <DataState query={storage} loading="Carregando as imagens…">
        {(data) => {
          const late = data.cleanup.awaitingRemoval + data.cleanup.expiredPending;
          const refused = data.uploads.tooLarge + data.uploads.invalidImage + data.uploads.rateLimited;
          return (
            <div className="flex min-h-0 flex-col gap-2.5 md:scroll-inside">
              <div className="flex flex-col gap-2.5">
                <Meter name="Armazenado" allowance={data.account.storedBytes} format={formatBytes} />
                <Meter name="Gravações" allowance={data.account.writes} format={formatCount} />
                <Meter name="Leituras" allowance={data.account.reads} format={formatCount} />
              </div>
              <dl className="flex flex-col gap-2.5 text-sm">
                <Fact term={data.env === 'prod' ? 'Bucket de produção' : 'Bucket de beta'}>
                  {formatBytes(data.bucket.storedBytes)} em {formatCount(data.bucket.objects)} arquivos
                  {data.bucket.operationErrors > 0
                    ? ` · ${formatCount(data.bucket.operationErrors)} operações com falha ${rangeLabels[range].long}`
                    : ''}
                </Fact>
                <Fact term={`Envios ${rangeLabels[range].long}`}>
                  {formatCount(data.uploads.accepted)} aceitos
                  {refused > 0
                    ? ` · ${formatCount(data.uploads.tooLarge)} grandes demais, ${formatCount(data.uploads.invalidImage)} inválidas, ${formatCount(data.uploads.rateLimited)} acima do limite`
                    : ' · nenhum recusado'}
                </Fact>
                <Fact term="Limpeza de hora em hora">
                  {late === 0
                    ? 'Em dia: nenhum arquivo atrasado.'
                    : `Parada: ${formatCount(data.cleanup.awaitingRemoval)} apagadas e ${formatCount(data.cleanup.expiredPending)} expiradas ainda guardadas.`}
                </Fact>
              </dl>
              <p className="text-sm">Os limites do mês voltam a zero em {formatDataInstant(data.resetsAt)}.</p>
            </div>
          );
        }}
      </DataState>
    </Tile>
  );
}

function Meter({
  name,
  allowance,
  format,
}: {
  readonly name: string;
  readonly allowance: Allowance;
  readonly format: (value: number) => string;
}) {
  const percent = allowance.limit === 0 ? 100 : Math.min(100, Math.round((allowance.used / allowance.limit) * 100));

  return (
    <div className="flex flex-col gap-1">
      <p className="flex flex-wrap justify-between gap-x-2 text-sm">
        <span className="font-semibold">{name}</span>
        <span className="tabular-nums">{formatShare(allowance.used, allowance.limit)}</span>
      </p>
      <ProgressBar label={name} percent={percent} />
      <p className="text-sm tabular-nums">
        {format(allowance.used)} de {format(allowance.limit)} no mês
      </p>
    </div>
  );
}

function Fact({ term, children }: { readonly term: string; readonly children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="font-semibold">{term}</dt>
      <dd>{children}</dd>
    </div>
  );
}
