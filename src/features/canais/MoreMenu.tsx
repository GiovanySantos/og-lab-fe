import { type CSSProperties, type KeyboardEvent, type RefObject, useEffect, useId, useRef, useState } from 'react';

import { Button } from '../../components/Button';
import { IconButton } from '../../components/IconButton';
import { DiaryIcon } from '../diarios/diaryIcons';

export interface MoreMenuItem {
  readonly id: string;
  readonly label: string;
  readonly danger?: boolean;
  readonly run: () => void;
}

interface MoreMenuProps {
  /** The button's name, also its tooltip: «Gerenciar o canal Pra live», «Moderar @zion». */
  readonly label: string;
  /** The menu's heading, shown first in it: the channel's name or the person's @nickname. */
  readonly title: string;
  readonly items: readonly MoreMenuItem[];
  /** A short line under the items, which also describes the menu. */
  readonly note: string;
  /** `sm` (36 px) on a person's card, where the room is tight. */
  readonly size?: 'md' | 'sm';
  /** The button, for a dialog an item opens to return focus to. */
  readonly buttonRef?: RefObject<HTMLButtonElement | null>;
}

/** The menu's width (`w-64`) and its gap from the button and the window's edges, in px. */
const menuWidth = 256;
const gap = 8;

/**
 * Where the menu goes, fixed to the window so no scrolling panel clips it: under the button, or
 * over it in the window's lower part; aligned to the button's right edge, or to its left edge
 * when that leaves no room.
 */
function placeOf(rect: DOMRect): CSSProperties {
  const vertical = rect.bottom > window.innerHeight * 0.6 ? { bottom: window.innerHeight - rect.top + gap } : { top: rect.bottom + gap };
  const horizontal = rect.right - menuWidth < gap ? { left: Math.max(gap, rect.left) } : { right: window.innerWidth - rect.right };

  return { ...vertical, ...horizontal };
}

/**
 * A «⋯» menu button of «Canais» (WAI-ARIA APG menu button; the canvas approved by the owner on
 * 2026-12-28): the menu opens by the button (see `placeOf`), with its heading, its items and a
 * note; ↓ and ↑ move and wrap, Escape closes it and focus returns to the button, Tab closes it,
 * and a click outside, a scroll or a resize closes it.
 */
export function MoreMenu({ label, title, items, note, size = 'md', buttonRef: givenRef }: MoreMenuProps) {
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState<CSSProperties>({});
  const rootRef = useRef<HTMLDivElement>(null);
  const ownRef = useRef<HTMLButtonElement>(null);
  const buttonRef = givenRef ?? ownRef;
  const menuRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const titleId = useId();
  const noteId = useId();

  const menuItems = (): HTMLElement[] => [...(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];

  useEffect(() => {
    if (!open) {
      return undefined;
    }
    menuItems()[0]?.focus();
    const clickOutside = (event: MouseEvent) => {
      if (!(event.target instanceof Node && rootRef.current?.contains(event.target) === true)) {
        setOpen(false);
      }
    };
    const shut = (event: Event) => {
      if (!(event.target instanceof Node && menuRef.current?.contains(event.target) === true)) {
        setOpen(false);
      }
    };
    document.addEventListener('click', clickOutside, true);
    window.addEventListener('scroll', shut, true);
    window.addEventListener('resize', shut);
    return () => {
      document.removeEventListener('click', clickOutside, true);
      window.removeEventListener('scroll', shut, true);
      window.removeEventListener('resize', shut);
    };
  }, [open]);

  const close = () => {
    setOpen(false);
    buttonRef.current?.focus();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const found = menuItems();
    const current = found.findIndex((item) => item === document.activeElement);

    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close();
    } else if (event.key === 'Tab') {
      setOpen(false);
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      found[(current + step + found.length) % found.length]?.focus();
    }
  };

  return (
    <div ref={rootRef} className="relative flex-none">
      <IconButton
        ref={buttonRef}
        label={label}
        size={size}
        icon={<DiaryIcon name="more" size={size === 'sm' ? 18 : 22} />}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={(event) => {
          setPlace(placeOf(event.currentTarget.getBoundingClientRect()));
          setOpen((value) => !value);
        }}
      />
      {open && (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-labelledby={titleId}
          aria-describedby={noteId}
          onKeyDown={handleKeyDown}
          style={place}
          className="fixed z-30 flex w-64 flex-col gap-2 rounded-[1.375rem] bg-plant-black p-3 text-left shadow-lg forced-colors:border-2"
        >
          <p id={titleId} className="px-1 font-semibold wrap-break-word">
            {title}
          </p>
          {items.map((item) => (
            <Button
              key={item.id}
              variant={item.danger === true ? 'danger' : 'secondary'}
              role="menuitem"
              tabIndex={-1}
              onClick={() => {
                close();
                item.run();
              }}
            >
              {item.label}
            </Button>
          ))}
          <p id={noteId} className="px-1 text-[0.8125rem] text-green-gray">
            {note}
          </p>
        </div>
      )}
    </div>
  );
}
