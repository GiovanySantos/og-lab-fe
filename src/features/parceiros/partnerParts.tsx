import { type ReactNode, useId } from 'react';
import { Link } from 'react-router';

import { Button } from '../../components/Button';
import { fieldFillClasses } from '../../components/fieldErrorClasses';
import { useToast } from '../../components/toastContext';
import { formatDiaryInstant } from '../diarios/api/diaryDates';
import { DiaryIcon } from '../diarios/diaryIcons';
import type { BestCoupon, PartnerCoupon, PartnerSummary } from './api/partnersContract';
import { couponValidity, partnerInitials } from './partnerText';
import { parceirosPaths } from './parceirosPaths';


/**
 * A partner's image. v1 has no image storage, so the contract always sends `null` and this draws
 * the initials in a round placeholder; when storage exists, the URL takes its place here alone.
 */
export function PartnerImage({
  name,
  imageUrl,
  size = 'md',
  tone = 'light',
}: {
  readonly name: string;
  readonly imageUrl: string | null;
  /** `sm` 40 px in a list row, `md` 56 px on a card, `lg` 72 px on the partner's page. */
  readonly size?: 'sm' | 'md' | 'lg';
  /** `dark` on the gold tile, `light` on the greens. */
  readonly tone?: 'light' | 'dark';
}) {
  const sizeClasses = { sm: 'size-10 text-sm', md: 'size-14 text-xl', lg: 'size-18 text-2xl' }[size];

  if (imageUrl !== null) {
    return <img src={imageUrl} alt="" className={`flex-none rounded-full object-cover ${sizeClasses}`} />;
  }
  return (
    <span
      aria-hidden="true"
      className={`flex flex-none items-center justify-center rounded-full border border-transparent font-bold ${sizeClasses} ${tone === 'dark' ? 'bg-tile-dark text-off-white' : 'bg-plant-black/40 text-off-white'}`}
    >
      {partnerInitials(name)}
    </span>
  );
}

/**
 * A product's photo. Always `null` in v1: a square placeholder named as provisional; when storage
 * exists, the URL takes its place here alone.
 */
export function ProductPhoto({ name, photoUrl }: { readonly name: string; readonly photoUrl: string | null }) {
  if (photoUrl !== null) {
    return <img src={photoUrl} alt={name} className="aspect-square w-full rounded-[1.125rem] object-cover" />;
  }
  return (
    <div
      role="img"
      aria-label={`Foto de ${name} (provisória)`}
      className="flex aspect-square w-full flex-col items-center justify-center gap-1 rounded-[1.125rem] border border-transparent bg-tile-deep-green text-off-white/75"
    >
      <svg aria-hidden="true" focusable="false" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="5" width="18" height="14" rx="2" />
        <path d="m3 16 5-5 4 4 3-3 6 6" />
        <path d="M15.5 9.5h.01" />
      </svg>
      <span className="text-xs">Foto</span>
    </div>
  );
}

/** «10% · OGLAB10»: a best coupon beside a partner in a list. */
export function BestCouponMark({ coupon }: { readonly coupon: BestCoupon }) {
  return (
    <span className="inline-flex flex-none items-center gap-1.5 text-[0.8125rem] font-bold text-og-gold">
      <span className="sr-only">Cupom de </span>
      {coupon.percent}% · {coupon.code}
    </span>
  );
}

/**
 * A partner in a list, the whole row a link: the image, the name, the headline and the best
 * coupon; a creator's room shows its newest message and when it came instead of the headline.
 */
export function PartnerRow({ partner }: { readonly partner: PartnerSummary }) {
  const last = partner.lastMessage;

  return (
    <Link
      to={parceirosPaths.partner(partner.id)}
      className="flex min-h-14 items-center gap-3 rounded-[1.375rem] border border-transparent bg-plant-black/28 px-3 py-2 -outline-offset-2 hover:bg-plant-black/44"
    >
      <PartnerImage name={partner.name} imageUrl={partner.imageUrl} size="sm" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-[0.9375rem] font-semibold wrap-break-word">{partner.name}</span>
        {last?.text === '' ? (
          // The room's newest message is only a photo: its text is empty (creator rooms v1, readings chosen 9).
          <span className="inline-flex items-center gap-1 text-[0.8125rem] text-off-white/80">
            <DiaryIcon name="image" size={16} />
            Foto
          </span>
        ) : (
          <span className="truncate text-[0.8125rem] text-off-white/80">{last === null ? partner.headline : last.text}</span>
        )}
      </span>
      {last !== null && (
        <span className="shrink-0 text-xs text-off-white/70">
          <span className="sr-only">Última mensagem em </span>
          {formatDiaryInstant(last.createdAt)}
        </span>
      )}
      {partner.bestCoupon !== null && <BestCouponMark coupon={partner.bestCoupon} />}
    </Link>
  );
}

/** «Copiar»: the code goes to the clipboard and a toast says so, or says to copy it by hand. */
export function CopyCouponButton({
  code,
  variant = 'icon',
}: {
  readonly code: string;
  /** `icon`: a 40 px round button in a list; `label`: «Copiar» beside the code on a ticket. */
  readonly variant?: 'icon' | 'label';
}) {
  const showToast = useToast();
  const copy = () => {
    const written = 'clipboard' in navigator ? navigator.clipboard.writeText(code) : Promise.reject(new Error('No clipboard'));
    written.then(
      () => {
        showToast(`Cupom ${code} copiado.`);
      },
      () => {
        showToast('Não foi possível copiar. Selecione o código e copie.');
      },
    );
  };

  return variant === 'icon' ? (
    <button
      type="button"
      aria-label={`Copiar cupom ${code}`}
      title="Copiar"
      onClick={copy}
      className="flex size-11 flex-none cursor-pointer items-center justify-center rounded-full border border-transparent bg-off-white/12 hover:bg-off-white/20"
    >
      <CopyIcon />
    </button>
  ) : (
    <button
      type="button"
      aria-label={`Copiar cupom ${code}`}
      onClick={copy}
      className="inline-flex min-h-11 flex-none cursor-pointer items-center gap-1.5 rounded-[1.375rem] border border-transparent bg-tile-dark px-3.5 text-sm font-semibold text-off-white hover:bg-tile-dark/85"
    >
      <CopyIcon />
      Copiar
    </button>
  );
}

function CopyIcon() {
  return (
    <svg aria-hidden="true" focusable="false" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="8" y="8" width="12" height="12" rx="2" />
      <path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3" />
    </svg>
  );
}


/** A coupon of a list: the percentage, the partner (a link), the code, what it covers, and «Copiar». */
export function CouponRow({
  coupon,
  partner,
}: {
  readonly coupon: PartnerCoupon;
  readonly partner: { readonly id: string; readonly name: string };
}) {
  return (
    <div className="flex min-h-14 items-center gap-3 rounded-[1.375rem] border border-transparent bg-plant-black/28 py-1.5 pr-1.5 pl-3">
      <span className="w-14 flex-none text-[1.375rem] font-bold text-og-gold">{coupon.percent}%</span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <Link to={parceirosPaths.partner(partner.id)} className="w-fit text-[0.9375rem] font-semibold wrap-break-word underline-offset-4 hover:underline">
          {partner.name}
        </Link>
        <code className="font-mono text-[0.8125rem] font-bold tracking-wider wrap-anywhere">{coupon.code}</code>
      </span>
      <CopyCouponButton code={coupon.code} />
    </div>
  );
}

/** A coupon on the partner's page, as a ticket: the percentage, what it covers, the code, «Copiar» and its last day. */
export function CouponTicket({ coupon }: { readonly coupon: PartnerCoupon }) {
  return (
    <div className="flex items-stretch overflow-hidden rounded-[1.375rem] border border-transparent bg-off-white text-tile-dark">
      <span className="flex w-20 flex-none items-center justify-center border-r-2 border-dashed border-tile-dark/30 text-[1.75rem] font-bold">
        {coupon.percent}%
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1.5 px-3 py-2.5">
        <span className="text-sm font-bold wrap-break-word">{coupon.scope}</span>
        <span className="flex flex-wrap items-center gap-2">
          <code className="rounded-[0.625rem] border-[1.5px] border-dashed border-tile-dark/50 px-2.5 py-1 font-mono text-[0.9375rem] font-bold tracking-wider wrap-anywhere">
            {coupon.code}
          </code>
          <CopyCouponButton code={coupon.code} variant="label" />
        </span>
        <span className="text-xs text-tile-dark/80">{couponValidity(coupon.validUntil)}</span>
      </span>
    </div>
  );
}



/** A tile's way on, at its foot: «Ver todos ›». */
export function TileMore({ to, children, className = '' }: { readonly to: string; readonly children: ReactNode; readonly className?: string }) {
  return (
    <Link to={to} className={`mt-auto inline-flex min-h-11 w-fit items-center text-sm font-semibold underline-offset-4 hover:underline ${className}`}>
      {children}
    </Link>
  );
}

/** The search of Parceiros: a filled pill with the magnifier, named by a hidden label, submitted by Enter. */
export function PartnerSearchForm({
  value,
  onChange,
  onSubmit,
  placeholder = 'Buscar loja ou criador',
}: {
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly onSubmit?: (() => void) | undefined;
  readonly placeholder?: string;
}) {
  const searchId = useId();

  return (
    <form
      role="search"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit?.();
      }}
      className="relative min-w-0 flex-[1_1_13.75rem]"
    >
      <label htmlFor={searchId} className="sr-only">
        Buscar parceiros
      </label>
      <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-plant-black">
        <DiaryIcon name="search" />
      </span>
      <input
        id={searchId}
        type="search"
        value={value}
        placeholder={placeholder}
        autoComplete="off"
        enterKeyHint="search"
        onChange={(event) => {
          onChange(event.currentTarget.value);
        }}
        className={`h-11 w-full min-w-0 rounded-[1.375rem] pr-4 pl-11 ${fieldFillClasses}`}
      />
    </form>
  );
}

/** «Tentar novamente» for a reading that failed. */
export function RetryButton({ onRetry }: { readonly onRetry: () => void }) {
  return (
    <Button variant="secondary" onClick={onRetry}>
      Tentar novamente
    </Button>
  );
}
