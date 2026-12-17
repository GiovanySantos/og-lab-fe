import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';

import { useMediaQuery } from '../../lib/useMediaQuery';
import { reducedMotionQuery } from '../live/revealRoom';
import type { PartnerProduct } from './api/partnersContract';
import { ProductPhoto } from './partnerParts';
import { type CarouselRegion, carouselEdges } from './partnerText';



/**
 * The showcase (canvas `ParceiroP1`, owner 2026-12-14): every product, in the owner's order, as a
 * row that scrolls sideways, with a photo placeholder, the name and the description; no price and
 * no «Ver todos». The row is a focusable region, so the arrow keys scroll it, and «Produtos
 * anteriores» and «Próximos produtos» move it by most of its width: smooth, or instant under
 * reduced motion. At an end its button stays focusable and says it is unavailable
 * (`aria-disabled`), so focus never drops to the page.
 */
export function ProductCarousel({ products, titleId }: { readonly products: readonly PartnerProduct[]; readonly titleId: string }) {
  const regionId = useId();
  const regionRef = useRef<HTMLUListElement>(null);
  const reduced = useMediaQuery(reducedMotionQuery, false);
  const [edges, setEdges] = useState({ atStart: true, atEnd: true });

  const measure = useCallback(() => {
    const region = regionRef.current;
    if (region !== null) {
      setEdges(carouselEdges(region));
    }
  }, []);

  useLayoutEffect(measure, [measure, products]);
  useEffect(() => {
    window.addEventListener('resize', measure);
    return () => {
      window.removeEventListener('resize', measure);
    };
  }, [measure]);

  const move = (direction: -1 | 1) => {
    const region: CarouselRegion | null = regionRef.current;
    if (region !== null && !(direction < 0 ? edges.atStart : edges.atEnd)) {
      region.scrollBy?.({ left: direction * Math.max(region.clientWidth * 0.9, 1), behavior: reduced ? 'instant' : 'smooth' });
    }
  };

  return (
    <>
      <div className="flex items-center gap-2">
        <div className="mr-auto flex flex-wrap items-baseline gap-x-2.5">
          <h2 id={titleId} className="text-card-title font-bold">
            Vitrine
          </h2>
          <span className="text-sm text-off-white/80">{products.length === 1 ? '1 produto' : `${String(products.length)} produtos`}</span>
        </div>
        {products.length > 0 && (
          <>
            <CarouselButton label="Produtos anteriores" controls={regionId} unavailable={edges.atStart} direction="back" onClick={() => { move(-1); }} />
            <CarouselButton label="Próximos produtos" controls={regionId} unavailable={edges.atEnd} direction="next" onClick={() => { move(1); }} />
          </>
        )}
      </div>
      {products.length === 0 ? (
        <p className="flex flex-1 items-center justify-center py-4 text-center font-semibold">Nenhum produto na vitrine ainda.</p>
      ) : (
        <ul
          ref={regionRef}
          id={regionId}
          role="list"
          aria-label="Produtos da vitrine"
          tabIndex={0}
          onScroll={measure}
          className="-mr-5 flex snap-x snap-mandatory gap-3 overflow-x-auto overscroll-x-contain pr-5 pb-1 [scrollbar-width:none]"
        >
          {products.map((product) => (
            <li key={product.id} className="flex w-40 flex-none snap-start flex-col gap-1.5">
              <ProductPhoto name={product.name} photoUrl={product.photoUrl} />
              <h3 className="text-[0.9375rem] font-semibold wrap-break-word">{product.name}</h3>
              {product.description !== '' && <p className="text-[0.8125rem] leading-snug text-off-white/80 wrap-break-word">{product.description}</p>}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function CarouselButton({
  label,
  controls,
  unavailable,
  direction,
  onClick,
}: {
  readonly label: string;
  readonly controls: string;
  readonly unavailable: boolean;
  readonly direction: 'back' | 'next';
  readonly onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-controls={controls}
      aria-disabled={unavailable}
      onClick={onClick}
      className={`flex size-11 flex-none items-center justify-center rounded-full border border-transparent bg-off-white/12 ${unavailable ? 'cursor-default opacity-45' : 'cursor-pointer hover:bg-off-white/20'} forced-colors:aria-disabled:text-[GrayText]`}
    >
      <svg aria-hidden="true" focusable="false" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d={direction === 'back' ? 'm14 6-6 6 6 6' : 'm10 6 6 6-6 6'} />
      </svg>
    </button>
  );
}
