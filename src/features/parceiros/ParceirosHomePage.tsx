import { useId, useState } from 'react';
import { Link, useNavigate } from 'react-router';

import { ButtonLink } from '../../components/ButtonLink';
import { PageTitle } from '../../components/PageTitle';
import { Tile, TilePlaceholder, type TileTone } from '../../components/Tile';
import { mayAct, useMyAccess } from '../access/accessApi';
import { BodyState } from '../diarios/diaryParts';
import { DiaryIcon } from '../diarios/diaryIcons';
import { useMySpaces } from './api/partnerOwnerApi';
import { searchWords, usePartnersOverview } from './api/partnersApi';
import type { CouponListing, MySpaces, OverviewSection, PartnerSectionId, PartnerSummary } from './api/partnersContract';
import {
  CouponRow,
  PartnerImage,
  PartnerRow,
  PartnerSearchForm,
  RetryButton,
  TileMore,
} from './partnerParts';
import { couponCount, sectionCount } from './partnerText';
import { shortcutClasses } from './NewSpacePage';
import { parceirosPaths } from './parceirosPaths';
import { sectionProfiles, spaceOfferIn } from './sectionProfiles';

/** Where each section's tile sits from `md` (canvas `ParceirosC1`), and its fill. */
const sectionTiles: Readonly<Record<PartnerSectionId, { readonly tone: TileTone; readonly place: string }>> = {
  oficiais: { tone: 'gold', place: 'md:col-span-8 md:col-start-1 md:row-start-1' },
  empreendedores: { tone: 'dark', place: 'md:col-span-4 md:col-start-9 md:row-span-2 md:row-start-1' },
  criadores: { tone: 'green', place: 'md:col-span-4 md:col-start-1 md:row-start-2' },
};

const emptySection = 'Nenhum parceiro nesta seção ainda.';

/**
 * Parceiros (canvas `ParceirosC1`, `ParceirosC1Celular`): «Parceiros OG Lab» on gold with its
 * first two partners as cards a little larger and the search; «Empreendedores» as a list down the
 * right; «Criadores de conteúdo» and «Cupons» side by side under it. From `md` the mosaic fills the
 * window with no page scroll and each list scrolls inside its tile; on a phone the tiles stack.
 * Each section's tile offers its own «Criar meu espaço de …» to whoever holds that section's
 * function, or «Meu espaço: nome» where they keep one (docs/decisions.md, 2026-12-18, «A space per
 * section, by function»); «Moderação» sits above the mosaic for moderators. The tiles stay loading
 * until those readings settle too, so nothing pushes the mosaic once it shows.
 */
export function ParceirosHomePage() {
  const overview = usePartnersOverview();
  const mine = useMySpaces();
  const access = useMyAccess();
  const settled = !mine.isPending && !access.isPending;
  const data = settled ? overview.data : undefined;
  const sections = data?.sections;

  return (
    <>
      <title>Parceiros · OGLAB</title>
      <PageTitle className="sr-only">Parceiros</PageTitle>
      {settled && access.data !== undefined && mayAct(access.data, 'parceiros', 'moderate') && (
        <nav aria-label="Moderação" className="mt-6 flex flex-wrap gap-2 md:mt-0 md:mb-2.5">
          <Link to={parceirosPaths.moderation} className={shortcutClasses}>
            Moderação
          </Link>
        </nav>
      )}
      {overview.isError ? (
        <Tile tone="dark" label="Parceiros" className="mt-6 md:mt-0">
          <BodyState
            role="alert"
            icon={<DiaryIcon name="alert" />}
            title="Não foi possível carregar os parceiros."
            hint="Tente de novo em alguns segundos."
          >
            <RetryButton
              onRetry={() => {
                void overview.refetch();
              }}
            />
          </BodyState>
        </Tile>
      ) : sections !== undefined && sections.length === 0 ? (
        <Tile tone="dark" label="Parceiros" className="mt-6 md:mt-0">
          <BodyState
            role="status"
            icon={<DiaryIcon name="leaf" />}
            title="Nenhuma seção de Parceiros aberta para a sua conta."
            hint="As seções aparecem aqui quando o seu nível der acesso a elas."
          />
        </Tile>
      ) : (
        <div className="mt-6 flex flex-col gap-2.5 md:mt-0 md:grid md:min-h-0 md:flex-1 md:grid-cols-12 md:grid-rows-[minmax(0,19.5rem)_minmax(0,1fr)]">
          {sections === undefined ? (
            <>
              <LoadingTile tone="gold" title="Parceiros OG Lab" place={sectionTiles.oficiais.place} />
              <LoadingTile tone="dark" title="Empreendedores" place={sectionTiles.empreendedores.place} />
              <LoadingTile tone="green" title="Criadores de conteúdo" place={sectionTiles.criadores.place} />
            </>
          ) : (
            sections.map((section) =>
              section.id === 'oficiais' ? (
                <OfficialTile key={section.id} section={section} mine={mine.data} />
              ) : (
                <SectionTile key={section.id} section={section} mine={mine.data} />
              ),
            )
          )}
          {data === undefined ? (
            <LoadingTile tone="deep-green" title="Cupons" place="md:col-span-4 md:col-start-5 md:row-start-2" />
          ) : (
            <CouponsTile coupons={data.coupons} count={data.couponCount} />
          )}
        </div>
      )}
    </>
  );
}

/** A tile with its title while the overview loads: still bars, no shimmer, a status for screen readers. */
function LoadingTile({ tone, title, place }: { readonly tone: TileTone; readonly title: string; readonly place: string }) {
  return (
    <Tile tone={tone} label={title} className={`md:min-h-0 ${place}`}>
      <h2 className="text-card-title font-bold">{title}</h2>
      <div role="status" className="flex flex-col gap-2">
        <span className="sr-only">Carregando…</span>
        <TilePlaceholder className="h-14" />
        <TilePlaceholder className="h-14" />
      </div>
    </Tile>
  );
}

/** «Parceiros OG Lab»: the search and the first two partners as cards, with their best coupon. */
function OfficialTile({ section, mine }: { readonly section: OverviewSection; readonly mine: MySpaces | undefined }) {
  const navigate = useNavigate();
  const titleId = useId();
  const [search, setSearch] = useState('');
  const cards = section.partners.slice(0, 2);

  return (
    <Tile tone="gold" labelledBy={titleId} className={`md:min-h-0 ${sectionTiles.oficiais.place}`}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex min-w-0 flex-[1_1_14rem] flex-col">
          <h2 id={titleId} className="text-[1.75rem] leading-tight font-bold wrap-break-word">
            {section.name}
          </h2>
          <p className="text-sm">As marcas que apoiam a comunidade.</p>
        </div>
        <PartnerSearchForm
          value={search}
          onChange={setSearch}
          onSubmit={() => {
            const words = searchWords(search);
            if (words !== '') {
              void navigate(parceirosPaths.search(words));
            }
          }}
        />
      </div>
      {cards.length === 0 ? (
        <p role="status" className="flex flex-1 items-center justify-center py-4 font-semibold">
          {emptySection}
        </p>
      ) : (
        <ul className="grid min-h-0 flex-1 grid-cols-1 gap-2.5 sm:grid-cols-2">
          {cards.map((partner) => (
            <li key={partner.id} className="flex">
              <OfficialCard partner={partner} />
            </li>
          ))}
        </ul>
      )}
      <div className="mt-auto flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <TileMore to={parceirosPaths.section(section.id)}>Ver todos · {sectionCount(section.id, section.partnerCount)} ›</TileMore>
        <SpaceOfferLink section={section.id} mine={mine} onGold />
      </div>
    </Tile>
  );
}

/** A card of «Parceiros OG Lab», the whole card a link: image, name, headline, best coupon. */
function OfficialCard({ partner }: { readonly partner: PartnerSummary }) {
  return (
    <Link
      to={parceirosPaths.partner(partner.id)}
      className="flex min-h-32 flex-1 flex-col justify-between gap-2.5 rounded-[1.75rem] border border-transparent bg-tile-dark/14 p-4 -outline-offset-2 hover:bg-tile-dark/22"
    >
      <span className="flex items-center gap-3.5">
        <PartnerImage name={partner.name} imageUrl={partner.imageUrl} tone="dark" />
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="text-xl font-bold wrap-break-word">{partner.name}</span>
          <span className="text-sm text-tile-dark/85">{partner.headline}</span>
        </span>
      </span>
      {partner.bestCoupon !== null && (
        <span className="flex flex-wrap items-center gap-2.5">
          <span className="sr-only">Cupom de </span>
          <span className="text-[1.625rem] font-bold">{partner.bestCoupon.percent}%</span>
          <code className="rounded-[0.625rem] border-[1.5px] border-dashed border-tile-dark/50 px-2.5 py-1 font-mono text-[0.9375rem] font-bold tracking-wider">
            {partner.bestCoupon.code}
          </code>
        </span>
      )}
    </Link>
  );
}

/** «Empreendedores» or «Criadores de conteúdo»: the count and the newest partners as a list. */
function SectionTile({ section, mine }: { readonly section: OverviewSection; readonly mine: MySpaces | undefined }) {
  const titleId = useId();
  const tile = sectionTiles[section.id];

  return (
    <Tile tone={tile.tone} labelledBy={titleId} className={`md:min-h-0 ${tile.place}`}>
      <div className="flex flex-wrap items-baseline gap-x-2.5">
        <h2 id={titleId} className="text-card-title font-bold wrap-break-word">
          {section.name}
        </h2>
        <span className="text-sm text-off-white/80">{sectionCount(section.id, section.partnerCount)}</span>
      </div>
      {section.partners.length === 0 ? (
        <p role="status" className="flex flex-1 items-center justify-center py-4 text-center font-semibold">
          {emptySection}
        </p>
      ) : (
        <ul className="flex min-h-0 flex-col gap-1.5 md:scroll-inside">
          {section.partners.map((partner) => (
            <li key={partner.id}>
              <PartnerRow partner={partner} />
            </li>
          ))}
        </ul>
      )}
      <TileMore to={parceirosPaths.section(section.id)}>{section.id === 'empreendedores' ? 'Ver todas ›' : 'Ver todos ›'}</TileMore>
      <SpaceOfferLink section={section.id} mine={mine} />
    </Tile>
  );
}

/**
 * A section's own way in for its owners: «Meu espaço: nome» where the reader keeps a space there,
 * «Criar meu espaço de …» where their function lets them create one, nothing otherwise. A reader
 * who holds all three functions sees one on each tile; an unreadable «meus espaços» shows none.
 */
function SpaceOfferLink({
  section,
  mine,
  onGold = false,
}: {
  readonly section: PartnerSectionId;
  readonly mine: MySpaces | undefined;
  readonly onGold?: boolean;
}) {
  const offer = mine === undefined ? null : spaceOfferIn(mine, section);

  if (offer === null) {
    return null;
  }
  const variant = onGold ? 'on-gold' : 'secondary';

  return offer.kind === 'open' ? (
    <ButtonLink to={parceirosPaths.mySpace(offer.id)} variant={variant} className="max-w-full gap-2">
      <DiaryIcon name="pen" />
      <span className="truncate">Meu espaço: {offer.name}</span>
    </ButtonLink>
  ) : (
    <ButtonLink to={parceirosPaths.newSpace(section)} variant={variant} className="max-w-full gap-2">
      <DiaryIcon name="plus" />
      Criar meu espaço de {sectionProfiles[section].noun}
    </ButtonLink>
  );
}

/** «Cupons nas lojas parceiras»: the best coupons, each with its code, its partner and «Copiar». */
function CouponsTile({ coupons, count }: { readonly coupons: readonly CouponListing[]; readonly count: number }) {
  const titleId = useId();

  return (
    <Tile tone="deep-green" labelledBy={titleId} className="md:col-span-4 md:col-start-5 md:row-start-2 md:min-h-0">
      <div className="flex flex-wrap items-baseline gap-x-2.5">
        <h2 id={titleId} className="text-card-title font-bold">
          Cupons
        </h2>
        <span className="text-sm text-off-white/80">nas lojas parceiras</span>
      </div>
      {coupons.length === 0 ? (
        <p role="status" className="flex flex-1 items-center justify-center py-4 text-center font-semibold">
          Nenhum cupom ativo agora.
        </p>
      ) : (
        <ul className="flex min-h-0 flex-col gap-1.5 md:scroll-inside">
          {coupons.map((coupon) => (
            <li key={coupon.id}>
              <CouponRow coupon={coupon} partner={coupon.partner} />
            </li>
          ))}
        </ul>
      )}
      {count > 0 && <TileMore to={parceirosPaths.coupons}>Ver {couponCount(count)} ›</TileMore>}
    </Tile>
  );
}

