import type { ReactNode } from 'react';
import { Link } from 'react-router';

import type { ReportStep } from '../../beta/betaContract';
import { formatStepAt } from './bugFormat';

export interface PillOption {
  readonly key: string;
  readonly label: string;
  readonly to: string;
  readonly count: number | undefined;
  readonly current: boolean;
}

/**
 * The views or groups of «Bugs» as a row of pill links, each with its count («Sem problema 5»),
 * above the list and the open item, as the canvas «Aba Bugs na Gestão» draws them. The current
 * one is the off-white pill with `aria-current="page"`.
 */
export function CountPills({ label, options }: { readonly label: string; readonly options: readonly PillOption[] }) {
  return (
    <nav aria-label={label} className="mt-4 short:mt-2">
      <ul className="flex flex-wrap gap-2">
        {options.map((option) => (
          <li key={option.key}>
            <Link
              to={option.to}
              aria-current={option.current ? 'page' : undefined}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border border-transparent px-4 font-medium ${option.current ? 'bg-off-white font-semibold text-plant-black forced-colors:border-[Highlight]' : 'bg-tile-deep-green hover:bg-tile-green'}`}
            >
              {option.label}
              {option.count !== undefined && <span>{option.count}</span>}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

interface ItemCardProps {
  readonly to: string;
  readonly selected: boolean;
  /** «R-0042 · Algo quebrou», «P-07 · Backend · Diários». */
  readonly meta: string;
  /** On the meta line's right: «travou», «7 relatos · 3 travaram». */
  readonly aside?: string | undefined;
  readonly title: string;
  readonly footer: ReactNode;
}

/**
 * A report's or a problem's card in a list: the meta line with its note on the right in
 * `og-gold`, the title in bold and a last line. The one open beside the list is a lighter fill
 * with `aria-current`, never a coloured ring (design-system.md, «Mosaic»).
 */
export function ItemCard({ to, selected, meta, aside, title, footer }: ItemCardProps) {
  return (
    <Link
      to={to}
      aria-current={selected ? 'page' : undefined}
      className={`flex flex-col gap-1 rounded-[1.375rem] border border-transparent px-4 py-3 -outline-offset-2 ${selected ? 'bg-tile-green forced-colors:border-2 forced-colors:border-[Highlight]' : 'bg-tile-deep-green hover:bg-tile-green'}`}
    >
      <span className="flex items-baseline gap-2 text-sm">
        <span className="min-w-0 flex-1">{meta}</span>
        {aside !== undefined && <span className="flex-none font-semibold text-og-gold">{aside}</span>}
      </span>
      <span className="line-clamp-2 font-semibold wrap-anywhere">{title}</span>
      <span className="text-sm wrap-anywhere">{footer}</span>
    </Link>
  );
}

/** A small titled box of facts inside an open item, on one running line: «Onde», «Aparelho». */
export function FactBox({ title, children }: { readonly title: string; readonly children: ReactNode }) {
  return (
    <section aria-label={title} className="flex min-w-0 flex-col gap-1 rounded-[1.375rem] bg-plant-black/28 px-4 py-3 text-sm">
      <h3 className="font-semibold">{title}</h3>
      <dl className="wrap-anywhere">{children}</dl>
    </section>
  );
}

/** One fact of a `FactBox`, inline after the others with « · », its label for screen readers. */
export function Fact({ label, children }: { readonly label: string; readonly children: ReactNode }) {
  return (
    <div className="inline after:content-['_·_'] last:after:content-none">
      <dt className="sr-only">{label}</dt>
      <dd className="inline">{children}</dd>
    </div>
  );
}

/**
 * The last steps the app kept before the report, oldest first, in a dark mono box: the time
 * after the first step kept and what happened, the failed ones in `og-gold` and «(falhou)» for
 * screen readers.
 */
export function StepsBox({ title, steps }: { readonly title: string; readonly steps: readonly ReportStep[] }) {
  return (
    <section aria-label={title} className="flex flex-col gap-2">
      <h3 className="text-sm">{title}</h3>
      {steps.length === 0 ? (
        <p className="text-sm">O app não guardou nenhum passo.</p>
      ) : (
        <ol className="flex flex-col gap-1 rounded-[1.375rem] bg-plant-black/45 px-4 py-3 font-mono text-sm">
          {steps.map((step, index) => (
            <li key={index} className={`flex gap-3 ${step.bad ? 'text-og-gold' : ''}`}>
              <span className="w-16 flex-none">{formatStepAt(step.at)}</span>
              <span className="min-w-0 wrap-anywhere">
                {step.text}
                {step.bad && <span className="sr-only"> (falhou)</span>}
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
