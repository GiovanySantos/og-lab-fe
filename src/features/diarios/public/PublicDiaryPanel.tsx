import { useQueryClient } from '@tanstack/react-query';
import { useId, useRef, useState } from 'react';

import { Button } from '../../../components/Button';
import { Tile } from '../../../components/Tile';
import { useReachEdge } from '../../../lib/useReachEdge';
import { formatDiaryDay } from '../api/diaryDates';
import { BodyState, DayDivider, DiaryHeader, FeedArrivals, MessageBubble, StrainChips } from '../diaryParts';
import { DiaryIcon } from '../diaryIcons';
import { useFeedFreshness } from '../useFeedFreshness';
import { useFeedScroll } from '../useFeedScroll';
import { getPublicChanges, publicDiaryKeys, publicFeedMessages, usePublicDiary, usePublicMessages } from './publicDiariesApi';
import { type PublicDiary, type PublicMessage, isPublicNotFound, isPublicRateLimited } from './publicDiariesContract';
import { publicDiariesPath } from './publicPaths';

interface PublicDiaryPanelProps {
  readonly id: string | undefined;
  /** Below `md` the diary is a screen of its own, with «Diários públicos» to go back. */
  readonly standalone: boolean;
  readonly className?: string;
}

const backToList = { to: publicDiariesPath, label: 'Diários públicos' } as const;

/** Read-only, in place of the text box (owner, 2026-12-11). */
export const readOnlyNote = 'Diário público, somente leitura.';

/**
 * The public diary tile: the name, «por @apelido» and the strains, the feed, read-only, and
 * «Diário público, somente leitura.» where members have the text box. No action on the diary or
 * its messages. A private or unknown diary reads as one that does not exist.
 */
export function PublicDiaryPanel({ id, standalone, className = '' }: PublicDiaryPanelProps) {
  const titleId = useId();
  const diary = usePublicDiary(id);
  const back = standalone ? backToList : undefined;

  return (
    <Tile tone="dark" labelledBy={titleId} className={`overflow-hidden ${className}`}>
      {id === undefined ? (
        <>
          <h2 id={titleId} className="sr-only">
            Diário
          </h2>
          <BodyState icon={<DiaryIcon name="leaf" />} title="Nenhum diário aberto." hint="Escolha um diário na lista." />
        </>
      ) : diary.isPending ? (
        <>
          <DiaryHeader titleId={titleId} title="Carregando diário…" back={back} />
          <BodyState role="status" icon={<DiaryIcon name="leaf" />} title="Carregando diário…" />
        </>
      ) : diary.isError ? (
        <>
          <DiaryHeader titleId={titleId} title="Diário" back={back} />
          {isPublicNotFound(diary.error) ? (
            <BodyState
              role="alert"
              icon={<DiaryIcon name="alert" />}
              title="Diário não encontrado."
              hint="Confira o endereço ou escolha outro diário na lista."
            />
          ) : (
            <BodyState
              role="alert"
              icon={<DiaryIcon name="alert" />}
              title="Não foi possível carregar o diário."
              hint={
                isPublicRateLimited(diary.error)
                  ? 'Muitas visitas seguidas. Aguarde um minuto e tente de novo.'
                  : 'Tente de novo em alguns segundos.'
              }
            >
              <Button
                variant="secondary"
                onClick={() => {
                  void diary.refetch();
                }}
              >
                Tentar novamente
              </Button>
            </BodyState>
          )}
        </>
      ) : (
        <LoadedDiary key={diary.data.id} diary={diary.data} titleId={titleId} back={back} />
      )}
    </Tile>
  );
}

interface LoadedDiaryProps {
  readonly diary: PublicDiary;
  readonly titleId: string;
  readonly back: typeof backToList | undefined;
}

function LoadedDiary({ diary, titleId, back }: LoadedDiaryProps) {
  return (
    <>
      <DiaryHeader titleId={titleId} title={diary.title} back={back} />
      <div className="-mx-5 -mt-1 flex items-center gap-1.5 overflow-x-auto px-5 [scrollbar-width:none] max-md:flex-nowrap md:flex-wrap short:-mx-4 short:px-4">
        <span className="flex-none text-sm whitespace-nowrap text-green-gray">
          por @{diary.owner.nickname} · <time dateTime={diary.lastActivityAt}>{formatDiaryDay(diary.lastActivityAt)}</time>
        </span>
        <StrainChips strains={diary.strains} />
      </div>
      <PublicFeed diaryId={diary.id} />
      <p className="flex-none text-center text-sm text-green-gray">{readOnlyNote}</p>
    </>
  );
}

/**
 * The feed as members see it (bubbles, a dd/mm/aaaa divider for each day, HH:MM on each bubble,
 * the newest at the bottom, older pages loading above), with no action on any message. It keeps
 * itself up to date as the members' feed does.
 */
function PublicFeed({ diaryId }: { readonly diaryId: string }) {
  const queryClient = useQueryClient();
  const feed = usePublicMessages(diaryId);
  const messages = publicFeedMessages(feed.data);
  const regionRef = useRef<HTMLDivElement>(null);
  const topRef = useRef<HTMLDivElement>(null);
  const [arrived, setArrived] = useState(0);
  const pages = feed.data?.pages.length ?? 0;

  const scroll = useFeedScroll(regionRef, pages, messages.at(-1)?.id, messages.length);

  useFeedFreshness<PublicMessage>({
    feedKey: publicDiaryKeys.messages(diaryId),
    versionKey: publicDiaryKeys.feedVersion(diaryId),
    enabled: feed.isSuccess,
    fetchChanges: (since, signal) => getPublicChanges(diaryId, since, signal),
    isGone: isPublicNotFound,
    onGone: () => {
      // Deleted or no longer public: reading it again shows «Diário não encontrado.».
      void queryClient.invalidateQueries({ queryKey: publicDiaryKeys.diary(diaryId) });
    },
    onArrived: setArrived,
  });
  useReachEdge(
    topRef,
    () => {
      if (!feed.isFetchingNextPage) {
        void feed.fetchNextPage();
      }
    },
    { enabled: feed.hasNextPage, root: regionRef, generation: pages },
  );

  return (
    <div
      ref={regionRef}
      role="region"
      aria-label="Mensagens"
      tabIndex={0}
      className="-mx-2 flex min-h-0 flex-1 flex-col px-2 scroll-inside"
    >
      {feed.isPending ? (
        <BodyState role="status" icon={<DiaryIcon name="chat" />} title="Carregando mensagens…" />
      ) : feed.isError ? (
        <BodyState
          role="alert"
          icon={<DiaryIcon name="alert" />}
          title={isPublicNotFound(feed.error) ? 'Diário não encontrado.' : 'Não foi possível carregar as mensagens.'}
          hint={isPublicNotFound(feed.error) ? 'Confira o endereço ou escolha outro diário na lista.' : 'Tente de novo em alguns segundos.'}
        >
          {!isPublicNotFound(feed.error) && (
            <Button
              variant="secondary"
              onClick={() => {
                void feed.refetch();
              }}
            >
              Tentar novamente
            </Button>
          )}
        </BodyState>
      ) : messages.length === 0 ? (
        <BodyState role="status" icon={<DiaryIcon name="chat" />} title="Ainda não há mensagens." />
      ) : (
        <div className="mt-auto flex flex-col">
          <div ref={topRef} role="status" className="flex min-h-7 items-center justify-center text-sm text-green-gray">
            {feed.hasNextPage
              ? feed.isFetchingNextPage
                ? 'Carregando mensagens mais antigas…'
                : 'Role para cima para ver mensagens mais antigas'
              : ''}
          </div>
          <ol className="flex flex-col gap-2.5 pb-1">
            {messages.map((message, index) => {
              const day = formatDiaryDay(message.createdAt);
              const previous = messages[index - 1];
              const newDay = previous === undefined || formatDiaryDay(previous.createdAt) !== day;

              return (
                <li key={message.id} className="flex flex-col gap-2.5">
                  {newDay && <DayDivider day={day} />}
                  <div className="flex items-start gap-2.5">
                    <MessageBubble message={message} />
                  </div>
                </li>
              );
            })}
          </ol>
          <FeedArrivals unseen={scroll.unseen} arrived={arrived} onShow={scroll.toBottom} />
        </div>
      )}
    </div>
  );
}
