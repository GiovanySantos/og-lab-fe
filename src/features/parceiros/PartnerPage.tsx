import { type RefObject, useId, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';

import { PageTitle } from '../../components/PageTitle';
import { Tile, TilePlaceholder } from '../../components/Tile';
import { HttpError } from '../../lib/http';
import { BodyState } from '../diarios/diaryParts';
import { DiaryIcon } from '../diarios/diaryIcons';
import { usePartner } from './api/partnersApi';
import { type Partner, isPartnerRefusal, partnerFailureTexts } from './api/partnersContract';
import { CouponTicket, PartnerImage, RetryButton } from './partnerParts';
import { PartnerReportDialog } from './PartnerReportDialog';
import { parceirosPaths } from './parceirosPaths';
import { ProductCarousel } from './ProductCarousel';
import { RoomComposer } from './room/RoomComposer';
import { RoomFeed } from './room/RoomFeed';

/**
 * A partner's page (canvas `ParceiroP1`, `ParceiroP1Celular`): the profile card on gold across
 * the top, with the links and, in its bottom-right corner, «Reportar um problema com o parceiro»;
 * under it the coupons and the showcase. From `md` it fills the window with no page scroll; on a
 * phone the tiles stack.
 */
export function PartnerPage() {
  const { id = '' } = useParams();
  const partner = usePartner(id);
  const name = partner.data?.name;

  return (
    <>
      <title>{name === undefined ? 'Parceiros · OGLAB' : `${name} · Parceiros · OGLAB`}</title>
      <PageTitle className="sr-only" focusPath={id}>
        {name ?? 'Parceiro'}
      </PageTitle>
      {partner.isPending ? (
        <div role="status" className="mt-6 flex flex-col gap-2.5 md:mt-0">
          <span className="sr-only">Carregando parceiro…</span>
          <TilePlaceholder className="h-48" />
          <TilePlaceholder className="h-72" />
        </div>
      ) : partner.isError ? (
        <Tile tone="dark" label="Parceiro" className="mt-6 md:mt-0">
          {isPartnerRefusal(partner.error, 'notFound') || (partner.error instanceof HttpError && partner.error.status === 400) ? (
            <BodyState role="alert" icon={<DiaryIcon name="alert" />} title={partnerFailureTexts.notFound}>
              <Link to={parceirosPaths.home} className="font-semibold text-success-green underline-offset-4 hover:underline">
                Ir para Parceiros
              </Link>
            </BodyState>
          ) : (
            <BodyState role="alert" icon={<DiaryIcon name="alert" />} title="Não foi possível carregar o parceiro." hint="Tente de novo em alguns segundos.">
              <RetryButton
                onRetry={() => {
                  void partner.refetch();
                }}
              />
            </BodyState>
          )}
        </Tile>
      ) : (
        partner.data.section.id === 'criadores' ? (
          <CreatorRoom key={partner.data.id} partner={partner.data} />
        ) : (
          <LoadedPartner key={partner.data.id} partner={partner.data} />
        )
      )}
    </>
  );
}

/** «Parceiro OG Lab · Porto Alegre, RS · entrega em Todo o Brasil». */
function profileLine(partner: Partner): string {
  return [
    partner.section.name,
    partner.location,
    partner.delivery === '' ? '' : `entrega em ${partner.delivery}`,
  ]
    .filter((part) => part !== '')
    .join(' · ');
}

function LoadedPartner({ partner }: { readonly partner: Partner }) {
  const couponsTitleId = useId();
  const showcaseTitleId = useId();
  const reportRef = useRef<HTMLButtonElement>(null);
  const [reporting, setReporting] = useState(false);

  return (
    <div className="mt-6 flex flex-col gap-2.5 md:mt-0 md:grid md:min-h-0 md:flex-1 md:grid-cols-12 md:grid-rows-[minmax(0,auto)_minmax(0,1fr)]">
      <Tile tone="gold" label={partner.name} className="md:col-span-12 md:min-h-0">
        <Link to={parceirosPaths.home} className="w-fit text-sm font-semibold underline-offset-4 hover:underline">
          ‹ Parceiros
        </Link>
        <div className="flex min-h-0 flex-col gap-4 sm:flex-row sm:items-start md:scroll-inside">
          <PartnerImage name={partner.name} imageUrl={partner.imageUrl} size="lg" tone="dark" />
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <p className="text-xs font-bold tracking-wide uppercase">{profileLine(partner)}</p>
            <p aria-hidden="true" className="text-[1.75rem] leading-tight font-bold wrap-break-word">
              {partner.name}
            </p>
            <Description text={partner.description} />
            {partner.tags.length > 0 && (
              <ul aria-label="Etiquetas" className="flex flex-wrap gap-1.5 pt-1">
                {partner.tags.map((tag) => (
                  <li key={tag} className="inline-flex h-8 items-center rounded-2xl border border-transparent bg-tile-dark/14 px-3 text-[0.8125rem] font-semibold">
                    {tag}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
        <div className="mt-auto flex flex-wrap items-end gap-2">
          <PartnerLinks links={partner.links} />
          <PartnerActions
            partner={partner}
            reportRef={reportRef}
            onReport={() => {
              setReporting(true);
            }}
          />
        </div>
      </Tile>
      <Tile tone="dark" labelledBy={couponsTitleId} className="md:col-span-4 md:min-h-0">
        <h2 id={couponsTitleId} className="text-card-title font-bold">
          Cupons
        </h2>
        {partner.coupons.length === 0 ? (
          <p className="flex flex-1 items-center justify-center py-4 text-center font-semibold">Nenhum cupom ativo agora.</p>
        ) : (
          <>
            <ul className="flex min-h-0 flex-col gap-2 md:scroll-inside">
              {partner.coupons.map((coupon) => (
                <li key={coupon.id}>
                  <CouponTicket coupon={coupon} />
                </li>
              ))}
            </ul>
            <p className="text-[0.8125rem] text-off-white/80">Copie e cole no carrinho do site. O desconto é dado por {partner.name}.</p>
          </>
        )}
      </Tile>
      <Tile tone="deep-green" labelledBy={showcaseTitleId} className="md:col-span-8 md:min-h-0">
        <ProductCarousel products={partner.products} titleId={showcaseTitleId} />
      </Tile>
      {reporting && (
        <PartnerReportDialog
          partnerId={partner.id}
          partnerName={partner.name}
          returnFocusRef={reportRef}
          onClose={() => {
            setReporting(false);
          }}
        />
      )}
    </div>
  );
}

/** The space's links, each opening in a new tab. */
function PartnerLinks({ links }: { readonly links: Partner['links'] }) {
  if (links.length === 0) {
    return null;
  }
  return (
    <ul aria-label="Links" className="flex flex-wrap gap-2">
      {links.map((link) => (
        <li key={link.url}>
          <a
            href={link.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center gap-2 rounded-[1.375rem] border border-transparent bg-tile-dark/14 px-4 font-semibold hover:bg-tile-dark/24"
          >
            {link.label}
            <svg aria-hidden="true" focusable="false" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M14 4h6v6" />
              <path d="M20 4l-9 9" />
              <path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
            </svg>
            <span className="sr-only">, abre em nova aba</span>
          </a>
        </li>
      ))}
    </ul>
  );
}

/** «Editar meu espaço», «Ver na moderação» and «Reportar um problema com o parceiro», as the reader may. */
function PartnerActions({
  partner,
  reportRef,
  onReport,
}: {
  readonly partner: Partner;
  readonly reportRef: RefObject<HTMLButtonElement | null>;
  readonly onReport: () => void;
}) {
  return (
    <div className="ml-auto flex flex-wrap items-center justify-end gap-x-3">
      {partner.can.edit && (
        <Link to={parceirosPaths.mySpace(partner.id)} className="inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4">
          Editar meu espaço
        </Link>
      )}
      {partner.can.moderate && (
        <Link to={parceirosPaths.review(partner.id)} className="inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4">
          Ver na moderação
        </Link>
      )}
      {partner.can.report && (
        <button
          ref={reportRef}
          type="button"
          onClick={onReport}
          className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-[1.375rem] border border-transparent px-2 text-sm hover:bg-tile-dark/14"
        >
          <DiaryIcon name="flag" size={16} />
          Reportar um problema com o parceiro
        </button>
      )}
    </div>
  );
}

/** The description with its line breaks kept. */
function Description({ text }: { readonly text: string }) {
  return (
    <p className="max-w-[65ch] text-[0.9375rem]">
      {text.split('\n').map((line, index) => (
        <span key={index}>
          {index > 0 && <br />}
          {line}
        </span>
      ))}
    </p>
  );
}

/**
 * A creator's space is a room (canvas `SalaCriador`, `SalaCriadorCelular`; partners v1, readings
 * chosen 12): the feed and the text box fill the wide tile, where the creator and the members
 * talk; beside it, on gold, the creator's card with the links and the actions. Below `md` the
 * card comes first, short, and the room under it.
 */
function CreatorRoom({ partner }: { readonly partner: Partner }) {
  const roomTitleId = useId();
  const reportRef = useRef<HTMLButtonElement>(null);
  const [reporting, setReporting] = useState(false);
  const creator = partner.name.replace(/^@/, '');

  return (
    <div className="mt-6 flex flex-col gap-2.5 md:mt-0 md:grid md:min-h-0 md:flex-1 md:grid-cols-12 md:grid-rows-[minmax(0,1fr)]">
      <Tile
        tone="dark"
        labelledBy={roomTitleId}
        className="overflow-hidden [--room-chrome:12rem] max-md:order-2 max-md:h-[calc(100dvh-var(--beta-h,0px)-var(--room-chrome))] md:col-span-8 md:min-h-0"
      >
        <div className="flex flex-col gap-1">
          <Link to={parceirosPaths.home} className="inline-flex min-h-11 w-fit items-center text-sm font-semibold text-success-green underline-offset-4 hover:underline">
            ‹ Parceiros
          </Link>
          <h2 id={roomTitleId} className="text-card-title font-bold wrap-anywhere max-md:text-lg">
            Sala de {partner.name}
          </h2>
        </div>
        <RoomFeed roomId={partner.id} />
        <RoomComposer roomId={partner.id} creator={creator} />
      </Tile>
      <Tile tone="gold" label={partner.name} className="max-md:order-1 md:col-span-4 md:min-h-0 md:scroll-inside">
        <div className="flex items-center gap-3">
          <PartnerImage name={partner.name} imageUrl={partner.imageUrl} size="lg" tone="dark" />
          <div className="flex min-w-0 flex-col gap-1">
            <p className="text-xs font-bold tracking-wide uppercase">{profileLine(partner)}</p>
            <p aria-hidden="true" className="text-[1.5rem] leading-tight font-bold wrap-break-word">
              {partner.name}
            </p>
          </div>
        </div>
        <p className="font-semibold">{partner.headline}</p>
        <Description text={partner.description} />
        {partner.tags.length > 0 && (
          <ul aria-label="Etiquetas" className="flex flex-wrap gap-1.5">
            {partner.tags.map((tag) => (
              <li key={tag} className="inline-flex h-8 items-center rounded-2xl border border-transparent bg-tile-dark/14 px-3 text-[0.8125rem] font-semibold">
                {tag}
              </li>
            ))}
          </ul>
        )}
        <div className="mt-auto flex flex-col gap-2">
          <PartnerLinks links={partner.links} />
          <PartnerActions
            partner={partner}
            reportRef={reportRef}
            onReport={() => {
              setReporting(true);
            }}
          />
        </div>
      </Tile>
      {reporting && (
        <PartnerReportDialog
          partnerId={partner.id}
          partnerName={partner.name}
          returnFocusRef={reportRef}
          onClose={() => {
            setReporting(false);
          }}
        />
      )}
    </div>
  );
}
