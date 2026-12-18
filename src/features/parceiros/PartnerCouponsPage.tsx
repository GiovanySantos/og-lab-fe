import { useId, useRef, useState } from 'react';
import { Link } from 'react-router';

import { PageTitle } from '../../components/PageTitle';
import { Tile, TilePlaceholder } from '../../components/Tile';
import { useReachEdge } from '../../lib/useReachEdge';
import { BodyState } from '../diarios/diaryParts';
import { DiaryIcon } from '../diarios/diaryIcons';
import { listedCoupons, usePartnerCoupons, usePartnersOverview } from './api/partnersApi';
import type { PartnerSectionId } from './api/partnersContract';
import { CouponRow, RetryButton } from './partnerParts';
import { couponValidity } from './partnerText';
import { SectionsTile } from './PartnerListPage';
import { parceirosPaths } from './parceirosPaths';

/**
 * «Cupons» (`/parceiros/cupons`): every unexpired coupon of the partners the reader views, the
 * highest first, with its code to copy; «Todas» or one section; the next page loads as the end
 * comes into view.
 */
export function PartnerCouponsPage() {
  const overview = usePartnersOverview();
  const sections = overview.data?.sections ?? [];
  const [section, setSection] = useState<PartnerSectionId | null>(null);
  const titleId = useId();
  const listRef = useRef<HTMLUListElement>(null);
  const endRef = useRef<HTMLLIElement>(null);
  const list = usePartnerCoupons(section);
  const coupons = listedCoupons(list.data);
  const filters: readonly { readonly id: PartnerSectionId | null; readonly name: string }[] = [{ id: null, name: 'Todas' }, ...sections];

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
    <>
      <title>Cupons · Parceiros · OGLAB</title>
      <PageTitle className="sr-only">Cupons</PageTitle>
      <div className="mt-6 flex flex-col gap-2.5 md:mt-0 md:grid md:min-h-0 md:flex-1 md:grid-cols-12 md:grid-rows-[auto_minmax(0,1fr)]">
        <Tile tone="green" label="Cupons nas lojas parceiras" className="md:col-span-12 md:flex-row md:flex-wrap md:items-center md:gap-4 md:py-3.5">
          <div className="flex min-w-0 flex-col">
            <Link to={parceirosPaths.home} className="w-fit text-sm font-semibold underline-offset-4 hover:underline">
              ‹ Parceiros
            </Link>
            <span aria-hidden="true" className="text-card-title font-bold">
              Cupons
            </span>
            <span className="text-sm text-off-white/85">Copie o código e cole no carrinho do site do parceiro.</span>
          </div>
          {sections.length > 1 && (
            <div role="group" aria-label="Seção" className="flex flex-wrap gap-1.5 md:ml-auto">
              {filters.map((item) => (
                <button
                  key={item.id ?? 'todas'}
                  type="button"
                  aria-pressed={item.id === section}
                  onClick={() => {
                    setSection(item.id);
                  }}
                  className={`inline-flex min-h-11 cursor-pointer items-center rounded-[1.375rem] border border-transparent px-4 text-sm ${item.id === section ? 'bg-off-white font-semibold text-plant-black' : 'bg-plant-black/28 hover:bg-plant-black/44'} forced-colors:aria-pressed:border-[Highlight]`}
                >
                  {item.name}
                </button>
              ))}
            </div>
          )}
        </Tile>
        <Tile tone="deep-green" labelledBy={titleId} className="md:col-span-8 md:min-h-0">
          <h2 id={titleId} className="sr-only">
            Cupons
          </h2>
          {list.isPending ? (
            <div role="status" className="flex flex-col gap-2">
              <span className="sr-only">Carregando cupons…</span>
              <TilePlaceholder className="h-14" />
              <TilePlaceholder className="h-14" />
              <TilePlaceholder className="h-14" />
            </div>
          ) : list.isError ? (
            <BodyState role="alert" icon={<DiaryIcon name="alert" />} title="Não foi possível carregar os cupons." hint="Tente de novo em alguns segundos.">
              <RetryButton
                onRetry={() => {
                  void list.refetch();
                }}
              />
            </BodyState>
          ) : coupons.length === 0 ? (
            <BodyState role="status" icon={<DiaryIcon name="leaf" />} title="Nenhum cupom ativo agora." hint="Os cupons aparecem aqui assim que a moderação aprova." />
          ) : (
            <ul ref={listRef} aria-label="Cupons" className="flex min-h-0 flex-col gap-1.5 md:scroll-inside">
              {coupons.map((coupon) => (
                <li key={coupon.id} className="flex flex-col gap-1">
                  <CouponRow coupon={coupon} partner={coupon.partner} />
                  <span className="px-3 text-[0.8125rem] text-off-white/80">
                    {coupon.scope} · {couponValidity(coupon.validUntil)}
                  </span>
                </li>
              ))}
              <li ref={endRef} role="status" className="min-h-1 text-center text-sm text-green-gray">
                {list.isFetchingNextPage ? 'Carregando mais cupons…' : ''}
              </li>
            </ul>
          )}
        </Tile>
        <SectionsTile current={undefined} sections={sections} coupons />
      </div>
    </>
  );
}
