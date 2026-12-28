import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router';

import { PageTitle } from '../../components/PageTitle';
import { ToastProvider } from '../../components/Toast';
import { useMediaQuery } from '../../lib/useMediaQuery';
import { useCommunityTab, useCommunityTabs } from './api/communityApi';
import { comunidadePath, tabPath } from './comunidadePaths';
import { TabList } from './TabList';
import { TabPanel } from './TabPanel';

/** The side-by-side layout, from `md` (48rem), as the shell's. */
const wideQuery = '(min-width: 48rem)';

/**
 * Comunidade (docs/specs/community.md; version C, approved by the owner on 2026-12-23), the
 * layout of Diários: from `md` the tabs (five columns) and the open tab (seven) side by side, as
 * tall as the window, with no page scroll; `/comunidade` opens the first tab there. Below `md` the
 * tabs and a tab are separate screens, `/comunidade` and `/comunidade/:tabId`, and the tab takes
 * the window's height between the banner and the menu bar, its feed scrolling inside it.
 */
export function CommunityPage() {
  const { tabId } = useParams();
  const navigate = useNavigate();
  const wide = useMediaQuery(wideQuery, true);
  const [search, setSearch] = useState('');
  const tabs = useCommunityTabs();
  const first = tabs.data?.[0];
  const open = useCommunityTab(tabId);

  // From `md`, `/comunidade` shows the first tab beside the list.
  useEffect(() => {
    if (wide && tabId === undefined && first !== undefined) {
      void navigate(tabPath(first.id), { replace: true });
    }
  }, [wide, tabId, first, navigate]);

  const title = tabId !== undefined && open.data !== undefined ? `${open.data.name} · Comunidade · OGLAB` : 'Comunidade · OGLAB';
  const showList = wide || tabId === undefined;
  const showTab = wide || tabId !== undefined;

  return (
    <ToastProvider>
      <title>{title}</title>
      <PageTitle className="sr-only" focusPath={wide ? comunidadePath : (tabId ?? comunidadePath)}>
        Comunidade
      </PageTitle>
      {/* Below `md` the tab alone fills the window down to the menu bar: it takes back the room
          `main` keeps under a page that scrolls. */}
      <div
        className={`mt-6 flex flex-col gap-2.5 md:mt-0 md:grid md:min-h-0 md:flex-1 md:grid-cols-12 md:grid-rows-[minmax(0,1fr)] ${showList ? '' : 'max-md:-mb-16'}`}
      >
        {showList && (
          <TabList search={search} onSearch={setSearch} selectedId={wide ? tabId : undefined} className="md:col-span-5 md:min-h-0" />
        )}
        {showTab && (
          <TabPanel
            tabId={tabId}
            standalone={!wide}
            className="[--diary-chrome:12rem] max-md:h-[calc(100dvh-var(--beta-h,0px)-var(--diary-chrome))] sm:[--diary-chrome:12.5rem] md:col-span-7 md:min-h-0"
          />
        )}
      </div>
    </ToastProvider>
  );
}
