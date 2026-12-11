import { type RefObject, useId, useRef } from 'react';
import { Link } from 'react-router';

import { Button } from '../../components/Button';
import { fieldFillClasses } from '../../components/fieldErrorClasses';
import { Tile } from '../../components/Tile';
import { useReachEdge } from '../../lib/useReachEdge';
import { type DiaryScope, formatDiaryDay, listedDiaries, useDiaryList } from './api/diariesApi';
import type { Diary } from './api/diariesContract';
import { BodyState, Chip, DiaryChips, NewDot } from './diaryParts';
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
  const searchId = useId();
  const list = useDiaryList(scope, query);
  const diaries = listedDiaries(list.data);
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
    <Tile tone="deep-green" labelledBy={titleId} className={className}>
      <div className="flex flex-wrap items-center gap-2.5">
        <h2 id={titleId} tabIndex={-1} className="flex-1 text-card-title font-bold">
          Diários
        </h2>
        <button
          ref={newDiaryRef}
          type="button"
          onClick={onNewDiary}
          className="inline-flex h-11 flex-none cursor-pointer items-center gap-2 rounded-[1.375rem] border border-transparent bg-success-green px-4 text-button font-semibold whitespace-nowrap text-plant-black hover:bg-botanical-green"
        >
          <DiaryIcon name="plus" />
          Novo diário
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-2.5" role="search">
        <div className="relative min-w-0 flex-[1_1_13.75rem]">
          <label htmlFor={searchId} className="sr-only">
            Buscar diários
          </label>
          <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-plant-black">
            <DiaryIcon name="search" />
          </span>
          <input
            id={searchId}
            type="search"
            value={search}
            placeholder="Buscar diários"
            autoComplete="off"
            enterKeyHint="search"
            onChange={(event) => {
              onSearch(event.currentTarget.value);
            }}
            className={`h-11 w-full min-w-0 rounded-[1.375rem] pr-4 pl-11 ${fieldFillClasses}`}
          />
        </div>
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
  readonly selectedId: string | undefined;
  readonly endRef: RefObject<HTMLLIElement | null>;
  readonly onClearSearch: () => void;
}

function ListBody({ list, diaries, scope, query, selectedId, endRef, onClearSearch }: ListBodyProps) {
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
        hint="Comece o seu em «Novo diário»: dê um nome, diga as genéticas e escolha se ele fica só para membros ou público por link."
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
    <Link
      to={diaryPath(diary.id)}
      aria-current={selected ? 'page' : undefined}
      className={`flex min-h-18 items-center gap-3 rounded-[1.375rem] border border-transparent py-3 pr-3 pl-4 -outline-offset-2 ${selected ? 'bg-off-white/14 shadow-[inset_0_0_0_2px_color-mix(in_srgb,var(--color-og-gold)_60%,transparent)] forced-colors:border-[Highlight] forced-colors:border-2' : 'bg-plant-black/28 hover:bg-plant-black/44'}`}
    >
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex items-start justify-between gap-2">
          <span className="min-w-0 text-sm wrap-break-word">
            @{diary.owner.nickname} · <time dateTime={diary.lastActivityAt}>{formatDiaryDay(diary.lastActivityAt)}</time>
          </span>
          {diary.pinned && (
            <Chip tone="gold" size="sm">
              <DiaryIcon name="pin" size={16} />
              <span className="max-lg:sr-only">Fixado</span>
            </Chip>
          )}
        </span>
        <span className="flex items-center gap-2">
          <span className="min-w-0 text-[1.0625rem] font-semibold wrap-break-word">{diary.title}</span>
          {diary.hasNew && <NewDot />}
        </span>
        <span className="mt-1.5 flex flex-wrap gap-1.5">
          <DiaryChips strains={diary.strains} visibility={diary.visibility} />
        </span>
      </span>
    </Link>
  );
}
