import {
  type FocusEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { useLocation } from 'react-router';

import { MenuAlertSlotContext } from './menuAlertSlot';
import type { NavigationArea } from './navigation';
import { MenuLink, MenuUnavailable } from './SideMenuItem';

interface SideMenuProps {
  readonly areas: readonly NavigationArea[];
  /** The group after the areas, such as «Gestão» and «Sair»; nothing when omitted. */
  readonly sessionSlot?: ReactNode;
}

/** The input that moved last: a pointer type (`mouse`, `touch`, `pen`) or `keyboard`. */
type Modality = string;

/** The pill's layout, from `md` (48rem); below it the menu is the phone's bottom bar. */
export const pillLayoutQuery = '(min-width: 48rem)';

/** The part of `window` the layout check reads; `matchMedia` is missing in some test environments. */
interface MediaWindow {
  readonly matchMedia?: ((query: string) => { readonly matches: boolean }) | undefined;
}

function isPillLayout(): boolean {
  const media: MediaWindow = window;
  return media.matchMedia?.(pillLayoutQuery).matches !== false;
}

interface Overflow {
  /** Items lie beyond the start edge (left on phones, top on the pill). */
  readonly start: boolean;
  /** Items lie beyond the end edge (right on phones, bottom on the pill). */
  readonly end: boolean;
}

/**
 * The main menu (decisions, 2026-12-09), one list in two layouts:
 *
 * - From `md`, a pill of liquid glass at the left edge, in the shell's grid: its top is level with
 *   the top of the first cards and its bottom with the bottom of the last (decisions,
 *   2026-12-11), the areas spread over its height and the session group at its foot; icons only while collapsed and each icon followed by its name once
 *   expanded, over the content, which never reflows. It opens on a mouse hover and when focus
 *   enters it, and closes when the mouse leaves, when focus leaves and on Escape (focus stays
 *   put). On touch a tap on the pill toggles it, a tap on a link closes it as the page changes,
 *   and a tap outside closes it. Taller than the window, it scrolls.
 * - Below `md` the shell renders `PhoneTabBar` instead (owner, 2026-12-28); the bar layout below
 *   stays for a window that narrows while the menu is mounted: an always visible glass bar at the
 *   bottom that never expands and scrolls sideways when its items do not fit.
 *
 * Every name is in the accessibility tree in both layouts and both states, so the width is
 * presentation only. Where items lie beyond an edge of the scroll, a soft fade on that edge says
 * so; the current item is scrolled into view on every page.
 */
export function SideMenu({ areas, sessionSlot }: SideMenuProps) {
  const menuRef = useRef<HTMLElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const modality = useRef<Modality>('keyboard');
  const hovering = useRef(false);
  const [open, setOpen] = useState(false);
  const [overflow, setOverflow] = useState<Overflow>({ start: false, end: false });
  const [alertSlot, setAlertSlot] = useState<HTMLElement | null>(null);
  const { pathname } = useLocation();

  // Which input moved last, read from the whole document: a tap that lands on a link focuses it
  // on some browsers, and that focus must not open the menu the tap is about to toggle.
  useEffect(() => {
    const onPointerDown = (event: globalThis.PointerEvent) => {
      modality.current = event.pointerType;
    };
    const onKeyDown = () => {
      modality.current = 'keyboard';
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, []);

  // While open: Escape closes it wherever focus is, and so does a press outside it.
  useEffect(() => {
    if (!open) {
      return undefined;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    const onPointerDown = (event: globalThis.PointerEvent) => {
      if (!(event.target instanceof Node && menuRef.current?.contains(event.target))) {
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

  // Where the scroll stands: which edges hide items, and how wide the pill's scrollbar is, which
  // the pill adds to its width so its items keep their 44 px.
  const measure = useCallback(() => {
    const scroller = scrollerRef.current;
    const menu = menuRef.current;
    if (scroller === null || menu === null) {
      return;
    }
    const { scrollLeft, scrollTop, clientWidth, clientHeight, scrollWidth, scrollHeight, offsetWidth } = scroller;
    setOverflow({
      start: scrollLeft > 1 || scrollTop > 1,
      end: scrollLeft + clientWidth < scrollWidth - 1 || scrollTop + clientHeight < scrollHeight - 1,
    });
    menu.style.setProperty('--menu-scrollbar', `${String(Math.max(0, offsetWidth - clientWidth))}px`);
  }, []);

  useEffect(() => {
    measure();
    window.addEventListener('resize', measure);
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null;
    if (scrollerRef.current !== null) {
      observer?.observe(scrollerRef.current);
    }
    return () => {
      window.removeEventListener('resize', measure);
      observer?.disconnect();
    };
  }, [measure]);

  // The current item is brought into the scroll's view on every page, at once: centred on the
  // phone's bar (owner, 2026-12-11), just into view on the pill. The menu's own scroll moves,
  // never the page's: no `scrollIntoView`, which may scroll every ancestor.
  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    const current = scroller?.querySelector<HTMLElement>('[aria-current="page"]');
    if (scroller === null || current === null || current === undefined) {
      return;
    }
    const view = scroller.getBoundingClientRect();
    const item = current.getBoundingClientRect();
    if (isPillLayout()) {
      scroller.scrollTop += Math.min(0, item.top - view.top) + Math.max(0, item.bottom - view.bottom);
    } else {
      scroller.scrollLeft += item.left + item.width / 2 - (view.left + view.width / 2);
    }
    measure();
  }, [pathname, measure]);

  const isTouch = () => modality.current === 'touch' || modality.current === 'pen';

  const handlePointerEnter = (event: PointerEvent) => {
    if (event.pointerType === 'mouse' && isPillLayout()) {
      hovering.current = true;
      setOpen(true);
    }
  };

  const handlePointerLeave = (event: PointerEvent) => {
    if (event.pointerType === 'mouse') {
      hovering.current = false;
      setOpen(false);
    }
  };

  const handleFocus = () => {
    if (!isTouch() && isPillLayout()) {
      setOpen(true);
    }
  };

  const handleBlur = (event: FocusEvent) => {
    const next = event.relatedTarget;
    if (!(next instanceof Node && menuRef.current?.contains(next)) && !hovering.current) {
      setOpen(false);
    }
  };

  const handleClick = (event: MouseEvent) => {
    if (!isTouch() || !isPillLayout()) {
      return;
    }
    const control = event.target instanceof Element ? event.target.closest('a, button') : null;
    if (control === null) {
      setOpen((wasOpen) => !wasOpen);
    } else if (control instanceof HTMLAnchorElement) {
      setOpen(false);
    }
  };

  return (
    <MenuAlertSlotContext value={alertSlot}>
      {/* The handlers only change how the pill is drawn: no content or control depends on them. */}
      <nav
        ref={menuRef}
        aria-label="Principal"
        data-expanded={open ? '' : undefined}
        data-more-start={overflow.start ? '' : undefined}
        data-more-end={overflow.end ? '' : undefined}
        onPointerEnter={handlePointerEnter}
        onPointerLeave={handlePointerLeave}
        onFocus={handleFocus}
        onBlur={handleBlur}
        onClick={handleClick}
        className={`group glass-menu menu-fades fixed inset-x-3 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-20 flex rounded-[1.875rem] px-2 py-1.5 md:pointer-events-auto md:relative md:inset-auto md:col-start-1 md:row-start-2 md:ml-5 md:flex-col md:self-stretch md:rounded-[2rem] md:p-2.5 md:transition-[width,background-color] md:duration-250 md:ease-out ${open ? 'md:w-[calc(14.75rem+var(--menu-scrollbar,0px))]' : 'md:w-[calc(4.125rem+var(--menu-scrollbar,0px))]'}`}
      >
        <div
          ref={scrollerRef}
          onScroll={measure}
          className="menu-scroller flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto overflow-y-hidden md:min-h-0 md:flex-col md:items-stretch md:gap-1.5 md:overflow-x-hidden md:overflow-y-auto"
        >
          <ul className="flex flex-none gap-0.5 md:flex-1 md:flex-col md:justify-between md:gap-1.5">
            {areas.map((area) => (
              <li key={area.label} className="flex-none">
                {area.to === null ? (
                  <MenuUnavailable label={area.label} icon={area.icon} />
                ) : (
                  <MenuLink to={area.to} label={area.label} icon={area.icon} />
                )}
              </li>
            ))}
          </ul>
          {sessionSlot}
        </div>
        <div ref={setAlertSlot} className="absolute inset-x-0 bottom-full mb-2 md:static md:mb-0" />
      </nav>
    </MenuAlertSlotContext>
  );
}
