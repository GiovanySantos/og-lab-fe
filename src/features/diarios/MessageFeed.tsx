import { useLayoutEffect, useRef, useState } from 'react';

import { Button } from '../../components/Button';
import { IconButton } from '../../components/IconButton';
import { useReachEdge } from '../../lib/useReachEdge';
import { feedMessages, formatDiaryDay, formatDiaryTime, useDiaryMessages } from './api/diariesApi';
import type { Diary, DiaryMessage } from './api/diariesContract';
import { BodyState, NicknameAvatar } from './diaryParts';
import { DiaryIcon } from './diaryIcons';
import { DeleteMessageDialog, EditMessageDialog, ReportMessageDialog } from './MessageDialogs';

/** What the feed last drew: its pages, its height and its newest message. */
interface SeenFeed {
  readonly pages: number;
  readonly height: number;
  readonly lastId: string | undefined;
}

type MessageAction = { readonly kind: 'edit' | 'delete' | 'report'; readonly message: DiaryMessage };

/**
 * The feed (docs/specs/diaries.md, «What a diary is»): messages in bubbles, the newest at the
 * bottom, under a divider for each day, always as dd/mm/aaaa (owner, 2026-12-11). It opens at the
 * bottom and keeps its place when older messages load above as the reader scrolls up. It scrolls
 * inside the tile, a focusable region, so the keyboard scrolls it too.
 */
export function MessageFeed({ diary }: { readonly diary: Diary }) {
  const feed = useDiaryMessages(diary.id);
  const messages = feedMessages(feed.data);
  const regionRef = useRef<HTMLDivElement>(null);
  const topRef = useRef<HTMLDivElement>(null);
  const [action, setAction] = useState<MessageAction | null>(null);
  const pages = feed.data?.pages.length ?? 0;
  const lastId = messages.at(-1)?.id;
  const seen = useRef<SeenFeed>({ pages: 0, height: 0, lastId: undefined });

  // Where the scroll stands after each change: at the bottom when the feed first arrives and when
  // a new message joins its end; in the same place when an older page is added above.
  useLayoutEffect(() => {
    const region = regionRef.current;

    if (region === null) {
      return;
    }
    const before = seen.current;

    if (before.pages === 0 || (lastId !== before.lastId && pages === before.pages)) {
      region.scrollTop = region.scrollHeight;
    } else if (pages > before.pages) {
      region.scrollTop += region.scrollHeight - before.height;
    }
    seen.current = { pages, height: region.scrollHeight, lastId };
  }, [pages, lastId, messages.length]);

  useReachEdge(
    topRef,
    () => {
      if (!feed.isFetchingNextPage) {
        void feed.fetchNextPage();
      }
    },
    { enabled: feed.hasNextPage, root: regionRef, generation: pages },
  );

  const close = () => {
    setAction(null);
  };

  return (
    // A focusable region, so a keyboard scrolls it; named, so a screen reader can find it.
    <div
      ref={regionRef}
      role="region"
      aria-label="Mensagens"
      tabIndex={0}
      className="-mx-2 flex min-h-0 flex-1 flex-col px-2 scroll-inside max-md:min-h-0"
    >
      {feed.isPending ? (
        <BodyState role="status" icon={<DiaryIcon name="chat" />} title="Carregando mensagens…" />
      ) : feed.isError ? (
        <BodyState
          role="alert"
          icon={<DiaryIcon name="alert" />}
          title="Não foi possível carregar as mensagens."
          hint="Tente de novo em alguns segundos."
        >
          <Button
            variant="secondary"
            onClick={() => {
              void feed.refetch();
            }}
          >
            Tentar novamente
          </Button>
        </BodyState>
      ) : messages.length === 0 ? (
        <BodyState
          role="status"
          icon={<DiaryIcon name="chat" />}
          title="Ainda não há mensagens."
          hint="Escreva a primeira: o que você plantou e como está o ambiente."
        />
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
                  <MessageRow message={message} onAction={setAction} />
                </li>
              );
            })}
          </ol>
        </div>
      )}
      {action?.kind === 'edit' && (
        <EditMessageDialog diaryId={diary.id} message={action.message} onClose={close} />
      )}
      {action?.kind === 'delete' && (
        <DeleteMessageDialog diaryId={diary.id} message={action.message} onClose={close} returnFocusRef={regionRef} />
      )}
      {action?.kind === 'report' && (
        <ReportMessageDialog diaryId={diary.id} message={action.message} onClose={close} />
      )}
    </div>
  );
}

/** «08/12/2026» between two rules: the day of the messages under it. */
function DayDivider({ day }: { readonly day: string }) {
  return (
    <p className="mt-2 flex items-center gap-2.5 text-[0.8125rem] text-green-gray before:flex-1 before:border-t before:border-off-white/14 after:flex-1 after:border-t after:border-off-white/14">
      {day}
    </p>
  );
}

const bubbleTones = {
  mine: 'bg-[color-mix(in_srgb,var(--color-tile-green)_70%,var(--color-plant-black))]',
  others: 'bg-plant-black/35',
} as const;

/**
 * One message: the avatar, the bubble (the reader's own in green) with the nickname, the time
 * (HH:MM) and the text, and the actions the reader may use beside it. They show on hover and
 * on focus; on touch a tap on the message focuses it, which shows them.
 */
function MessageRow({
  message,
  onAction,
}: {
  readonly message: DiaryMessage;
  readonly onAction: (action: MessageAction) => void;
}) {
  const mine = message.canEdit;
  const hasActions = message.canEdit || message.canDelete || message.canReport;

  return (
    <div tabIndex={-1} className="group relative flex items-start gap-2.5 rounded-[1.375rem] -outline-offset-2 max-md:pr-1">
      <NicknameAvatar nickname={message.author.nickname} />
      <div
        className={`min-w-0 max-w-[min(40rem,100%)] rounded-[1.375rem] border border-transparent px-4 py-2.5 ${mine ? bubbleTones.mine : bubbleTones.others}`}
      >
        <p className="flex flex-wrap items-baseline gap-x-1.5">
          <span className="text-[0.9375rem] font-semibold wrap-anywhere">@{message.author.nickname}</span>
          <time dateTime={message.createdAt} className="text-[0.8125rem] text-green-gray">
            {formatDiaryTime(message.createdAt)}
          </time>
        </p>
        <p className="whitespace-pre-wrap wrap-anywhere">
          {message.text}
          {message.editedAt !== null && <span className="text-[0.8125rem] text-green-gray"> (editada)</span>}
        </p>
      </div>
      {hasActions && (
        <div className="flex flex-none gap-1 rounded-[1.125rem] opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 max-md:absolute max-md:top-0.5 max-md:right-1 max-md:bg-forest-green [@media(hover:none)]:pointer-events-none [@media(hover:none)]:group-focus-within:pointer-events-auto forced-colors:opacity-100">
          {message.canEdit && (
            <IconButton
              size="sm"
              tooltip="above"
              label="Editar"
              icon={<DiaryIcon name="pen" size={20} />}
              onClick={() => {
                onAction({ kind: 'edit', message });
              }}
            />
          )}
          {message.canDelete && (
            <IconButton
              size="sm"
              tooltip="above"
              label="Apagar"
              icon={<DiaryIcon name="trash" size={20} />}
              onClick={() => {
                onAction({ kind: 'delete', message });
              }}
            />
          )}
          {message.canReport && (
            <IconButton
              size="sm"
              tooltip="above"
              label="Denunciar"
              icon={<DiaryIcon name="flag" size={20} />}
              onClick={() => {
                onAction({ kind: 'report', message });
              }}
            />
          )}
        </div>
      )}
    </div>
  );
}
