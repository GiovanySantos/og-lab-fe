import { type FocusEvent, useEffect, useId, useRef, useState } from 'react';
import { NavLink, useMatch } from 'react-router';

import { useSession } from '../../features/auth/useSession';
import { useImageUrl } from '../../features/media/api/mediaApi';
import { initialsOf, useProfile, useProfilePhoto } from '../../features/perfil/api/profileApi';
import { profilePath } from '../../features/perfil/profilePath';
import { type ReadingFont, applyReadingFont, readReadingFont, saveReadingFont } from '../../lib/readingFont';

const fontOptions: readonly { readonly value: ReadingFont; readonly label: string }[] = [
  { value: 'default', label: 'Padrão (Roboto)' },
  { value: 'dyslexic', label: 'OpenDyslexic' },
];

const itemClasses = 'flex min-h-11 items-center gap-3 rounded-lg px-3 hover:bg-off-white/10';

/**
 * The round avatar at the top right of every signed-in page (docs/specs/profile.md), the
 * member's photo, or their initials while there is none, 44 px: a disclosure button, «Conta», that opens the account menu
 * (decisions, 2026-12-11) with the link to «Perfil» and the reading font, Roboto or
 * OpenDyslexic, kept on this device (`src/lib/readingFont.ts`). The profile's name wins over the
 * session's, so a name saved in the profile shows at once; on `/perfil` the avatar wears the
 * gold ring of the current page.
 *
 * Escape closes the menu and returns focus to the avatar; a press outside it, or focus leaving
 * it, closes it; following «Perfil» closes it.
 */
export function AccountMenu() {
  const { state } = useSession();
  const profile = useProfile();
  const photo = useProfilePhoto();
  const photoUrl = useImageUrl(photo.data?.imageId ?? null);
  const onProfile = useMatch(profilePath) !== null;
  const [open, setOpen] = useState(false);
  const [font, setFont] = useState<ReadingFont>(readReadingFont);
  const panelId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) {
      return undefined;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    const onPointerDown = (event: PointerEvent) => {
      if (!(event.target instanceof Node && rootRef.current?.contains(event.target))) {
        setOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [open]);

  if (state.status !== 'signedIn') {
    return null;
  }

  const initials = initialsOf(profile.data?.displayName ?? state.user.displayName, state.user.email);

  const handleBlur = (event: FocusEvent) => {
    const next = event.relatedTarget;
    if (next instanceof Node && !rootRef.current?.contains(next)) {
      setOpen(false);
    }
  };

  const choose = (next: ReadingFont) => {
    setFont(next);
    saveReadingFont(next);
    void applyReadingFont(next);
  };

  return (
    <div ref={rootRef} onBlur={handleBlur} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-label="Conta"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        title="Conta"
        onClick={() => {
          setOpen((wasOpen) => !wasOpen);
        }}
        className={`flex size-11 flex-none cursor-pointer items-center justify-center rounded-full border bg-tile-green text-[0.9375rem] font-bold text-off-white hover:bg-tile-deep-green ${onProfile ? 'border-og-gold ring-2 ring-og-gold/45' : 'border-transparent'}`}
      >
        {photoUrl === null ? (
          <span aria-hidden="true">{initials}</span>
        ) : (
          <img src={photoUrl} alt="" className="size-full rounded-full object-cover" />
        )}
      </button>
      {open && (
        <div
          id={panelId}
          className="absolute top-full right-0 z-30 mt-2 flex w-64 flex-col gap-2 rounded-xl border border-transparent bg-forest-green p-2 text-off-white shadow-xl"
        >
          <NavLink
            to={profilePath}
            onClick={() => {
              setOpen(false);
            }}
            className={`${itemClasses} font-semibold aria-[current=page]:text-og-gold`}
          >
            Perfil
          </NavLink>
          <div aria-hidden="true" className="mx-3 h-px bg-off-white/18 forced-colors:bg-[CanvasText]" />
          <fieldset className="flex flex-col">
            <legend className="px-3 pb-1 text-sm text-green-gray">Fonte de leitura</legend>
            {fontOptions.map((option) => (
              <label key={option.value} className={`${itemClasses} cursor-pointer`}>
                <input
                  type="radio"
                  name="reading-font"
                  value={option.value}
                  checked={font === option.value}
                  onChange={() => {
                    choose(option.value);
                  }}
                  className="size-5 accent-success-green"
                />
                {option.label}
              </label>
            ))}
          </fieldset>
        </div>
      )}
    </div>
  );
}
