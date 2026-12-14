import { useId, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';

import { Button } from '../../components/Button';
import { PageTitle } from '../../components/PageTitle';
import { Tile, TilePlaceholder } from '../../components/Tile';
import { ToastProvider } from '../../components/Toast';
import { useDebouncedSearch } from '../../lib/useDebounced';
import { useReachEdge } from '../../lib/useReachEdge';
import { BodyState, DiarySearchField } from '../diarios/diaryParts';
import { DiaryIcon } from '../diarios/diaryIcons';
import { type DiscussionFilter, findForum, listedDiscussions, useDiscussionList, useForums } from './api/discussionsApi';
import type { Forum } from './api/discussionsContract';
import { DiscussionRow } from './discussionParts';
import { discussionCount } from './discussionText';
import { discussionPath, discussoesPath, forumPath, topicPath } from './discussoesPaths';
import { NewDiscussionDialog } from './NewDiscussionDialog';

const filters: readonly { readonly value: DiscussionFilter; readonly label: string }[] = [
  { value: 'all', label: 'Todas' },
  { value: 'unanswered', label: 'Sem resposta' },
  { value: 'resolved', label: 'Resolvidas' },
  { value: 'mine', label: 'Minhas' },
];

/**
 * A forum's list, or one topic of it (canvas `DiscussoesBTema`, `DiscussoesBTemaCelular`): the
 * header with the count, the search and «Nova discussão», the list with the filters «Todas»,
 * «Sem resposta», «Resolvidas» and «Minhas», and beside it the forum's topics and the other
 * forums. No «‹ Dúvidas» button (owner, 2026-12-13): the topics and the menu lead back.
 */
export function DiscussionListPage() {
  const { forum: forumId, topic: topicId } = useParams();
  const forums = useForums();
  const forum = findForum(forums.data, forumId);
  const topic = forum?.topics.find((item) => item.id === topicId);
  const missing = forums.isSuccess && (forum === undefined || (topicId !== undefined && topic === undefined));
  const name = topic?.name ?? forum?.name;

  return (
    <ToastProvider>
      <title>{name === undefined ? 'Discussões · OGLAB' : `${name} · Discussões · OGLAB`}</title>
      <PageTitle className="sr-only" focusPath={`${forumId ?? ''}/${topicId ?? ''}`}>
        {name ?? 'Discussões'}
      </PageTitle>
      {forums.isError || missing ? (
        <Tile tone="dark" label="Discussões" className="mt-6 md:mt-0">
          {missing ? (
            <BodyState
              role="alert"
              icon={<DiaryIcon name="alert" />}
              title="Este fórum não existe ou você não tem acesso a ele."
            >
              <Link to={discussoesPath} className="font-semibold text-success-green underline-offset-4 hover:underline">
                Ir para Discussões
              </Link>
            </BodyState>
          ) : (
            <BodyState
              role="alert"
              icon={<DiaryIcon name="alert" />}
              title="Não foi possível carregar as discussões."
              hint="Tente de novo em alguns segundos."
            >
              <Button
                variant="secondary"
                onClick={() => {
                  void forums.refetch();
                }}
              >
                Tentar novamente
              </Button>
            </BodyState>
          )}
        </Tile>
      ) : forum === undefined ? (
        <div role="status" className="mt-6 flex flex-col gap-2.5 md:mt-0">
          <span className="sr-only">Carregando…</span>
          <TilePlaceholder className="h-20" />
          <TilePlaceholder className="h-80" />
        </div>
      ) : (
        <ForumList key={`${forum.id}/${topic?.id ?? ''}`} forum={forum} topicId={topic?.id} forums={forums.data ?? []} />
      )}
    </ToastProvider>
  );
}

function ForumList({
  forum,
  topicId,
  forums,
}: {
  readonly forum: Forum;
  readonly topicId: string | undefined;
  readonly forums: readonly Forum[];
}) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const listTitleId = useId();
  const [search, setSearch] = useState(params.get('q') ?? '');
  const q = useDebouncedSearch(search);
  const [filter, setFilter] = useState<DiscussionFilter>('all');
  const [creating, setCreating] = useState(false);
  const regionRef = useRef<HTMLUListElement>(null);
  const endRef = useRef<HTMLLIElement>(null);
  const topic = forum.topics.find((item) => item.id === topicId);
  const name = topic?.name ?? forum.name;
  const count = topic?.discussionCount ?? forum.discussionCount;
  const list = useDiscussionList({ forum: forum.id, topic: topicId ?? null, filter, q });
  const discussions = listedDiscussions(list.data);
  const others = forums.filter((item) => item.id !== forum.id);
  const creatable = forums.filter((item) => item.canCreate);

  useReachEdge(
    endRef,
    () => {
      if (!list.isFetchingNextPage) {
        void list.fetchNextPage();
      }
    },
    { enabled: list.hasNextPage, root: regionRef, generation: list.data?.pages.length ?? 0 },
  );

  return (
    <div className="mt-6 flex flex-col gap-2.5 md:mt-0 md:grid md:min-h-0 md:flex-1 md:grid-cols-12 md:grid-rows-[auto_minmax(0,1fr)]">
      <Tile tone="green" label="Tema" className="md:col-span-12 md:flex-row md:flex-wrap md:items-center md:gap-4 md:py-3.5">
        <div className="flex min-w-0 flex-col">
          <span aria-hidden="true" className="text-card-title font-bold wrap-break-word">
            {name}
          </span>
          <span className="text-sm text-off-white/85">{discussionCount(count)}</span>
        </div>
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2 md:justify-end">
          <DiarySearchField
            label="Buscar discussões"
            placeholder={`Buscar em ${name} por título ou @apelido`}
            value={search}
            onChange={setSearch}
          />
          {forum.canCreate && (
            <Button
              variant="primary"
              className="gap-2"
              onClick={() => {
                setCreating(true);
              }}
            >
              <DiaryIcon name="plus" />
              Nova discussão
            </Button>
          )}
        </div>
      </Tile>
      <Tile tone="deep-green" labelledBy={listTitleId} className="md:col-span-8 md:min-h-0">
        <h2 id={listTitleId} className="sr-only">
          Discussões de {name}
        </h2>
        <div role="group" aria-label="Situação" className="flex flex-wrap gap-1.5">
          {filters.map((item) => (
            <button
              key={item.value}
              type="button"
              aria-pressed={item.value === filter}
              onClick={() => {
                setFilter(item.value);
              }}
              className={`inline-flex min-h-11 cursor-pointer items-center rounded-[1.375rem] border border-transparent px-4 text-sm ${item.value === filter ? 'bg-off-white font-semibold text-plant-black' : 'bg-plant-black/28 hover:bg-plant-black/44'} forced-colors:aria-pressed:border-[Highlight]`}
            >
              {item.label}
            </button>
          ))}
        </div>
        {list.isPending ? (
          <div role="status" className="flex flex-col gap-2">
            <span className="sr-only">Carregando discussões…</span>
            <TilePlaceholder className="h-16" />
            <TilePlaceholder className="h-16" />
            <TilePlaceholder className="h-16" />
          </div>
        ) : list.isError ? (
          <BodyState
            role="alert"
            icon={<DiaryIcon name="alert" />}
            title="Não foi possível carregar as discussões."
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
        ) : discussions.length === 0 ? (
          q !== '' ? (
            <BodyState
              role="status"
              icon={<DiaryIcon name="search" />}
              title={`Nenhuma discussão encontrada para «${q}».`}
              hint="Tente outras palavras ou um @apelido."
            />
          ) : (
            <BodyState role="status" icon={<DiaryIcon name="chat" />} title="Ainda não há discussões. Comece a primeira." />
          )
        ) : (
          <ul ref={regionRef} aria-label={`Discussões de ${name}`} className="flex min-h-0 flex-col gap-2 md:scroll-inside">
            {discussions.map((discussion) => (
              <li key={discussion.id}>
                <DiscussionRow discussion={discussion} />
              </li>
            ))}
            <li ref={endRef} role="status" className="min-h-1 text-center text-sm text-green-gray">
              {list.isFetchingNextPage ? 'Carregando mais discussões…' : ''}
            </li>
          </ul>
        )}
      </Tile>
      <Tile tone="dark" labelledBy={`${listTitleId}-temas`} as="section" className="md:col-span-4 md:min-h-0">
        <h2 id={`${listTitleId}-temas`} className="text-card-title font-bold">
          {forum.topics.length > 0 ? `Temas de ${forum.name}` : 'Fóruns'}
        </h2>
        {forum.topics.length > 0 && (
          <nav aria-label="Temas" className="flex flex-wrap gap-1.5 md:min-h-0 md:scroll-inside">
            {forum.topics.map((item) => (
              <Link
                key={item.id}
                to={item.id === topicId ? forumPath(forum.id) : topicPath(forum.id, item.id)}
                aria-current={item.id === topicId ? 'page' : undefined}
                className={`inline-flex min-h-11 items-center rounded-[1.375rem] border border-transparent px-4 text-sm ${item.id === topicId ? 'bg-og-gold font-semibold text-tile-dark' : 'bg-plant-black/32 hover:bg-plant-black/50'} forced-colors:aria-[current=page]:border-[Highlight]`}
              >
                {item.name}
              </Link>
            ))}
          </nav>
        )}
        {others.map((item) => (
          <Link
            key={item.id}
            to={forumPath(item.id)}
            className="mt-auto flex flex-col gap-1 rounded-[1.375rem] border border-transparent bg-plant-black/28 px-4 py-3.5 font-semibold -outline-offset-2 hover:bg-plant-black/44"
          >
            {item.name} ›
          </Link>
        ))}
      </Tile>
      {creating && (
        <NewDiscussionDialog
          forums={creatable}
          initialForum={forum.id}
          initialTopic={topicId}
          onClose={() => {
            setCreating(false);
          }}
          onCreated={(created) => {
            setCreating(false);
            void navigate(discussionPath(created.id));
          }}
        />
      )}
    </div>
  );
}
