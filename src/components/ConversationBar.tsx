import { type ReactNode, useId, useState } from 'react';
import { Link } from 'react-router';

interface ConversationBarProps {
  /** The id of the heading, which names the conversation's region. */
  readonly titleId: string;
  readonly title: string;
  /** Where «Voltar» leads, and the name read with it («Voltar a Diários»). */
  readonly back: { readonly to: string; readonly label: string };
  /** One line under the title, such as «por @aninha · Northern Lights»; a tap shows `details`. */
  readonly subtitle?: string | undefined;
  /** What the subtitle sums up, shown under the bar while open, such as the strains' chips. */
  readonly details?: ReactNode;
  /** The conversation's own buttons, such as the pin and the gear. */
  readonly actions?: ReactNode;
}

/**
 * The bar of a conversation that holds the phone's full screen (owner, 2026-12-28): «Voltar» as
 * a 44 px icon, the title on one line with its subtitle under it, the closed beta's «BETA» button
 * and the actions; the subtitle is
 * a disclosure button that shows the details under the bar. Only used below `md`.
 */
export function ConversationBar({ titleId, title, back, subtitle, details, actions }: ConversationBarProps) {
  const [open, setOpen] = useState(false);
  const detailsId = useId();
  const hasDetails = details !== undefined && details !== null && details !== false;

  return (
    <div className="flex flex-none flex-col border-b border-off-white/8 bg-oglab-green">
      <div className="flex min-h-15 items-center gap-0.5 px-1 py-1">
        <Link
          to={back.to}
          aria-label={`Voltar a ${back.label}`}
          className="flex size-11 flex-none items-center justify-center rounded-full text-off-white hover:bg-off-white/10"
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </Link>
        <div className="flex min-w-0 flex-1 flex-col px-1">
          <h2 id={titleId} tabIndex={-1} className="truncate text-[1.0625rem] leading-[1.35] font-bold">
            {title}
          </h2>
          {subtitle !== undefined &&
            (hasDetails ? (
              <button
                type="button"
                aria-expanded={open}
                aria-controls={detailsId}
                className="-mx-1 flex min-h-6 min-w-0 cursor-pointer items-center gap-1 rounded-md px-1 text-left text-[0.8125rem] text-green-gray hover:text-off-white"
                onClick={() => {
                  setOpen((was) => !was);
                }}
              >
                <span className="truncate">{subtitle}</span>
                <svg aria-hidden="true" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={`flex-none ${open ? 'rotate-180' : ''}`}>
                  <path d="M6 9l6 6 6-6" />
                </svg>
              </button>
            ) : (
              <p className="truncate text-[0.8125rem] text-green-gray">{subtitle}</p>
            ))}
        </div>
        {/* The closed beta's «BETA» button, drawn here by its own root (src/features/beta). */}
        <div data-beta-slot="" className="flex flex-none" />
        {actions !== undefined && <div className="flex flex-none items-center gap-1">{actions}</div>}
      </div>
      {hasDetails && (
        <div id={detailsId} hidden={!open} className="max-h-[60dvh] overflow-y-auto px-3 pb-3">
          {details}
        </div>
      )}
    </div>
  );
}
