import { type FocusEvent, type KeyboardEvent, useEffect, useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import { Button } from './Button';
import type { ButtonVariant } from './buttonClasses';

export interface MenuAction {
  /**
   * The item's key, unique in its menu and the same across renders: an item whose label follows
   * a status («Desativar», then «Reativar») stays the same element, so focus stays on it.
   */
  readonly id: string;
  /** The item's name, unique in its menu: «Editar nome». */
  readonly label: string;
  /** `danger` for an action that ends sessions or deletes; `secondary` by default. */
  readonly variant?: Extract<ButtonVariant, 'secondary' | 'danger'>;
  readonly onSelect: () => void;
}

interface MenuButtonProps {
  /** The button's visible label, first in its name: «Gerenciar». */
  readonly label: string;
  /**
   * The ids of the text that, after the label, names the button and its menu: whose actions
   * they are (a person's name and e-mail), so a list of the page's buttons stays distinct.
   */
  readonly targetIds: string;
  /** The id of a note that describes the button, such as «Sua conta». */
  readonly describedBy?: string | undefined;
  readonly items: readonly MenuAction[];
  /** Placement and width: wide enough for the widest item, so opening never reflows the page. */
  readonly className?: string;
}

/** The part of the menu the scroll uses; jsdom has no `scrollIntoView`. */
interface ScrollTarget {
  readonly scrollIntoView?: ((options: ScrollIntoViewOptions) => void) | undefined;
}

/** Where the arrow keys and Home and End send focus among `count` items; they wrap. */
function nextIndex(key: string, current: number, count: number): number | undefined {
  switch (key) {
    case 'ArrowDown':
      return (current + 1) % count;
    case 'ArrowUp':
      return (current - 1 + count) % count;
    case 'Home':
      return 0;
    case 'End':
      return count - 1;
    default:
      return undefined;
  }
}

/**
 * The WAI-ARIA APG menu button: a secondary button that opens a `menu` of actions, drawn as
 * the kit's buttons, under it and in the flow, since a floating menu would be clipped by a
 * table's scroll region. Enter, Space and ↓ open it on the first item, ↑ on the last; the
 * arrows, Home and End move and wrap; Escape closes it and focus returns to the button; Tab
 * closes it and goes on from the button. Choosing an item closes the menu and sends focus to
 * the button before the action runs, so a dialog it opens returns focus there.
 */
export function MenuButton({ label, targetIds, describedBy, items, className = '' }: MenuButtonProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  // From a press anywhere to its click: the focus the press moves must not close the menu yet.
  const pressing = useRef(false);
  const labelId = useId();
  const menuId = useId();
  const labelledBy = `${labelId} ${targetIds}`;

  const menuItems = (): HTMLElement[] => [...(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];

  const openAt = (edge: 'first' | 'last') => {
    flushSync(() => {
      setOpen(true);
    });
    const found = menuItems();
    (edge === 'first' ? found[0] : found.at(-1))?.focus();
    // Focus brings only its item into view; this brings the whole menu, at once (see "Motion").
    const menu: ScrollTarget | null = menuRef.current;
    menu?.scrollIntoView?.({ block: 'nearest', behavior: 'instant' });
  };

  const close = () => {
    setOpen(false);
    buttonRef.current?.focus();
  };

  /*
   * A click outside closes the menu once it lands, not on the press: closing on the press would
   * shrink the row before the release, and a «Gerenciar» further down would move from under the
   * pointer and lose its click. Focus stays where the click put it.
   */
  useEffect(() => {
    if (!open) {
      return undefined;
    }
    const press = () => {
      pressing.current = true;
    };
    const cancel = () => {
      pressing.current = false;
    };
    const clickOutside = (event: MouseEvent) => {
      pressing.current = false;
      const inside = event.target instanceof Node && rootRef.current?.contains(event.target) === true;
      if (!inside) {
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', press, true);
    document.addEventListener('pointercancel', cancel, true);
    document.addEventListener('click', clickOutside, true);
    return () => {
      pressing.current = false;
      document.removeEventListener('pointerdown', press, true);
      document.removeEventListener('pointercancel', cancel, true);
      document.removeEventListener('click', clickOutside, true);
    };
  }, [open]);

  const handleMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close();
      return;
    }
    if (event.key === 'Tab') {
      // Not prevented: from the button, Tab and Shift+Tab go on as if the menu were not there.
      close();
      return;
    }

    const found = menuItems();
    const next = nextIndex(
      event.key,
      found.findIndex((item) => item === document.activeElement),
      found.length,
    );

    if (next !== undefined) {
      event.preventDefault();
      found[next]?.focus();
    }
  };

  // Focus leaving with no press under way (a screen reader, another window) closes the menu at once.
  const handleBlur = (event: FocusEvent<HTMLDivElement>) => {
    if (open && !pressing.current && !event.currentTarget.contains(event.relatedTarget)) {
      setOpen(false);
    }
  };

  return (
    <div ref={rootRef} className={className} onBlur={handleBlur}>
      <Button
        ref={buttonRef}
        variant="secondary"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        className="w-full"
        // While open, focus stays in the menu, so this click closes it instead of a blur closing it first.
        onMouseDown={(event) => {
          if (open) {
            event.preventDefault();
          }
        }}
        onClick={() => {
          if (open) {
            close();
          } else {
            openAt('first');
          }
        }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            openAt(event.key === 'ArrowDown' ? 'first' : 'last');
          }
        }}
      >
        <span id={labelId}>{label}</span>
        <span aria-hidden="true" className="ml-2">
          {open ? '▴' : '▾'}
        </span>
      </Button>
      {open && (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-labelledby={labelledBy}
          onKeyDown={handleMenuKeyDown}
          // Safari and Firefox on macOS do not focus a clicked button: the press would send focus
          // to the table's region. Kept on the item, focus never leaves the menu before the click.
          onMouseDown={(event) => {
            event.preventDefault();
          }}
          className="mt-2 flex flex-col gap-2"
        >
          {items.map((item) => (
            <Button
              key={item.id}
              variant={item.variant ?? 'secondary'}
              role="menuitem"
              tabIndex={-1}
              onClick={() => {
                close();
                item.onSelect();
              }}
            >
              {item.label}
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}
