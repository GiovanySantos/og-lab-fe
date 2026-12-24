import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';

import { Button } from '../../components/Button';
import { IconButton } from '../../components/IconButton';
import { useReachEdge } from '../../lib/useReachEdge';
import { formatDiaryDay } from '../diarios/api/diaryDates';
import { BodyState, DayDivider, FeedArrivals, MessageBubble, NicknameAvatar } from '../diarios/diaryParts';
import { DiaryIcon } from '../diarios/diaryIcons';
import { useFeedFreshness } from '../diarios/useFeedFreshness';
import { useFeedScroll } from '../diarios/useFeedScroll';
import { PhotoMessageBody } from '../media/MessagePhoto';
import { communityApi, communityKeys, feedMessages, refreshTabs, useCommunityMessages } from './api/communityApi';
import { type CommunityMessage, type CommunityTab, isCommunityRefusal } from './api/communityContract';
import {
  DeleteCommunityMessageDialog,
  EditCommunityMessageDialog,
  RemoveCommunityMessageDialog,
  ReportCommunityMessageDialog,
} from './CommunityMessageDialogs';

type MessageAction = { readonly kind: 'edit' | 'delete' | 'report' | 'remove'; readonly message: CommunityMessage };

/**
 * A tab's feed (docs/specs/community.md, «A tab»), the engine of Diários and Discussões: one
 * continuous feed, the newest at the bottom, under a divider for each day (dd/mm/aaaa), older
 * messages loading as the reader scrolls up, kept up to date while visible (`useFeedFreshness`).
 * A removed message keeps its place as «Mensagem removida pela moderação.».
 */
export function CommunityFeed({ tab, onArrived }: { readonly tab: CommunityTab; readonly onArrived: () => void }) {
  const queryClient = useQueryClient();
  const feed = useCommunityMessages(tab.id);
  const messages = feedMessages(feed.data);
  const regionRef = useRef<HTMLDivElement>(null);
  const topRef = useRef<HTMLDivElement>(null);
  const [action, setAction] = useState<MessageAction | null>(null);
  const [arrived, setArrived] = useState(0);
  const pages = feed.data?.pages.length ?? 0;
  const last = messages.at(-1);

  const scroll = useFeedScroll(regionRef, pages, last?.id, messages.length, last?.canEdit === true);

  useFeedFreshness<CommunityMessage>({
    feedKey: communityKeys.messages(tab.id),
    versionKey: communityKeys.feedVersion(tab.id),
    enabled: feed.isSuccess,
    fetchChanges: (since, signal) => communityApi.changes(tab.id, since, signal),
    isGone: (error) => isCommunityRefusal(error, 'notFound'),
    onGone: () => {
      // The tab is no longer open to the reader: reading it again shows why.
      refreshTabs(queryClient, tab.id);
    },
    onArrived: (count) => {
      setArrived(count);
      onArrived();
    },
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

  const close = () => {
    setAction(null);
  };

  return (
    <div ref={regionRef} role="region" aria-label="Mensagens" tabIndex={0} className="-mx-2 flex min-h-0 flex-1 flex-col px-2 scroll-inside">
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
          title="Ainda não há mensagens nesta aba."
          hint={tab.canPost ? 'Puxe o assunto: a primeira mensagem é sua.' : undefined}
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
          <FeedArrivals unseen={scroll.unseen} arrived={arrived} onShow={scroll.toBottom} />
        </div>
      )}
      {action?.kind === 'edit' && <EditCommunityMessageDialog tabId={tab.id} message={action.message} onClose={close} />}
      {action?.kind === 'delete' && (
        <DeleteCommunityMessageDialog tabId={tab.id} message={action.message} onClose={close} returnFocusRef={regionRef} />
      )}
      {action?.kind === 'report' && <ReportCommunityMessageDialog tabId={tab.id} message={action.message} onClose={close} />}
      {action?.kind === 'remove' && (
        <RemoveCommunityMessageDialog tabId={tab.id} message={action.message} onClose={close} returnFocusRef={regionRef} />
      )}
    </div>
  );
}

const actionButtons: readonly {
  readonly kind: MessageAction['kind'];
  readonly label: string;
  readonly icon: 'pen' | 'trash' | 'flag' | 'ban';
  readonly allowed: (message: CommunityMessage) => boolean;
}[] = [
  { kind: 'edit', label: 'Editar', icon: 'pen', allowed: (message) => message.canEdit },
  { kind: 'delete', label: 'Apagar', icon: 'trash', allowed: (message) => message.canDelete },
  { kind: 'report', label: 'Denunciar', icon: 'flag', allowed: (message) => message.canReport },
  { kind: 'remove', label: 'Remover com motivo', icon: 'ban', allowed: (message) => message.canRemove },
];

/**
 * One message: the avatar and the bubble in its author's tone, or, for a message with a photo,
 * the photo itself, frameless, with only the app's rounded corners and the time over its bottom
 * right corner, its text as a caption bubble under it (`PhotoMessageBody`, as in Diários and
 * Discussões; owner, 2026-12-23). The actions the reader may use show beside it on hover and on
 * focus. A removed message keeps only its place, with no photo.
 */
function MessageRow({ message, onAction }: { readonly message: CommunityMessage; readonly onAction: (action: MessageAction) => void }) {
  const { text, image } = message;

  if (message.removed || text === null) {
    return (
      <div className="flex items-start gap-2.5">
        <span aria-hidden="true" className="flex size-9 flex-none items-center justify-center rounded-full bg-plant-black/40 text-green-gray">
          <DiaryIcon name="ban" size={18} />
        </span>
        <p className="rounded-[1.375rem] border border-dashed border-off-white/20 px-4 py-2.5 text-sm text-green-gray italic">
          Mensagem removida pela moderação.
        </p>
      </div>
    );
  }

  const shown = actionButtons.filter((button) => button.allowed(message));

  return (
    <div tabIndex={-1} className="group relative flex items-start gap-2.5 rounded-[1.375rem] -outline-offset-2 max-md:pr-1">
      {image === null ? (
        <MessageBubble message={{ ...message, text }} />
      ) : (
        <>
          <NicknameAvatar nickname={message.author.nickname} />
          <PhotoMessageBody message={{ ...message, text, image }} />
        </>
      )}
      {shown.length > 0 && (
        <div className="flex flex-none gap-1 rounded-[1.125rem] opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 max-md:absolute max-md:top-0.5 max-md:right-1 max-md:bg-forest-green [@media(hover:none)]:pointer-events-none [@media(hover:none)]:group-focus-within:pointer-events-auto forced-colors:opacity-100">
          {shown.map((button) => (
            <IconButton
              key={button.kind}
              size="sm"
              tooltip="above"
              label={button.label}
              icon={<DiaryIcon name={button.icon} size={20} />}
              onClick={() => {
                onAction({ kind: button.kind, message });
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
