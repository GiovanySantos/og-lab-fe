import { useId, useRef, useState } from 'react';

import { ErrorMessage } from '../../components/QueryStates';
import { Tile, TilePlaceholder } from '../../components/Tile';
import { useLiveText } from '../../components/useLiveText';
import { greeting, useProfile } from '../perfil/api/profileApi';
import { useRules } from './api/homeApi';
import { HomeIcon } from './homeIcons';
import { RulesDialog } from './RulesDialogs';

interface GreetingTileProps {
  readonly isAdmin: boolean;
  readonly className?: string;
}

/**
 * The greeting by pronoun («Seja bem-vinda, Ana!»), which waits for the profile rather than
 * guessing, and in its top right corner the button that opens the community rules.
 */
export function GreetingTile({ isAdmin, className = '' }: GreetingTileProps) {
  const profile = useProfile();

  return (
    <Tile tone="green" label="Saudação" className={`relative justify-center ${className}`}>
      {profile.data !== undefined ? (
        <div className="flex flex-col gap-1 pr-14">
          <p className="font-heading text-[1.625rem] leading-[1.08] sm:text-[2rem] font-bold wrap-break-word">
            {greeting(profile.data.displayName, profile.data.pronoun)}
          </p>
          <p className="text-[0.9375rem]">Bom te ver de novo por aqui.</p>
        </div>
      ) : profile.isError && !profile.isFetching ? (
        <ErrorMessage
          onRetry={() => {
            void profile.refetch();
          }}
        >
          Não foi possível carregar a saudação.
        </ErrorMessage>
      ) : (
        <>
          <p role="status" className="sr-only">
            Carregando a saudação…
          </p>
          <TilePlaceholder className="h-9 w-[70%]" />
          <TilePlaceholder className="h-4 w-1/2" />
        </>
      )}
      <RulesControl isAdmin={isAdmin} />
    </Tile>
  );
}

/**
 * «Regras da comunidade»: an icon button that shows a gold dot, and says «, aceite pendente»,
 * while the current version is not accepted. Members see no button while no version exists;
 * admins see it, to write the first one. Accepting never blocks the app (owner, 2026-12-10).
 */
function RulesControl({ isAdmin }: { readonly isAdmin: boolean }) {
  const read = useRules();
  const reading = read.data;
  const [open, setOpen] = useState(false);
  const status = useLiveText();
  const noteId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const hasRules = reading?.rules !== undefined && reading.rules !== null;
  // A failed reading still shows the button: the dialog says so and tries again.
  const shown = reading === undefined ? read.isError : hasRules || isAdmin;
  const pending = hasRules && !reading.accepted;

  return (
    <>
      <p role="status" className="text-sm empty:sr-only">
        {status.text}
      </p>
      {shown && (
        <button
          ref={buttonRef}
          type="button"
          aria-label="Regras da comunidade"
          aria-describedby={pending ? noteId : undefined}
          onClick={() => {
            status.clear();
            setOpen(true);
          }}
          className="group absolute top-4 right-4 flex size-11 cursor-pointer items-center justify-center rounded-full border border-off-white/30 bg-plant-black/25 hover:bg-plant-black/45 active:bg-plant-black/60"
        >
          <HomeIcon name="alert" />
          {/* The tooltip repeats the name, so it is hidden from assistive technology. */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-full right-0 z-10 mt-2 hidden rounded-lg border border-off-white/30 bg-plant-black px-3 py-1 text-sm whitespace-nowrap text-off-white group-hover:block group-focus-visible:block"
          >
            Regras da comunidade
          </span>
          {pending && (
            <>
              <span
                aria-hidden="true"
                className="absolute top-1.5 right-1.5 size-2.5 rounded-full bg-og-gold forced-colors:bg-[CanvasText]"
              />
              <span id={noteId} hidden>
                , aceite pendente
              </span>
            </>
          )}
        </button>
      )}
      {open && (
        <RulesDialog
          isAdmin={isAdmin}
          onClose={() => {
            setOpen(false);
          }}
          onAccepted={() => {
            setOpen(false);
            status.announceLater('Regras aceitas.');
          }}
        />
      )}
    </>
  );
}
