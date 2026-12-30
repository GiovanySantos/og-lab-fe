import { type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { NavLink, useLocation } from 'react-router';

import { useSession } from '../../features/auth/useSession';
import { signOutFailureMessage, useSignOut } from '../../features/auth/useSignOut';
import { dadosPaths } from '../../features/dados/dadosPaths';
import { untriagedLabel } from '../../features/gestao/bugs/bugFormat';
import { useUntriagedBugCount } from '../../features/gestao/bugs/bugsApi';
import { gestaoPath } from '../../features/gestao/gestaoPaths';
import { useInstallOffer } from '../../features/instalar/useInstallOffer';
import { profilePath } from '../../features/perfil/profilePath';
import { CountBadge, CountNote } from './CountBadge';
import { MenuIcon, type MenuIconName } from './MenuIcon';
import { type NavigationArea, phoneTabLabels } from './navigation';

const tabClasses =
  'flex min-h-14 min-w-0 flex-1 cursor-pointer flex-col items-center justify-center gap-0.5 text-[0.6875rem] leading-[1.1] font-medium text-off-white focus-visible:-outline-offset-2';

/** The icon's pill, tinted gold under the current tab. */
function TabIcon({ name, current, children }: { readonly name: MenuIconName; readonly current: boolean; readonly children?: ReactNode }) {
  return (
    <span
      className={`relative flex h-7.5 w-14 items-center justify-center rounded-full ${current ? 'menu-current-fill inset-ring inset-ring-og-gold/45 forced-colors:outline-2 forced-colors:outline-solid' : ''}`}
    >
      <MenuIcon name={name} />
      {children}
    </span>
  );
}

/** Whether `pathname` is `path` or a page under it. */
function isUnder(pathname: string, path: string): boolean {
  return path === '/' ? pathname === '/' : pathname === path || pathname.startsWith(`${path}/`);
}

interface PhoneTabBarProps {
  readonly areas: readonly NavigationArea[];
}

/**
 * The main navigation below `md` (owner, 2026-12-28, replacing the bar that scrolled sideways):
 * a bar on the window's bottom edge with four tabs, Início, Diários, Discussões and Comunidade,
 * and «Mais», which opens a sheet with the other areas, «Perfil», «Gestão» and «Dados» for an
 * admin, and «Sair». The beta reports that wait for triage are counted on «Mais» and on «Gestão»
 * inside it, for an admin (`useUntriagedBugCount`). It is hidden while a conversation holds the full screen (`phone-full`).
 */
export function PhoneTabBar({ areas }: PhoneTabBarProps) {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const moreRef = useRef<HTMLButtonElement>(null);
  const untriagedNoteId = useId();
  const untriaged = useUntriagedBugCount() ?? 0;
  const tabs = phoneTabLabels.flatMap((label) => areas.filter((area) => area.label === label));
  const others = areas.filter((area) => !phoneTabLabels.includes(area.label));
  const inMore =
    !tabs.some((tab) => tab.to !== null && isUnder(pathname, tab.to)) &&
    [...others.map((area) => area.to), profilePath, gestaoPath, '/dados'].some((path) => path !== null && isUnder(pathname, path));

  return (
    <nav
      aria-label="Principal"
      className="fixed inset-x-0 bottom-0 z-20 flex border-t border-off-white/12 bg-oglab-green px-1 pt-0.5 pb-[calc(0.25rem+env(safe-area-inset-bottom))] md:hidden max-md:phone-full:hidden"
    >
      <ul className="flex min-w-0 flex-1">
        {tabs.map((tab) => (
          <li key={tab.label} className="flex min-w-0 flex-1">
            {tab.to === null ? (
              <span className={`${tabClasses} text-green-gray`}>
                <TabIcon name={tab.icon} current={false} />
                {tab.label}
                <span className="sr-only">Em breve</span>
              </span>
            ) : (
              <NavLink to={tab.to} end={tab.to === '/'} className={({ isActive }) => `${tabClasses} ${isActive ? 'font-semibold text-og-gold' : ''}`}>
                {({ isActive }) => (
                  <>
                    <TabIcon name={tab.icon} current={isActive} />
                    {tab.label}
                  </>
                )}
              </NavLink>
            )}
          </li>
        ))}
        <li className="flex min-w-0 flex-1">
          <button
            ref={moreRef}
            type="button"
            aria-haspopup="dialog"
            aria-expanded={open}
            aria-current={inMore ? 'page' : undefined}
            aria-describedby={untriaged > 0 ? untriagedNoteId : undefined}
            className={`${tabClasses} ${inMore ? 'font-semibold text-og-gold' : ''}`}
            onClick={() => {
              setOpen(true);
            }}
          >
            <TabIcon name="more" current={inMore}>
              {untriaged > 0 && <CountBadge count={untriaged} />}
            </TabIcon>
            Mais
          </button>
          {untriaged > 0 && <CountNote id={untriagedNoteId}>{`Gestão: ${untriagedLabel(untriaged)}`}</CountNote>}
        </li>
      </ul>
      {open && (
        <MoreSheet
          areas={others}
          untriaged={untriaged}
          onClose={() => {
            setOpen(false);
            moreRef.current?.focus();
          }}
        />
      )}
    </nav>
  );
}

const sheetItemClasses =
  'flex min-h-13 w-full cursor-pointer items-center gap-3 rounded-2xl bg-forest-green px-3.5 text-left text-base text-off-white hover:bg-off-white/10 focus-visible:-outline-offset-2';

/**
 * «Mais»: a sheet over the bottom of the window (a native modal `<dialog>`, so the page behind is
 * inert), with the areas that have no tab in a grid of three, then «Instalar o app» on a phone
 * that can install it (`useInstallOffer`), «Perfil» and «Sair». Escape,
 * a tap on the backdrop and «Fechar» close it, and following a link closes it as the page changes.
 */
function MoreSheet({
  areas,
  untriaged,
  onClose,
}: {
  readonly areas: readonly NavigationArea[];
  readonly untriaged: number;
  readonly onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const untriagedNoteId = useId();
  const titleId = useId();
  const emailId = useId();
  const signOutId = useId();
  const { state } = useSession();
  const { pending, failures, signOut } = useSignOut();
  const { pathname } = useLocation();
  const [openedAt] = useState(pathname);
  const installOffer = useInstallOffer();

  useEffect(() => {
    const dialog = ref.current;
    if (dialog !== null && !dialog.open) {
      dialog.showModal();
    }
  }, []);

  // A link followed inside the sheet changes the page: the sheet closes.
  useEffect(() => {
    if (pathname !== openedAt) {
      onClose();
    }
  }, [pathname, openedAt, onClose]);

  const admin = state.status === 'signedIn' && state.user.isAdmin;
  const gridItems: readonly { readonly label: string; readonly to: string | null; readonly icon: MenuIconName; readonly count?: number }[] = [
    ...areas,
    ...(admin
      ? [
          { label: 'Gestão', to: gestaoPath, icon: 'settings' as const, count: untriaged },
          { label: 'Dados', to: dadosPaths.health, icon: 'dice' as const },
        ]
      : []),
  ];

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === ref.current) {
          onClose();
        }
      }}
      className="m-0 mt-auto max-h-[calc(100dvh-2rem)] w-full max-w-none overflow-y-auto rounded-t-3xl border-t border-transparent bg-oglab-green px-3.5 pt-2 pb-[calc(1rem+env(safe-area-inset-bottom))] text-off-white backdrop:bg-plant-black/72"
    >
      <div className="flex items-center justify-between gap-2 pb-2">
        <h2 id={titleId} className="pl-1 text-card-title font-bold">
          Mais
        </h2>
        <button
          type="button"
          aria-label="Fechar"
          className="flex size-11 cursor-pointer items-center justify-center rounded-full hover:bg-off-white/10"
          onClick={onClose}
        >
          <MenuIcon name="close" />
        </button>
      </div>
      <ul className="grid grid-cols-3 gap-2">
        {gridItems.map((item) => (
          <li key={item.label}>
            {item.to === null ? (
              <span className="flex h-23 flex-col items-center justify-center gap-1 rounded-2xl bg-forest-green text-center text-sm font-semibold text-green-gray">
                <MenuIcon name={item.icon} />
                {item.label}
                <span className="text-xs font-normal">Em breve</span>
              </span>
            ) : (
              <NavLink
                to={item.to}
                aria-describedby={item.count !== undefined && item.count > 0 ? untriagedNoteId : undefined}
                className={({ isActive }) =>
                  `flex h-23 flex-col items-center justify-center gap-1.5 rounded-2xl text-center text-sm font-semibold focus-visible:-outline-offset-2 ${isActive ? 'menu-current-fill text-og-gold inset-ring inset-ring-og-gold/45' : 'bg-forest-green text-off-white hover:bg-off-white/10'}`
                }
              >
                <span className="relative flex">
                  <MenuIcon name={item.icon} />
                  {item.count !== undefined && item.count > 0 && <CountBadge count={item.count} />}
                </span>
                {item.label}
              </NavLink>
            )}
            {item.count !== undefined && item.count > 0 && <CountNote id={untriagedNoteId}>{untriagedLabel(item.count)}</CountNote>}
          </li>
        ))}
      </ul>
      <ul className="mt-2 flex flex-col gap-2">
        {installOffer.platform !== null && (
          <li>
            <button type="button" className={sheetItemClasses} onClick={installOffer.install}>
              <MenuIcon name="install" />
              Instalar o app
            </button>
            {installOffer.steps}
          </li>
        )}
        <li>
          <NavLink to={profilePath} className={({ isActive }) => `${sheetItemClasses} ${isActive ? 'font-semibold text-og-gold' : ''}`}>
            <MenuIcon name="profile" />
            Perfil
          </NavLink>
        </li>
        {state.status === 'signedIn' && (
          <li>
            <button type="button" aria-labelledby={signOutId} aria-describedby={emailId} className={sheetItemClasses} onClick={signOut}>
              <MenuIcon name="signOut" />
              <span className="flex min-w-0 flex-col">
                <span id={signOutId}>{pending ? 'Saindo…' : 'Sair'}</span>
                <span id={emailId} className="text-xs wrap-anywhere text-green-gray">
                  <span className="sr-only">Conectado como</span> {state.user.email}
                </span>
              </span>
            </button>
          </li>
        )}
      </ul>
      {failures > 0 && !pending && (
        <p key={failures} role="alert" className="mt-2 rounded-2xl bg-alert-surface px-4 py-2 text-sm">
          {signOutFailureMessage}
        </p>
      )}
    </dialog>
  );
}
