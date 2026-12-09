import { type FocusEvent, type MouseEvent, type PointerEvent, type ReactNode, useEffect, useRef, useState } from 'react';

import type { NavigationArea } from './navigation';
import { MenuLink, MenuUnavailable } from './SideMenuItem';

interface SideMenuProps {
  readonly areas: readonly NavigationArea[];
  /** The group after the areas, such as «Gestão» and «Sair»; nothing when omitted. */
  readonly sessionSlot?: ReactNode;
}

/** The input that moved last: a pointer type (`mouse`, `touch`, `pen`) or `keyboard`. */
type Modality = string;

/**
 * The floating glass side menu (decisions, 2026-12-09): one vertical pill at the left edge, fixed
 * to the viewport and vertically centred, icons only while collapsed and each icon followed by
 * its name once expanded, over the content, which never reflows.
 *
 * It opens on a mouse hover and when focus enters it, and closes when the mouse leaves, when
 * focus leaves and on Escape (focus stays put). On touch a tap on the pill toggles it, a tap on
 * a link closes it as the page changes, and a tap outside closes it. Every name is in the
 * accessibility tree in both states, so the width is presentation only.
 */
export function SideMenu({ areas, sessionSlot }: SideMenuProps) {
  const menuRef = useRef<HTMLElement>(null);
  const modality = useRef<Modality>('keyboard');
  const hovering = useRef(false);
  const [open, setOpen] = useState(false);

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

  const isTouch = () => modality.current === 'touch' || modality.current === 'pen';

  const handlePointerEnter = (event: PointerEvent) => {
    if (event.pointerType === 'mouse') {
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
    if (!isTouch()) {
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
    if (!isTouch()) {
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
    // The handlers only change how wide the pill is drawn: no content or control depends on them.
    <nav
      ref={menuRef}
      aria-label="Principal"
      data-expanded={open ? '' : undefined}
      onPointerEnter={handlePointerEnter}
      onPointerLeave={handlePointerLeave}
      onFocus={handleFocus}
      onBlur={handleBlur}
      onClick={handleClick}
      className={`group glass-menu fixed top-1/2 left-3 z-20 flex max-h-[calc(100dvh-1.5rem)] -translate-y-1/2 flex-col gap-1.5 overflow-x-hidden overflow-y-auto rounded-[2rem] p-2.5 transition-[width,background-color] duration-250 ease-out sm:left-5 ${open ? 'w-59' : 'w-16.5'}`}
    >
      <ul className="flex flex-col gap-1.5">
        {areas.map((area) => (
          <li key={area.label}>
            {area.to === null ? (
              <MenuUnavailable label={area.label} icon={area.icon} />
            ) : (
              <MenuLink to={area.to} label={area.label} icon={area.icon} />
            )}
          </li>
        ))}
      </ul>
      {sessionSlot}
    </nav>
  );
}
