import { type SubmitEvent, useId, useState } from 'react';
import { Link, useNavigate } from 'react-router';

import { Button } from '../../components/Button';
import { PageTitle } from '../../components/PageTitle';
import { Tile, TilePlaceholder, TileTitle } from '../../components/Tile';
import { ToastProvider } from '../../components/Toast';
import { fieldFillClasses } from '../../components/fieldErrorClasses';
import { formatDiaryDay } from '../diarios/api/diaryDates';
import { BodyState, NewDot } from '../diarios/diaryParts';
import { DiaryIcon } from '../diarios/diaryIcons';
import { type DiscussionFilter, listedDiscussions, useDiscussionList, useForums } from './api/discussionsApi';
import type { Forum } from './api/discussionsContract';
import { DiscussionRow } from './discussionParts';
import { discussionCount } from './discussionText';
import { discussionPath, forumPath, topicPath } from './discussoesPaths';
import { NewDiscussionDialog } from './NewDiscussionDialog';

/** How many discussions «Sem resposta» and «Movimentadas agora» show. */
const shortListSize = 6;

/**
 * Discussões (canvas `DiscussoesB`, `DiscussoesBCelular`): the first forum with topics as a
 * mosaic of them, «Tem uma dúvida?» with the search and «Nova discussão», «Sem resposta»,
 * «Movimentadas agora» and a tile for each other forum the reader may view. From `md` the
 * mosaic fills the window with no page scroll; each list scrolls inside its tile.
 */
export function DiscussionsHomePage() {
  const navigate = useNavigate();
  const forums = useForums();
  const [creating, setCreating] = useState(false);
  const all = forums.data ?? [];
  const main = all.find((forum) => forum.topics.length > 0) ?? all[0];
  const others = all.filter((forum) => forum !== main);
  const creatable = all.filter((forum) => forum.canCreate);

  return (
    <ToastProvider>
      <title>Discussões · OGLAB</title>
      <PageTitle className="sr-only">Discussões</PageTitle>
      {forums.isError ? (
        <Tile tone="dark" label="Discussões" className="mt-6 md:mt-0">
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
        </Tile>
      ) : forums.isSuccess && main === undefined ? (
        <Tile tone="dark" label="Discussões" className="mt-6 md:mt-0">
          <BodyState
            role="status"
            icon={<DiaryIcon name="chat" />}
            title="Nenhum fórum aberto para a sua conta."
            hint="Os fóruns aparecem aqui quando o seu nível der acesso a eles."
          />
        </Tile>
      ) : (
        <div className="mt-6 flex flex-col gap-2.5 md:mt-0 md:grid md:min-h-0 md:flex-1 md:grid-cols-12 md:grid-rows-[minmax(0,20rem)_minmax(0,1fr)]">
          <StartTile
            forum={main}
            canCreate={creatable.length > 0}
            onCreate={() => {
              setCreating(true);
            }}
            className="md:col-span-4 md:col-start-9 md:row-start-1"
          />
          <TopicsTile forum={main} className="md:col-span-8 md:col-start-1 md:row-start-1" />
          <ShortList
            title="Sem resposta"
            tone="deep-green"
            forum={main?.id}
            filter="unanswered"
            empty="Toda dúvida recebeu resposta."
            className="md:col-span-5 md:row-start-2"
          />
          <ShortList
            title="Movimentadas agora"
            tone="dark"
            forum={main?.id}
            filter="all"
            empty="Ainda não há discussões. Comece a primeira."
            className={`md:row-start-2 ${others.length > 0 ? 'md:col-span-4' : 'md:col-span-7'}`}
          />
          {others.length > 0 && (
            <div className="flex flex-col gap-2.5 md:col-span-3 md:row-start-2 md:min-h-0">
              {others.map((forum) => (
                <ForumTile key={forum.id} forum={forum} />
              ))}
            </div>
          )}
        </div>
      )}
      {creating && (
        <NewDiscussionDialog
          forums={creatable}
          initialForum={main?.id}
          onClose={() => {
            setCreating(false);
          }}
          onCreated={(created) => {
            setCreating(false);
            void navigate(discussionPath(created.id));
          }}
        />
      )}
    </ToastProvider>
  );
}

/** The forum's topics as a mosaic of links: the name, the gold dot of news and the count. */
function TopicsTile({ forum, className }: { readonly forum: Forum | undefined; readonly className: string }) {
  const titleId = useId();

  return (
    <Tile tone="green" labelledBy={titleId} className={`md:min-h-0 ${className}`}>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 id={titleId} className="text-card-title font-bold">
          {forum?.name ?? 'Carregando…'}
        </h2>
        {forum !== undefined && (
          <>
            <span className="text-sm text-off-white/85">{discussionCount(forum.discussionCount)} · escolha um tema</span>
            <Link to={forumPath(forum.id)} className="ml-auto text-sm font-semibold underline-offset-4 hover:underline">
              Ver todas ›
            </Link>
          </>
        )}
      </div>
      <ul className="grid min-h-0 flex-1 grid-cols-2 gap-2 sm:grid-cols-3 md:auto-rows-fr md:grid-cols-4 md:scroll-inside">
        {forum === undefined
          ? Array.from({ length: 12 }, (_, index) => (
              <li key={index}>
                <TilePlaceholder className="h-16" />
              </li>
            ))
          : forum.topics.map((topic) => (
              <li key={topic.id} className="flex">
                <Link
                  to={topicPath(forum.id, topic.id)}
                  className="flex min-h-16 flex-1 flex-col justify-between gap-1 rounded-3xl border border-transparent bg-plant-black/28 px-4 py-3 -outline-offset-2 hover:bg-plant-black/44"
                >
                  <span className="flex items-center gap-2 text-[0.9375rem] font-semibold wrap-break-word">
                    {topic.name}
                    {topic.hasNew && <NewDot />}
                  </span>
                  <span className="text-[0.8125rem] text-off-white/80">{discussionCount(topic.discussionCount)}</span>
                </Link>
              </li>
            ))}
      </ul>
    </Tile>
  );
}

/** «Tem uma dúvida?»: search the forum (Enter opens its list with the words) and «Nova discussão». */
function StartTile({
  forum,
  canCreate,
  onCreate,
  className,
}: {
  readonly forum: Forum | undefined;
  readonly canCreate: boolean;
  readonly onCreate: () => void;
  readonly className: string;
}) {
  const navigate = useNavigate();
  const titleId = useId();
  const searchId = useId();
  const [search, setSearch] = useState('');

  return (
    <Tile tone="gold" labelledBy={titleId} className={`justify-between ${className}`}>
      <div className="flex flex-col gap-1.5">
        <h2 id={titleId} className="text-card-title font-bold">
          Tem uma dúvida?
        </h2>
        <p>Procure antes: alguém pode já ter perguntado.</p>
      </div>
      <div className="flex flex-col gap-2">
        <form
          role="search"
          onSubmit={(event: SubmitEvent<HTMLFormElement>) => {
            event.preventDefault();
            if (forum !== undefined && search.trim() !== '') {
              void navigate(`${forumPath(forum.id)}?q=${encodeURIComponent(search.trim())}`);
            }
          }}
          className="relative"
        >
          <label htmlFor={searchId} className="sr-only">
            Buscar discussões
          </label>
          <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-tile-dark">
            <DiaryIcon name="search" />
          </span>
          <input
            id={searchId}
            type="search"
            value={search}
            placeholder="Buscar em todos os temas"
            autoComplete="off"
            enterKeyHint="search"
            onChange={(event) => {
              setSearch(event.currentTarget.value);
            }}
            className={`h-11 w-full min-w-0 rounded-[1.375rem] pr-4 pl-11 ${fieldFillClasses}`}
          />
        </form>
        {canCreate && (
          <Button variant="on-gold" className="gap-2" onClick={onCreate}>
            <DiaryIcon name="plus" />
            Nova discussão
          </Button>
        )}
      </div>
    </Tile>
  );
}

/** «Sem resposta» or «Movimentadas agora»: the forum's first discussions for a filter. */
function ShortList({
  title,
  tone,
  forum,
  filter,
  empty,
  className,
}: {
  readonly title: string;
  readonly tone: 'deep-green' | 'dark';
  readonly forum: string | undefined;
  readonly filter: DiscussionFilter;
  readonly empty: string;
  readonly className: string;
}) {
  const titleId = useId();
  // Waits for the forum: without it the list would read every forum.
  const list = useDiscussionList({ forum: forum ?? null, topic: null, filter, q: '' }, forum !== undefined);
  const discussions = listedDiscussions(list.data).slice(0, shortListSize);

  return (
    <Tile tone={tone} labelledBy={titleId} className={`md:min-h-0 ${className}`}>
      <TileTitle id={titleId}>{title}</TileTitle>
      {list.isPending ? (
        <div role="status" className="flex flex-col gap-2">
          <span className="sr-only">Carregando…</span>
          <TilePlaceholder className="h-16" />
          <TilePlaceholder className="h-16" />
        </div>
      ) : list.isError ? (
        <BodyState role="alert" icon={<DiaryIcon name="alert" />} title="Não foi possível carregar.">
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
        <BodyState role="status" icon={<DiaryIcon name="chat" />} title={empty} />
      ) : (
        <ul className="flex min-h-0 flex-col gap-2 md:scroll-inside">
          {discussions.map((discussion) => (
            <li key={discussion.id}>
              <DiscussionRow discussion={discussion} replies={false} />
            </li>
          ))}
        </ul>
      )}
    </Tile>
  );
}

/** Another forum the reader may view, such as the breeders': its name, count and last day. */
function ForumTile({ forum }: { readonly forum: Forum }) {
  return (
    <Link
      to={forumPath(forum.id)}
      className="flex min-h-32 flex-1 flex-col justify-between gap-2 rounded-[2rem] border border-transparent bg-forest-green p-5 -outline-offset-2 hover:bg-forest-green/80"
    >
      <span className="text-sm text-off-white/85">{forum.description}</span>
      <span className="flex items-center gap-2 text-card-title font-bold wrap-break-word">
        {forum.name}
        {forum.hasNew && <NewDot />}
      </span>
      <span className="text-sm text-off-white/80">
        {discussionCount(forum.discussionCount)}
        {forum.lastActivityAt !== null && ` · ${formatDiaryDay(forum.lastActivityAt)}`}
      </span>
    </Link>
  );
}
