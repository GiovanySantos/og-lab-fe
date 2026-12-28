import { type RefObject, useId, useRef } from 'react';

import { Button } from '../../components/Button';
import { phoneBleedClasses } from '../../components/conversationScreen';
import { Tile } from '../../components/Tile';
import { mayAct, useMyAccess } from '../access/accessApi';
import { useReachEdge } from '../../lib/useReachEdge';
import { type DiaryScope, listedDiaries, useDiaryList } from './api/diariesApi';
import type { Diary } from './api/diariesContract';
import { BodyState, Chip, DiaryChips, DiaryRowLink, DiarySearchField, NewDot } from './diaryParts';
import { DiaryIcon } from './diaryIcons';
import { diaryPath } from './diaryPaths';

interface DiaryListProps {
  readonly scope: DiaryScope;
  readonly onScope: (scope: DiaryScope) => void;
  /** What is typed in the search field. */
  readonly search: string;
  readonly onSearch: (search: string) => void;
  /** The search sent, a moment after the typing stops. */
  readonly query: string;
  /** The diary open beside the list (from `md`), marked in it. */
  readonly selectedId: string | undefined;
  readonly onNewDiary: () => void;
  readonly newDiaryRef: RefObject<HTMLButtonElement | null>;
  readonly className?: string;
}

/** Whether this person may start a diary: `create-space` on Diários, from `GET /access/me`. */
type Creation = 'pending' | 'allowed' | 'denied';

const scopes: readonly { readonly value: DiaryScope; readonly label: string }[] = [
  { value: 'all', label: 'Todos' },
  { value: 'mine', label: 'Meus diários' },
];

/**
 * The list tile (docs/specs/diaries.md, «Search and the list»): the search, «Todos» and «Meus
 * diários», «Novo diário», and the diaries, newest activity first, loaded a page at a time as
 * the list scrolls. From `md` it takes the five left columns, as tall as the window allows, and
 * its rows scroll inside it; below `md` it is a screen of its own and the page scrolls.
 */
export function DiaryList({
  scope,
  onScope,
  search,
  onSearch,
  query,
  selectedId,
  onNewDiary,
  newDiaryRef,
  className = '',
}: DiaryListProps) {
  const titleId = useId();
  const list = useDiaryList(scope, query);
  const diaries = listedDiaries(list.data);
  const access = useMyAccess();
  // A failed reading shows no «Novo diário»: og-lab-be would refuse a diary without `create-space` anyway.
  const creation: Creation =
    access.data === undefined ? (access.isError ? 'denied' : 'pending') : mayAct(access.data, 'diarios', 'create-space') ? 'allowed' : 'denied';
  const regionRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLLIElement>(null);

  useReachEdge(
    endRef,
    () => {
      if (!list.isFetchingNextPage) {
        void list.fetchNextPage();
      }
    },
    { enabled: list.hasNextPage, generation: list.data?.pages.length ?? 0 },
  );

  return (
    <Tile tone="deep-green" labelledBy={titleId} className={`${phoneBleedClasses} ${className}`}>
      <div className="flex min-h-11 flex-wrap items-center gap-2.5">
        {/* Below `md` the top bar already shows «Diários». */}
        <h2 id={titleId} tabIndex={-1} className="flex-1 text-card-title font-bold max-md:sr-only">
          Diários
        </h2>
        {/* Only for whom `create-space` allows it (GET /access/me); while that reading is under way
            the button keeps its room, invisible, so the header never moves. */}
        {creation !== 'denied' && (
          <button
            ref={newDiaryRef}
            type="button"
            onClick={onNewDiary}
            aria-hidden={creation === 'pending' ? true : undefined}
            tabIndex={creation === 'pending' ? -1 : undefined}
            className={`${creation === 'pending' ? 'invisible ' : ''}ml-auto inline-flex h-11 flex-none cursor-pointer items-center gap-2 rounded-[1.375rem] border border-transparent bg-success-green px-4 text-button font-semibold whitespace-nowrap text-plant-black hover:bg-botanical-green`}
          >
            <DiaryIcon name="plus" />
            Novo diário
          </button>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2.5" role="search">
        <DiarySearchField label="Buscar diários" placeholder="Buscar diários" value={search} onChange={onSearch} />
        <div role="group" aria-label="Filtro" className="inline-flex flex-none gap-0.5 rounded-[1.375rem] bg-plant-black/35 p-0.75">
          {scopes.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              aria-pressed={scope === value}
              onClick={() => {
                onScope(value);
              }}
              className={`grid h-9.5 cursor-pointer items-center rounded-[1.1875rem] border border-transparent px-3.5 font-medium whitespace-nowrap ${scope === value ? 'bg-off-white font-semibold text-plant-black forced-colors:border-[CanvasText]' : 'hover:bg-off-white/10'}`}
            >
              {/* An invisible semibold copy keeps the button as wide in both states. */}
              <span className="col-start-1 row-start-1">{label}</span>
              <span aria-hidden="true" className="invisible col-start-1 row-start-1 font-semibold">
                {label}
              </span>
            </button>
          ))}
        </div>
      </div>
      <div ref={regionRef} className="flex min-h-80 flex-col md:min-h-0 md:flex-1 md:scroll-inside">
        <ListBody
          list={list}
          diaries={diaries}
          scope={scope}
          query={query}
          canCreate={creation === 'allowed'}
          selectedId={selectedId}
          endRef={endRef}
          onClearSearch={() => {
            onSearch('');
          }}
        />
      </div>
    </Tile>
  );
}

interface ListBodyProps {
  readonly list: ReturnType<typeof useDiaryList>;
  readonly diaries: readonly Diary[];
  readonly scope: DiaryScope;
  readonly query: string;
  readonly canCreate: boolean;
  readonly selectedId: string | undefined;
  readonly endRef: RefObject<HTMLLIElement | null>;
  readonly onClearSearch: () => void;
}

function ListBody({ list, diaries, scope, query, canCreate, selectedId, endRef, onClearSearch }: ListBodyProps) {
  if (list.isPending) {
    return <BodyState role="status" icon={<DiaryIcon name="leaf" />} title="Carregando diários…" />;
  }
  if (list.isError) {
    return (
      <BodyState
        role="alert"
        icon={<DiaryIcon name="alert" />}
        title="Não foi possível carregar os diários."
        hint="Tente de novo em alguns segundos."
      >
        <Button
          variant="secondary"
          onClick={() => {
            void list.refetch();
          }}
        >
          Tentar novamente
        </Button>
      </BodyState>
    );
  }
  if (diaries.length === 0) {
    return query !== '' ? (
      <BodyState
        role="status"
        icon={<DiaryIcon name="search" />}
        title={`Nenhum diário encontrado para "${query}".`}
        hint="Tente outro @apelido, nome ou genética."
      >
        <Button variant="secondary" onClick={onClearSearch}>
          Limpar busca
        </Button>
      </BodyState>
    ) : (
      <BodyState
        role="status"
        icon={<DiaryIcon name="leaf" />}
        title={scope === 'mine' ? 'Você ainda não tem diários.' : 'Nenhum diário ainda.'}
        hint={
          canCreate
            ? 'Comece o seu em «Novo diário»: dê um nome, diga as genéticas e escolha se ele fica só para membros ou público por link.'
            : 'Os diários dos membros vão aparecer aqui.'
        }
      />
    );
  }
  return (
    <>
      <p role="status" className="sr-only">
        {diaries.length === 1 ? '1 diário' : `${String(diaries.length)} diários`}
        {list.hasNextPage ? ', role para ver mais' : ''}
      </p>
      <ul aria-label="Lista de diários" className="flex flex-col gap-2 md:pr-1">
        {diaries.map((diary) => (
          <li key={diary.id}>
            <DiaryRow diary={diary} selected={diary.id === selectedId} />
          </li>
        ))}
        <li ref={endRef} aria-hidden={!list.isFetchingNextPage} className="flex min-h-6 items-center justify-center text-sm">
          {list.isFetchingNextPage ? 'Carregando mais diários…' : ''}
        </li>
      </ul>
    </>
  );
}

function DiaryRow({ diary, selected }: { readonly diary: Diary; readonly selected: boolean }) {
  return (
    <DiaryRowLink
      to={diaryPath(diary.id)}
      selected={selected}
      title={diary.title}
      nickname={diary.owner.nickname}
      lastActivityAt={diary.lastActivityAt}
      badge={
        diary.pinned && (
          <Chip tone="gold" size="sm">
            <DiaryIcon name="pin" size={16} />
            <span className="max-lg:sr-only">Fixado</span>
          </Chip>
        )
      }
      mark={diary.hasNew && <NewDot />}
      chips={<DiaryChips strains={diary.strains} />}
    />
  );
}
