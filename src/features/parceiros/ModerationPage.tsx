import { useId, useState } from 'react';
import { Link, useParams } from 'react-router';

import { Button } from '../../components/Button';
import { PageTitle } from '../../components/PageTitle';
import { Tile, TilePlaceholder } from '../../components/Tile';
import { useMediaQuery } from '../../lib/useMediaQuery';
import { mayAct, useMyAccess } from '../access/accessApi';
import { BodyState } from '../diarios/diaryParts';
import { DiaryIcon } from '../diarios/diaryIcons';
import { type ReviewFilter, queuedReviews, useReviewQueue } from './api/partnerReviewApi';
import { partnerFailureTexts } from './api/partnersContract';
import { parceirosPaths } from './parceirosPaths';
import { SpaceAvatar } from './spaceParts';
import { reviewItemLine, sectionRoles, timeAgo } from './spaceText';
import { ReviewDetail } from './ReviewDetail';

const wideQuery = '(min-width: 48rem)';

const filters: readonly { readonly value: ReviewFilter; readonly label: string; readonly empty: string; readonly hint: string }[] = [
  {
    value: 'pending',
    label: 'Para revisar',
    empty: 'Nada para revisar.',
    hint: 'Quando um parceiro enviar uma alteração, ela aparece aqui.',
  },
  { value: 'paused', label: 'Pausados', empty: 'Nenhum parceiro pausado.', hint: 'Um espaço pausado some para os membros.' },
  { value: 'all', label: 'Todos', empty: 'Nenhum espaço foi enviado ainda.', hint: 'Cada espaço aparece aqui depois do primeiro envio.' },
];

/**
 * The moderation of Parceiros at `/parceiros/moderacao/:id?` (canvas `ModeracaoM1`,
 * `ModeracaoM1Celular`), for a holder of `moderate` on `parceiros` (`GET /access/me`; og-lab-be
 * decides again on each route): the queue with «Para revisar», «Pausados» and «Todos» and their
 * counts, and beside it the detail of the space chosen. Below `md` the queue and the detail are
 * one screen each: the queue without an id, the detail with one.
 */
export function ModerationPage() {
  const { id } = useParams();
  const access = useMyAccess();

  return (
    <>
      <title>Moderação de parceiros · OGLAB</title>
      {access.data !== undefined && mayAct(access.data, 'parceiros', 'moderate') ? (
        <Moderation id={id} />
      ) : (
        <>
          <PageTitle className="sr-only">Moderação de parceiros</PageTitle>
          {access.isPending ? (
            <div role="status" className="mt-6 flex flex-col gap-2.5 md:mt-0">
              <span className="sr-only">Carregando…</span>
              <TilePlaceholder className="h-80" />
            </div>
          ) : (
            <Tile tone="dark" label="Moderação de parceiros" className="mt-6 md:mt-0 md:flex-1">
              {access.isError ? (
                <BodyState
                  role="alert"
                  icon={<DiaryIcon name="alert" />}
                  title="Não foi possível conferir o seu acesso."
                  hint="Tente de novo em alguns segundos."
                >
                  <Button
                    variant="secondary"
                    onClick={() => {
                      void access.refetch();
                    }}
                  >
                    Tentar novamente
                  </Button>
                </BodyState>
              ) : (
                <BodyState role="alert" icon={<DiaryIcon name="lock" />} title={partnerFailureTexts.forbidden} />
              )}
            </Tile>
          )}
        </>
      )}
    </>
  );
}

function Moderation({ id }: { readonly id: string | undefined }) {
  const wide = useMediaQuery(wideQuery, true);
  const titleId = useId();
  const detailTitleId = useId();
  const [filter, setFilter] = useState<ReviewFilter>('pending');
  const queue = useReviewQueue(filter);
  const items = queuedReviews(queue.data);
  const counts = queue.data?.pages[0]?.counts;
  const current = filters.find((item) => item.value === filter) ?? filters[0];

  return (
    <div className="mt-6 flex flex-col gap-2.5 md:mt-0 md:grid md:min-h-0 md:flex-1 md:grid-cols-12 md:grid-rows-[minmax(0,1fr)]">
      <PageTitle className="sr-only" focusPath={wide ? parceirosPaths.moderation : (id ?? parceirosPaths.moderation)}>
        Moderação de parceiros
      </PageTitle>
      {(wide || id === undefined) && (
        <Tile tone="deep-green" labelledBy={titleId} className="md:col-span-4 md:min-h-0">
          <h2 id={titleId} className="text-card-title font-bold">
            Parceiros
          </h2>
          <div role="group" aria-label="Filtro" className="flex flex-wrap gap-1.5">
            {filters.map((item) => (
              <button
                key={item.value}
                type="button"
                aria-pressed={item.value === filter}
                onClick={() => {
                  setFilter(item.value);
                }}
                className={`inline-flex min-h-11 cursor-pointer items-center rounded-[1.375rem] border border-transparent px-4 text-sm ${item.value === filter ? 'bg-off-white font-semibold text-plant-black' : 'bg-plant-black/28 hover:bg-plant-black/44'} forced-colors:aria-pressed:border-[Highlight]`}
              >
                {counts === undefined ? item.label : `${item.label} · ${String(counts[item.value])}`}
              </button>
            ))}
          </div>
          {queue.isPending ? (
            <div role="status" className="flex flex-col gap-2">
              <span className="sr-only">Carregando a fila…</span>
              <TilePlaceholder className="h-16" />
              <TilePlaceholder className="h-16" />
            </div>
          ) : queue.isError ? (
            <BodyState
              role="alert"
              icon={<DiaryIcon name="alert" />}
              title="Não foi possível carregar a fila."
              hint="Tente de novo em alguns segundos."
            >
              <Button
                variant="secondary"
                onClick={() => {
                  void queue.refetch();
                }}
              >
                Tentar novamente
              </Button>
            </BodyState>
          ) : items.length === 0 ? (
            <BodyState role="status" icon={<DiaryIcon name="check" />} title={current?.empty ?? ''} hint={current?.hint} />
          ) : (
            <ul aria-label={current?.label} className="flex min-h-0 flex-col gap-2 md:scroll-inside">
              {items.map((item) => (
                <li key={item.id}>
                  <Link
                    to={parceirosPaths.review(item.id)}
                    aria-current={item.id === id ? 'true' : undefined}
                    className={`flex items-center gap-3 rounded-[1.375rem] border border-transparent px-3 py-2.5 -outline-offset-2 ${item.id === id ? 'bg-plant-black/50 forced-colors:border-[Highlight]' : 'bg-plant-black/28 hover:bg-plant-black/44'}`}
                  >
                    <SpaceAvatar name={item.name} />
                    <span className="flex min-w-0 flex-col">
                      <span className="font-semibold wrap-anywhere">{item.name}</span>
                      <span className="text-[0.8125rem] wrap-anywhere">{reviewItemLine(item)}</span>
                      <span className="text-[0.8125rem] text-off-white/80">
                        {sectionRoles[item.section.id]}
                        {item.submittedAt === null ? '' : ` · ${timeAgo(item.submittedAt)}`}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
              {queue.hasNextPage && (
                <li>
                  <Button
                    variant="secondary"
                    className="w-full"
                    onClick={() => {
                      if (!queue.isFetchingNextPage) {
                        void queue.fetchNextPage();
                      }
                    }}
                  >
                    {queue.isFetchingNextPage ? 'Carregando…' : 'Mostrar mais'}
                  </Button>
                </li>
              )}
            </ul>
          )}
        </Tile>
      )}
      {id !== undefined ? (
        <ReviewDetail key={id} id={id} titleId={detailTitleId} />
      ) : (
        wide && (
          <Tile tone="dark" label="Revisão" className="md:col-span-8">
            <BodyState icon={<DiaryIcon name="leaf" />} title="Escolha um parceiro na fila para revisar." />
          </Tile>
        )
      )}
    </div>
  );
}
