import { useId, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';

import { PageTitle } from '../../components/PageTitle';
import { Tile, TilePlaceholder } from '../../components/Tile';
import { useDebouncedSearch } from '../../lib/useDebounced';
import { useReachEdge } from '../../lib/useReachEdge';
import { BodyState } from '../diarios/diaryParts';
import { DiaryIcon } from '../diarios/diaryIcons';
import { listedPartners, searchWords, usePartnerList, usePartnersOverview } from './api/partnersApi';
import { type OverviewSection, type PartnerSectionId, isPartnerRefusal, partnerFailureTexts, partnerSectionIds } from './api/partnersContract';
import { PartnerRow, PartnerSearchForm, RetryButton } from './partnerParts';
import { sectionCount } from './partnerText';
import { parceirosPaths } from './parceirosPaths';

const searchTitle = 'Buscar parceiros';

/**
 * A section's partners (`/parceiros/secao/:section`) or the search across every section the
 * reader views (`/parceiros/busca?q=`): the header with the count, the search and the sections,
 * then the partners by name, the next page loading as the end comes into view. From `md` the
 * list scrolls inside its tile.
 */
export function PartnerListPage() {
  const { section: sectionParam } = useParams();
  const overview = usePartnersOverview();
  const sectionId = partnerSectionIds.find((id) => id === sectionParam);
  const unknown = sectionParam !== undefined && sectionId === undefined;
  const section = overview.data?.sections.find((item) => item.id === sectionId);
  const missing = unknown || (sectionId !== undefined && overview.isSuccess && section === undefined);
  const name = sectionParam === undefined ? searchTitle : section?.name;

  return (
    <>
      <title>{name === undefined ? 'Parceiros · OGLAB' : `${name} · Parceiros · OGLAB`}</title>
      <PageTitle className="sr-only" focusPath={sectionParam ?? 'busca'}>
        {name ?? 'Parceiros'}
      </PageTitle>
      {missing ? (
        <NotFoundTile />
      ) : sectionId !== undefined && overview.isError ? (
        <Tile tone="dark" label="Parceiros" className="mt-6 md:mt-0">
          <BodyState role="alert" icon={<DiaryIcon name="alert" />} title="Não foi possível carregar os parceiros." hint="Tente de novo em alguns segundos.">
            <RetryButton
              onRetry={() => {
                void overview.refetch();
              }}
            />
          </BodyState>
        </Tile>
      ) : sectionId !== undefined && section === undefined ? (
        <div role="status" className="mt-6 flex flex-col gap-2.5 md:mt-0">
          <span className="sr-only">Carregando…</span>
          <TilePlaceholder className="h-20" />
          <TilePlaceholder className="h-80" />
        </div>
      ) : (
        <PartnerList key={sectionParam ?? 'busca'} section={section} sections={overview.data?.sections ?? []} />
      )}
    </>
  );
}

/** A section the reader may not view, or that does not exist. */
function NotFoundTile() {
  return (
    <Tile tone="dark" label="Parceiros" className="mt-6 md:mt-0">
      <BodyState role="alert" icon={<DiaryIcon name="alert" />} title="Esta seção não existe ou você não tem acesso a ela.">
        <Link to={parceirosPaths.home} className="font-semibold text-success-green underline-offset-4 hover:underline">
          Ir para Parceiros
        </Link>
      </BodyState>
    </Tile>
  );
}

function PartnerList({
  section,
  sections,
}: {
  /** The section listed, or `undefined` for the search across every section. */
  readonly section: OverviewSection | undefined;
  readonly sections: readonly OverviewSection[];
}) {
  const [params] = useSearchParams();
  const listTitleId = useId();
  const [search, setSearch] = useState(params.get('q') ?? '');
  const q = searchWords(useDebouncedSearch(search));
  const listRef = useRef<HTMLUListElement>(null);
  const endRef = useRef<HTMLLIElement>(null);
  const sectionId: PartnerSectionId | null = section?.id ?? null;
  const list = usePartnerList({ section: sectionId, q });
  const partners = listedPartners(list.data);
  const name = section?.name ?? searchTitle;

  useReachEdge(
    endRef,
    () => {
      if (!list.isFetchingNextPage) {
        void list.fetchNextPage();
      }
    },
    { enabled: list.hasNextPage, root: listRef, generation: list.data?.pages.length ?? 0 },
  );

  return (
    <div className="mt-6 flex flex-col gap-2.5 md:mt-0 md:grid md:min-h-0 md:flex-1 md:grid-cols-12 md:grid-rows-[auto_minmax(0,1fr)]">
      <Tile tone="green" label="Seção" className="md:col-span-12 md:flex-row md:flex-wrap md:items-center md:gap-4 md:py-3.5">
        <div className="flex min-w-0 flex-col">
          <Link to={parceirosPaths.home} className="w-fit text-sm font-semibold underline-offset-4 hover:underline">
            ‹ Parceiros
          </Link>
          <span aria-hidden="true" className="text-card-title font-bold wrap-break-word">
            {name}
          </span>
          {section !== undefined && <span className="text-sm text-off-white/85">{sectionCount(section.id, section.partnerCount)}</span>}
        </div>
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2 md:justify-end">
          <PartnerSearchForm
            value={search}
            onChange={setSearch}
            placeholder={section === undefined ? 'Buscar loja ou criador' : `Buscar em ${section.name}`}
          />
        </div>
      </Tile>
      <Tile tone="deep-green" labelledBy={listTitleId} className="md:col-span-8 md:min-h-0">
        <h2 id={listTitleId} className="sr-only">
          {section === undefined ? 'Resultados da busca' : `Parceiros de ${section.name}`}
        </h2>
        {list.isPending ? (
          <div role="status" className="flex flex-col gap-2">
            <span className="sr-only">Carregando parceiros…</span>
            <TilePlaceholder className="h-14" />
            <TilePlaceholder className="h-14" />
            <TilePlaceholder className="h-14" />
          </div>
        ) : list.isError ? (
          isPartnerRefusal(list.error, 'notFound') ? (
            <BodyState role="alert" icon={<DiaryIcon name="alert" />} title={partnerFailureTexts.notFound} />
          ) : (
            <BodyState role="alert" icon={<DiaryIcon name="alert" />} title="Não foi possível carregar os parceiros." hint="Tente de novo em alguns segundos.">
              <RetryButton
                onRetry={() => {
                  void list.refetch();
                }}
              />
            </BodyState>
          )
        ) : partners.length === 0 ? (
          q !== '' ? (
            <BodyState
              role="status"
              icon={<DiaryIcon name="search" />}
              title={`Nenhum parceiro encontrado para «${q}».`}
              hint="Tente outras palavras: um nome, um produto ou uma etiqueta."
            />
          ) : (
            <BodyState role="status" icon={<DiaryIcon name="leaf" />} title="Nenhum parceiro aqui ainda." hint="Os parceiros aparecem aqui assim que a moderação aprova o espaço deles." />
          )
        ) : (
          <ul ref={listRef} aria-label={section === undefined ? 'Resultados da busca' : `Parceiros de ${section.name}`} className="flex min-h-0 flex-col gap-1.5 md:scroll-inside">
            {partners.map((partner) => (
              <li key={partner.id}>
                <PartnerRow partner={partner} />
              </li>
            ))}
            <li ref={endRef} role="status" className="min-h-1 text-center text-sm text-green-gray">
              {list.isFetchingNextPage ? 'Carregando mais parceiros…' : ''}
            </li>
          </ul>
        )}
      </Tile>
      <SectionsTile current={section?.id} sections={sections} />
    </div>
  );
}

/** The way to the other sections, the search and the coupons. */
export function SectionsTile({
  current,
  sections,
  coupons = false,
}: {
  readonly current: PartnerSectionId | undefined;
  readonly sections: readonly OverviewSection[];
  /** On the coupons page, where «Cupons» is the current one. */
  readonly coupons?: boolean;
}) {
  const titleId = useId();
  const linkClasses = (selected: boolean) =>
    `flex min-h-11 items-center justify-between gap-2 rounded-[1.375rem] border border-transparent px-4 py-2.5 font-semibold -outline-offset-2 forced-colors:aria-[current=page]:border-[Highlight] ${selected ? 'bg-off-white/14' : 'bg-plant-black/28 hover:bg-plant-black/44'}`;

  return (
    <Tile tone="dark" labelledBy={titleId} className="md:col-span-4 md:min-h-0">
      <h2 id={titleId} className="text-card-title font-bold">
        Seções
      </h2>
      <nav aria-labelledby={titleId} className="md:min-h-0 md:scroll-inside">
        <ul className="flex flex-col gap-1.5">
          {sections.map((item) => (
            <li key={item.id}>
              <Link to={parceirosPaths.section(item.id)} aria-current={item.id === current ? 'page' : undefined} className={linkClasses(item.id === current)}>
                <span className="wrap-break-word">{item.name}</span>
                <span className="text-sm font-normal text-off-white/80">{sectionCount(item.id, item.partnerCount)}</span>
              </Link>
            </li>
          ))}
          <li>
            <Link to={parceirosPaths.coupons} aria-current={coupons ? 'page' : undefined} className={linkClasses(coupons)}>
              Cupons
            </Link>
          </li>
        </ul>
      </nav>
    </Tile>
  );
}
