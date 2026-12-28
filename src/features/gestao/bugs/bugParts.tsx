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
export function CountPills({ label, options, children }: { readonly label: string; readonly options: readonly PillOption[]; readonly children?: ReactNode }) {
  return (
    <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 short:mt-2">
    <nav aria-label={label}>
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
    {children}
    </div>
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

export interface FilterChoice {
  readonly name: string;
  /** «Tipo», «Área»: the select's name, and its first option «Tipo: todos». */
  readonly label: string;
  readonly value: string;
  readonly options: readonly { readonly value: string; readonly label: string }[];
  readonly onChange: (value: string | null) => void;
}

interface FilterBarProps {
  readonly label: string;
  readonly choices: readonly FilterChoice[];
  /** «Só quem travou», a toggle button with `aria-pressed`. */
  readonly toggle?: { readonly label: string; readonly pressed: boolean; readonly onToggle: () => void } | undefined;
}

const filterPill = 'min-h-11 rounded-full border border-transparent px-4 font-medium';

/**
 * The canvas's filters beside the views, after a hairline from `md`: a pill select per filter
 * («Tipo», «Área», «Camada») and the toggle «Só quem travou». They narrow the list on this page
 * only; the views' counts stay the backend's.
 */
export function FilterBar({ label, choices, toggle }: FilterBarProps) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-2 md:border-l md:border-off-white/14 md:pl-3">
      {choices.map((choice) => (
        <select
          key={choice.name}
          aria-label={choice.label}
          value={choice.value}
          onChange={(event) => {
            choice.onChange(event.currentTarget.value === '' ? null : event.currentTarget.value);
          }}
          className={`${filterPill} ${choice.value === '' ? 'bg-tile-deep-green text-off-white' : 'bg-off-white text-plant-black'}`}
        >
          <option value="">{choice.label}: todos</option>
          {choice.options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      ))}
      {toggle !== undefined && (
        <button
          type="button"
          aria-pressed={toggle.pressed}
          onClick={toggle.onToggle}
          className={`${filterPill} ${toggle.pressed ? 'bg-off-white font-semibold text-plant-black forced-colors:border-[Highlight]' : 'bg-tile-deep-green hover:bg-tile-green'}`}
        >
          {toggle.label}
        </button>
      )}
    </div>
  );
}
