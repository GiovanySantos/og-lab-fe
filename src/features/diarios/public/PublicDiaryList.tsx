import { type RefObject, useId, useRef } from 'react';

import { Button } from '../../../components/Button';
import { Tile } from '../../../components/Tile';
import { useReachEdge } from '../../../lib/useReachEdge';
import { BodyState, DiaryRowLink, DiarySearchField, StrainChips } from '../diaryParts';
import { DiaryIcon } from '../diaryIcons';
import { listedPublicDiaries, usePublicDiaryList } from './publicDiariesApi';
import type { PublicDiary } from './publicDiariesContract';
import { isPublicRateLimited } from './publicDiariesContract';
import { publicDiaryPath } from './publicPaths';

interface PublicDiaryListProps {
  readonly search: string;
  readonly onSearch: (search: string) => void;
  readonly query: string;
  readonly selectedId: string | undefined;
  readonly className?: string;
}

/**
 * The public list tile: «Diários públicos», the search, and the public diaries, newest activity
 * first, a page at a time as the list scrolls. Each row shows only «@apelido · dd/mm/aaaa», the
 * name and the strains, and links to that diary's public page, the only place it leads.
 */
export function PublicDiaryList({ search, onSearch, query, selectedId, className = '' }: PublicDiaryListProps) {
  const titleId = useId();
  const list = usePublicDiaryList(query);
  const diaries = listedPublicDiaries(list.data);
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
      <div className="flex min-h-11 items-center">
        <h2 id={titleId} tabIndex={-1} className="flex-1 text-card-title font-bold">
          Diários públicos
        </h2>
      </div>
      <div className="flex" role="search">
        <DiarySearchField label="Buscar diários públicos" placeholder="Buscar diários" value={search} onChange={onSearch} />
      </div>
      <div className="flex min-h-80 flex-col md:min-h-0 md:flex-1 md:scroll-inside">
        <ListBody
          list={list}
          diaries={diaries}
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
  readonly list: ReturnType<typeof usePublicDiaryList>;
  readonly diaries: readonly PublicDiary[];
  readonly query: string;
  readonly selectedId: string | undefined;
  readonly endRef: RefObject<HTMLLIElement | null>;
  readonly onClearSearch: () => void;
}

function ListBody({ list, diaries, query, selectedId, endRef, onClearSearch }: ListBodyProps) {
  if (list.isPending) {
    return <BodyState role="status" icon={<DiaryIcon name="leaf" />} title="Carregando diários…" />;
  }
  if (list.isError) {
    return (
      <BodyState
        role="alert"
        icon={<DiaryIcon name="alert" />}
        title="Não foi possível carregar os diários."
        hint={
          isPublicRateLimited(list.error)
            ? 'Muitas visitas seguidas. Aguarde um minuto e tente de novo.'
            : 'Tente de novo em alguns segundos.'
        }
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
        title="Nenhum diário público ainda."
        hint="Os diários que os membros abrirem ao público vão aparecer aqui."
      />
    );
  }
  return (
    <>
      <p role="status" className="sr-only">
        {diaries.length === 1 ? '1 diário' : `${String(diaries.length)} diários`}
        {list.hasNextPage ? ', role para ver mais' : ''}
      </p>
      <ul aria-label="Lista de diários públicos" className="flex flex-col gap-2 md:pr-1">
        {diaries.map((diary) => (
          <li key={diary.id}>
            <DiaryRowLink
              to={publicDiaryPath(diary.id)}
              selected={diary.id === selectedId}
              title={diary.title}
              nickname={diary.owner.nickname}
              lastActivityAt={diary.lastActivityAt}
              chips={<StrainChips strains={diary.strains} />}
            />
          </li>
        ))}
        <li ref={endRef} aria-hidden={!list.isFetchingNextPage} className="flex min-h-6 items-center justify-center text-sm">
          {list.isFetchingNextPage ? 'Carregando mais diários…' : ''}
        </li>
      </ul>
    </>
  );
}
