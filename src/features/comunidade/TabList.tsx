import { useId } from 'react';
import { Link } from 'react-router';

import { Button } from '../../components/Button';
import { Tile } from '../../components/Tile';
import { BodyState, DiarySearchField, NewDot } from '../diarios/diaryParts';
import { DiaryIcon } from '../diarios/diaryIcons';
import { useCommunityTabs } from './api/communityApi';
import type { CommunityTab } from './api/communityContract';
import { groupTabs, lastMessageLine, matchingTabs, unbrokenName } from './communityText';
import { tabPath } from './comunidadePaths';

interface TabListProps {
  /** What is typed in «Buscar abas»; the tabs are filtered here, with no request. */
  readonly search: string;
  readonly onSearch: (search: string) => void;
  /** The tab open beside the list (from `md`), marked in it. */
  readonly selectedId: string | undefined;
  readonly className?: string;
}

/**
 * The tabs' tile (docs/specs/community.md, «Screens»; version C, approved by the owner on
 * 2026-12-23): «Comunidade», «Buscar abas», and the tabs under their groups' small upper-case
 * headings, each a small card in two columns with its name, its last message in at most two
 * lines, the gold dot of news and the gold pin of «Fixar no início». From `md` it takes the five
 * left columns and its cards scroll inside it; below `md` it is a screen of its own.
 */
export function TabList({ search, onSearch, selectedId, className = '' }: TabListProps) {
  const titleId = useId();
  const tabs = useCommunityTabs();

  return (
    <Tile tone="deep-green" labelledBy={titleId} className={className}>
      <div className="flex min-h-11 items-center gap-2.5">
        <h2 id={titleId} tabIndex={-1} className="flex-1 text-card-title font-bold">
          Comunidade
        </h2>
      </div>
      <div className="flex flex-none" role="search">
        <DiarySearchField label="Buscar abas" placeholder="Buscar abas" value={search} onChange={onSearch} />
      </div>
      <div className="-mx-2 flex min-h-80 flex-col px-2 md:min-h-0 md:flex-1 md:scroll-inside">
        {tabs.isPending ? (
          <BodyState role="status" icon={<DiaryIcon name="chat" />} title="Carregando abas…" />
        ) : tabs.isError ? (
          <BodyState
            role="alert"
            icon={<DiaryIcon name="alert" />}
            title="Não foi possível carregar as abas."
            hint="Tente de novo em alguns segundos."
          >
            <Button
              variant="secondary"
              onClick={() => {
                void tabs.refetch();
              }}
            >
              Tentar novamente
            </Button>
          </BodyState>
        ) : (
          <TabGroups
            tabs={tabs.data}
            search={search}
            selectedId={selectedId}
            onClearSearch={() => {
              onSearch('');
            }}
          />
        )}
      </div>
    </Tile>
  );
}

function TabGroups({
  tabs,
  search,
  selectedId,
  onClearSearch,
}: {
  readonly tabs: readonly CommunityTab[];
  readonly search: string;
  readonly selectedId: string | undefined;
  readonly onClearSearch: () => void;
}) {
  const shown = matchingTabs(tabs, search);

  if (tabs.length === 0) {
    return <BodyState role="status" icon={<DiaryIcon name="chat" />} title="Nenhuma aba aberta para a sua conta." />;
  }
  if (shown.length === 0) {
    return (
      <BodyState role="status" icon={<DiaryIcon name="search" />} title="Nenhuma aba com esse nome.">
        <Button variant="secondary" onClick={onClearSearch}>
          Limpar busca
        </Button>
      </BodyState>
    );
  }
  return (
    <div className="flex flex-col gap-3 pb-1">
      {groupTabs(shown).map((group) => (
        <TabGroup key={group.id} name={group.name} tabs={group.tabs} selectedId={selectedId} />
      ))}
    </div>
  );
}

function TabGroup({
  name,
  tabs,
  selectedId,
}: {
  readonly name: string;
  readonly tabs: readonly CommunityTab[];
  readonly selectedId: string | undefined;
}) {
  const headingId = useId();

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-1.5">
      <h3 id={headingId} className="px-2 text-[0.8125rem] font-semibold tracking-wide text-green-gray uppercase">
        {name}
      </h3>
      <ul aria-labelledby={headingId} className="grid grid-cols-2 gap-1.5">
        {tabs.map((tab) => (
          <li key={tab.id} className="min-w-0">
            <TabCard tab={tab} selected={tab.id === selectedId} />
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * A tab's card, the whole card a link. The open tab has the lighter fill: selection is a change
 * of background only, never a coloured ring (decisions, 2026-12-11). Its dot goes once opened.
 */
function TabCard({ tab, selected }: { readonly tab: CommunityTab; readonly selected: boolean }) {
  return (
    <Link
      to={tabPath(tab.id)}
      aria-current={selected ? 'page' : undefined}
      className={`flex h-full min-h-22 flex-col justify-between gap-1 rounded-[1.375rem] border border-transparent px-3.5 py-3 -outline-offset-2 max-md:px-3 ${selected ? 'bg-off-white/14 forced-colors:border-2 forced-colors:border-[Highlight]' : 'bg-plant-black/28 hover:bg-plant-black/44'}`}
    >
      <span className="flex items-start gap-1">
        <span className="min-w-0 flex-1 leading-snug font-semibold wrap-break-word max-md:text-[0.9375rem]">{unbrokenName(tab.name)}</span>
        {tab.pinned && (
          <span className="mt-0.5 flex-none text-og-gold" title="Fixada no início">
            <DiaryIcon name="pin" size={16} />
            <span className="sr-only">, fixada no início</span>
          </span>
        )}
        {tab.hasNew && !selected && (
          <span className="mt-1.5 flex flex-none">
            <NewDot />
          </span>
        )}
      </span>
      <span className="line-clamp-2 text-[0.8125rem] leading-snug wrap-anywhere text-green-gray">{lastMessageLine(tab)}</span>
    </Link>
  );
}
