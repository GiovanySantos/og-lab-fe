import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';

import { Button } from '../../components/Button';
import { IconButton } from '../../components/IconButton';
import { useReachEdge } from '../../lib/useReachEdge';
import { PhotoMark, PhotoMessageBody } from '../media/MessagePhoto';
import { formatDiaryDay, formatDiaryTime } from '../diarios/api/diaryDates';
import { authorTone } from '../diarios/authorTones';
import { BodyState, Chip, DayDivider, FeedArrivals, NicknameAvatar } from '../diarios/diaryParts';
import { DiaryIcon } from '../diarios/diaryIcons';
import { useFeedFreshness } from '../diarios/useFeedFreshness';
import { useFeedScroll } from '../diarios/useFeedScroll';
import { discussionKeys, discussionsApi, feedMessages, useDiscussionMessages } from './api/discussionsApi';
import { type Discussion, type DiscussionMessage, isDiscussionRefusal } from './api/discussionsContract';
import {
  DeleteDiscussionMessageDialog,
  EditDiscussionMessageDialog,
  RemoveDiscussionMessageDialog,
  ReportDiscussionMessageDialog,
} from './DiscussionMessageDialogs';

type MessageAction = {
  readonly kind: 'edit' | 'delete' | 'report' | 'remove';
  readonly message: DiscussionMessage;
};

interface DiscussionFeedProps {
  readonly discussion: Discussion;
  /** The author marks the reply that solved it (contract, `PUT .../status`). */
  readonly onAnswer: (message: DiscussionMessage) => void;
  readonly onArrived?: () => void;
}

/**
 * A discussion's feed (docs/specs/discussions.md, «What a discussion is»), the engine of Diários:
 * the opening message first («Abertura»), the replies under a divider for each day, the newest at
 * the bottom, older ones loading as the reader scrolls up, refreshed within seconds while visible.
 * The reply that solved it shows «Resposta»; a removed one, «Mensagem removida pela moderação.».
 */
export function DiscussionFeed({ discussion, onAnswer, onArrived }: DiscussionFeedProps) {
  const queryClient = useQueryClient();
  const feed = useDiscussionMessages(discussion.id);
  const messages = feedMessages(feed.data);
  const regionRef = useRef<HTMLDivElement>(null);
  const topRef = useRef<HTMLDivElement>(null);
  const [action, setAction] = useState<MessageAction | null>(null);
  const [arrived, setArrived] = useState(0);
  const pages = feed.data?.pages.length ?? 0;
  const last = messages.at(-1);

  const scroll = useFeedScroll(regionRef, pages, last?.id, messages.length, last?.canEdit === true);

  useFeedFreshness<DiscussionMessage>({
    feedKey: discussionKeys.messages(discussion.id),
    versionKey: discussionKeys.feedVersion(discussion.id),
    enabled: feed.isSuccess,
    fetchChanges: (since, signal) => discussionsApi.changes(discussion.id, since, signal),
    isGone: (error) => isDiscussionRefusal(error, 'notFound'),
    onGone: () => {
      void queryClient.invalidateQueries({
        queryKey: discussionKeys.discussion(discussion.id),
      });
    },
    onArrived: (count) => {
      setArrived(count);
      onArrived?.();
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
                  <MessageRow
                    message={message}
                    isAnswer={message.id === discussion.answerMessageId}
                    canAnswer={
                      discussion.can.resolve &&
                      !message.isOpening &&
                      !message.removed &&
                      message.id !== discussion.answerMessageId
                    }
                    onAction={setAction}
                    onAnswer={onAnswer}
                  />
                </li>
              );
            })}
          </ol>
          <FeedArrivals unseen={scroll.unseen} arrived={arrived} onShow={scroll.toBottom} />
        </div>
      )}
      {action?.kind === 'edit' && (
        <EditDiscussionMessageDialog discussionId={discussion.id} message={action.message} onClose={close} />
      )}
      {action?.kind === 'delete' && (
        <DeleteDiscussionMessageDialog
          discussionId={discussion.id}
          message={action.message}
          onClose={close}
          returnFocusRef={regionRef}
        />
      )}
      {action?.kind === 'report' && (
        <ReportDiscussionMessageDialog discussionId={discussion.id} message={action.message} onClose={close} />
      )}
      {action?.kind === 'remove' && (
        <RemoveDiscussionMessageDialog
          discussionId={discussion.id}
          message={action.message}
          onClose={close}
          returnFocusRef={regionRef}
        />
      )}
    </div>
  );
}

interface MessageRowProps {
  readonly message: DiscussionMessage;
  readonly isAnswer: boolean;
  readonly canAnswer: boolean;
  readonly onAction: (action: MessageAction) => void;
  readonly onAnswer: (message: DiscussionMessage) => void;
}

/**
 * One message: the avatar and the bubble in its author's tone, with «Abertura» on the first and
 * «Resposta» on the one that solved it (ringed), and the actions the reader may use beside it,
 * shown on hover and on focus. A message with a photo is the photo itself, frameless, with the
 * marks over its top left corner and the time over its bottom right, and its text as a caption
 * bubble under it (`PhotoMessageBody`, readings chosen 15). A removed message keeps only its
 * place, with no photo.
 */
function MessageRow({ message, isAnswer, canAnswer, onAction, onAnswer }: MessageRowProps) {
  if (message.removed || message.text === null) {
    return (
      <p className="rounded-[1.375rem] bg-plant-black/28 px-4 py-2.5 text-sm text-green-gray italic">
        Mensagem removida pela moderação.
      </p>
    );
  }
  const hasActions = message.canEdit || message.canDelete || message.canReport || message.canRemove || canAnswer;

  const { image, text } = message;

  return (
    <div tabIndex={-1} className="group relative flex items-start gap-2.5 rounded-[1.375rem] -outline-offset-2 max-md:pr-1">
      <NicknameAvatar nickname={message.author.nickname} />
      {image !== null ? (
        <PhotoMessageBody
          message={{ ...message, text, image }}
          highlight={isAnswer}
          marks={
            message.isOpening || isAnswer ? (
              <>
                {message.isOpening && <PhotoMark>Abertura</PhotoMark>}
                {isAnswer && <PhotoMark icon={<DiaryIcon name="check" size={14} />}>Resposta</PhotoMark>}
              </>
            ) : undefined
          }
        />
      ) : (
        <div
          className={`min-w-0 max-w-[min(40rem,100%)] rounded-[1.375rem] border px-4 py-2.5 ${authorTone(message.author.nickname)} ${isAnswer ? 'border-success-green border-2' : 'border-transparent'}`}
        >
          <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
            <span title={`@${message.author.nickname}`} className="max-w-full min-w-0 truncate text-[0.9375rem] font-semibold">
              @{message.author.nickname}
            </span>
            <time dateTime={message.createdAt} className="text-[0.8125rem] text-green-gray">
              {formatDiaryTime(message.createdAt)}
            </time>
            {message.isOpening && <Chip size="sm">Abertura</Chip>}
            {isAnswer && (
              <Chip size="sm">
                <DiaryIcon name="check" size={14} />
                Resposta
              </Chip>
            )}
          </p>
          <p className="whitespace-pre-wrap wrap-anywhere">
            {message.text}
            {message.editedAt !== null && <span className="text-[0.8125rem] text-green-gray"> (editada)</span>}
          </p>
        </div>
      )}
      {hasActions && (
        <div className="flex flex-none gap-1 rounded-[1.125rem] opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 max-md:absolute max-md:top-0.5 max-md:right-1 max-md:bg-forest-green [@media(hover:none)]:pointer-events-none [@media(hover:none)]:group-focus-within:pointer-events-auto forced-colors:opacity-100">
          {canAnswer && (
            <IconButton
              size="sm"
              tooltip="above"
              label="Marcar como resposta"
              icon={<DiaryIcon name="check" size={20} />}
              onClick={() => {
                onAnswer(message);
              }}
            />
          )}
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
          {message.canRemove && (
            <IconButton
              size="sm"
              tooltip="above"
              label="Remover"
              icon={<DiaryIcon name="ban" size={20} />}
              onClick={() => {
                onAction({ kind: 'remove', message });
              }}
            />
          )}
        </div>
      )}
    </div>
  );
}
