import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';

import { Button } from '../../../components/Button';
import { IconButton } from '../../../components/IconButton';
import { useReachEdge } from '../../../lib/useReachEdge';
import { formatDiaryDay, formatDiaryTime } from '../../diarios/api/diaryDates';
import { authorTone } from '../../diarios/authorTones';
import { BodyState, Chip, DayDivider, FeedArrivals, NicknameAvatar } from '../../diarios/diaryParts';
import { DiaryIcon } from '../../diarios/diaryIcons';
import { useFeedFreshness } from '../../diarios/useFeedFreshness';
import { useFeedScroll } from '../../diarios/useFeedScroll';
import { PhotoMark, PhotoMessageBody } from '../../media/MessagePhoto';
import { partnerKeys } from '../api/partnersApi';
import { roomApi, roomKeys, roomMessages, useRoomMessages } from './roomApi';
import { type RoomMessage, isRoomRefusal } from './roomContract';
import { DeleteRoomMessageDialog, EditRoomMessageDialog, ReportRoomMessageDialog } from './RoomMessageDialogs';

type MessageAction = { readonly kind: 'edit' | 'delete' | 'report'; readonly message: RoomMessage };

/**
 * A creator's room (canvas `SalaCriador`, `SalaCriadorCelular`), the engine of Diários: messages
 * in bubbles under a divider for each day, the newest at the bottom, older ones loading as the
 * reader scrolls up, kept up to date within seconds while visible. The creator's messages carry
 * «Criador» and a gold ring. A room that closes (a pause, a deletion) reads the page again, which
 * then says so.
 */
export function RoomFeed({ roomId }: { readonly roomId: string }) {
  const queryClient = useQueryClient();
  const feed = useRoomMessages(roomId);
  const messages = roomMessages(feed.data);
  const regionRef = useRef<HTMLDivElement>(null);
  const topRef = useRef<HTMLDivElement>(null);
  const [action, setAction] = useState<MessageAction | null>(null);
  const [arrived, setArrived] = useState(0);
  const pages = feed.data?.pages.length ?? 0;
  const last = messages.at(-1);

  const scroll = useFeedScroll(regionRef, pages, last?.id, messages.length, last?.canEdit === true);

  useFeedFreshness<RoomMessage>({
    feedKey: roomKeys.messages(roomId),
    versionKey: roomKeys.feedVersion(roomId),
    enabled: feed.isSuccess,
    fetchChanges: (since, signal) => roomApi.changes(roomId, since, signal),
    isGone: (error) => isRoomRefusal(error, 'notFound'),
    onGone: () => {
      void queryClient.invalidateQueries({ queryKey: partnerKeys.partner(roomId) });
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

  const close = () => {
    setAction(null);
  };

  return (
    <div
      ref={regionRef}
      role="region"
      aria-label="Mensagens da sala"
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
      ) : messages.length === 0 ? (
        <BodyState
          role="status"
          icon={<DiaryIcon name="chat" />}
          title="A sala ainda está quieta."
          hint="Escreva a primeira mensagem: uma pergunta, um elogio ou como foi testar a dica."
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
                  <RoomMessageRow message={message} onAction={setAction} />
                </li>
              );
            })}
          </ol>
          <FeedArrivals unseen={scroll.unseen} arrived={arrived} onShow={scroll.toBottom} />
        </div>
      )}
      {action?.kind === 'edit' && <EditRoomMessageDialog roomId={roomId} message={action.message} onClose={close} />}
      {action?.kind === 'delete' && (
        <DeleteRoomMessageDialog roomId={roomId} message={action.message} onClose={close} returnFocusRef={regionRef} />
      )}
      {action?.kind === 'report' && <ReportRoomMessageDialog roomId={roomId} message={action.message} onClose={close} />}
    </div>
  );
}

/**
 * One message: the avatar and the bubble in its author's tone, «Criador» and a gold ring on the
 * creator's, and the actions the reader may use beside it, shown on hover and on focus. A message
 * with a photo is the photo itself, frameless, with only the app's rounded corners and the time
 * over its bottom right corner, its text as a caption bubble under it (`PhotoMessageBody`, as in
 * Diários, Discussões and Comunidade; owner, 2026-12-23); the creator's carries «Criador» over its
 * top left corner instead of a header.
 */
function RoomMessageRow({
  message,
  onAction,
}: {
  readonly message: RoomMessage;
  readonly onAction: (action: MessageAction) => void;
}) {
  const hasActions = message.canEdit || message.canDelete || message.canReport;
  const { image } = message;

  return (
    <div tabIndex={-1} className="group relative flex items-start gap-2.5 rounded-[1.375rem] -outline-offset-2 max-md:pr-1">
      <NicknameAvatar nickname={message.author.nickname} />
      {image === null ? (
        <MessageBubble message={message} />
      ) : (
        <PhotoMessageBody message={{ ...message, image }} marks={message.isCreator ? <PhotoMark>Criador</PhotoMark> : undefined} />
      )}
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

/** A message with no photo: its bubble, in its author's tone, with a gold ring when the creator wrote it. */
function MessageBubble({ message }: { readonly message: RoomMessage }) {
  return (
    <div
      className={`min-w-0 max-w-[min(40rem,100%)] rounded-[1.375rem] border px-4 py-2.5 ${authorTone(message.author.nickname)} ${message.isCreator ? 'border-2 border-og-gold' : 'border-transparent'}`}
    >
      <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
        <span title={`@${message.author.nickname}`} className="max-w-full min-w-0 truncate text-[0.9375rem] font-semibold">
          @{message.author.nickname}
        </span>
        <time dateTime={message.createdAt} className="text-[0.8125rem] text-green-gray">
          {formatDiaryTime(message.createdAt)}
        </time>
        {message.isCreator && <Chip size="sm">Criador</Chip>}
      </p>
      <p className="whitespace-pre-wrap wrap-anywhere">
        {message.text}
        {message.editedAt !== null && <span className="text-[0.8125rem] text-green-gray"> (editada)</span>}
      </p>
    </div>
  );
}
