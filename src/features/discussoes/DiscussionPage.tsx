import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useId, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';

import { failedTitle, showErrorToast } from '../../components/errorToast';
import { Button } from '../../components/Button';
import { ConversationBar } from '../../components/ConversationBar';
import { phoneComposerClasses, phoneFeedClasses, phoneScreenClasses } from '../../components/conversationScreen';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { IconButton } from '../../components/IconButton';
import { PageTitle } from '../../components/PageTitle';
import { Tile } from '../../components/Tile';
import { useToast } from '../../components/toastContext';
import { HttpError } from '../../lib/http';
import { usePhoneFullScreen } from '../../lib/phoneFullScreen';
import { useMediaQuery } from '../../lib/useMediaQuery';
import { formatDiaryDay } from '../diarios/api/diaryDates';
import { BodyState, Chip } from '../diarios/diaryParts';
import { DiaryIcon } from '../diarios/diaryIcons';
import { discussionKeys, discussionsApi, dropDiscussion, storeDiscussion, useDiscussion } from './api/discussionsApi';
import {
  type Discussion,
  type DiscussionMessage,
  discussionFailureMessage,
  discussionFailureTexts,
  isDiscussionRefusal,
} from './api/discussionsContract';
import { DiscussionComposer } from './DiscussionComposer';
import { DiscussionFeed } from './DiscussionFeed';
import { ModerationTile } from './DiscussionModeration';
import { replyCount } from './discussionText';
import { discussoesPath, forumPath, topicPath } from './discussoesPaths';

const failureMessages: readonly string[] = Object.values(discussionFailureTexts);

/**
 * A discussion (canvas `DiscussoesBDiscussao`, `DiscussoesBDiscussaoCelular`): the way back to its
 * forum and first topic, the title and the feed with the reply box, and beside it «Sobre»: the
 * forum, who opened it, the replies, the topics, «Fixar no Início» and, for its author,
 * «Marcar resolvida» or «Reabrir», and under it, for a holder of `moderate`, «Moderação». Locked,
 * the reply box gives way to «Discussão trancada pela moderação.». Below `md` both come under the
 * feed.
 */
export function DiscussionPage() {
  const { id = '' } = useParams();
  const discussion = useDiscussion(id);
  const title = discussion.data?.title;

  return (
    <>
      <title>{title === undefined ? 'Discussões · OGLAB' : `${title} · Discussões · OGLAB`}</title>
      <PageTitle className="sr-only" focusPath={id}>
        {title ?? 'Discussão'}
      </PageTitle>
      {discussion.isPending ? (
        <Tile tone="dark" label="Discussão" className="mt-6 md:mt-0 md:flex-1">
          <BodyState role="status" icon={<DiaryIcon name="chat" />} title="Carregando discussão…" />
        </Tile>
      ) : discussion.isError ? (
        <Tile tone="dark" label="Discussão" className="mt-6 md:mt-0 md:flex-1">
          {isDiscussionRefusal(discussion.error, 'notFound') ||
          (discussion.error instanceof HttpError && discussion.error.status === 400) ? (
            <BodyState role="alert" icon={<DiaryIcon name="alert" />} title={discussionFailureTexts.notFound}>
              <Link to={discussoesPath} className="font-semibold text-success-green underline-offset-4 hover:underline">
                Ir para Discussões
              </Link>
            </BodyState>
          ) : (
            <BodyState
              role="alert"
              icon={<DiaryIcon name="alert" />}
              title="Não foi possível carregar a discussão."
              hint="Tente de novo em alguns segundos."
            >
              <Button
                variant="secondary"
                onClick={() => {
                  void discussion.refetch();
                }}
              >
                Tentar novamente
              </Button>
            </BodyState>
          )}
        </Tile>
      ) : (
        <LoadedDiscussion key={discussion.data.id} discussion={discussion.data} />
      )}
    </>
  );
}

function LoadedDiscussion({ discussion }: { readonly discussion: Discussion }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const showToast = useToast();
  const titleId = useId();
  const aboutId = useId();
  const [deleting, setDeleting] = useState(false);
  const firstTopic = discussion.topics[0];
  // Below `md` the discussion holds the whole window (owner, 2026-12-28), and «Sobre» opens
  // from its bar.
  const wide = useMediaQuery('(min-width: 48rem)', true);
  usePhoneFullScreen(!wide);

  // Opening a discussion reads it: its gold dot goes, here and in the lists.
  const markRead = useMutation({
    mutationFn: () => discussionsApi.markRead(discussion.id),
    onSuccess: () => {
      storeDiscussion(queryClient, { ...discussion, hasNew: false });
      void queryClient.invalidateQueries({ queryKey: discussionKeys.forums });
    },
  });
  const { mutate: read } = markRead;
  useEffect(() => {
    read();
  }, [read]);

  const pin = useMutation({
    mutationFn: (next: boolean) => discussionsApi.pin(discussion.id, next),
    onSuccess: (updated, next) => {
      storeDiscussion(queryClient, updated);
      void queryClient.invalidateQueries({ queryKey: discussionKeys.pinned });
      showToast(next ? 'Discussão fixada no seu início.' : 'Discussão desafixada do seu início.');
    },
    onError: (error) => {
      showErrorToast({ title: failedTitle, detail: discussionFailureMessage(error) });
    },
  });

  const status = useMutation({
    mutationFn: ({ resolved, answer }: { readonly resolved: boolean; readonly answer: string | null }) =>
      discussionsApi.setStatus(discussion.id, resolved ? 'resolved' : 'open', answer),
    onSuccess: (updated) => {
      storeDiscussion(queryClient, updated);
      void queryClient.invalidateQueries({ queryKey: discussionKeys.lists });
      showToast(updated.status === 'resolved' ? 'Discussão marcada como resolvida.' : 'Discussão reaberta.');
    },
    onError: (error) => {
      showErrorToast({ title: failedTitle, detail: discussionFailureMessage(error) });
    },
  });

  const answer = (message: DiscussionMessage) => {
    if (!status.isPending) {
      status.mutate({ resolved: true, answer: message.id });
    }
  };

  const back =
    firstTopic === undefined
      ? {
          to: forumPath(discussion.forum.id),
          label: discussion.forum.name,
        }
      : {
          to: topicPath(discussion.forum.id, firstTopic.id),
          label: `${discussion.forum.name} › ${firstTopic.name}`,
        };

  const aside = (
    <div className="flex flex-col gap-2.5 md:col-span-4 md:min-h-0">
      <Tile tone="deep-green" labelledBy={aboutId} className="gap-1.5 md:min-h-0 md:flex-1 md:scroll-inside">
        <div className="flex items-center justify-between gap-2">
          <h2 id={aboutId} className="text-card-title font-bold">
            Sobre
          </h2>
          <IconButton
            label="Fixar no Início"
            icon={<DiaryIcon name="pin" />}
            pressed={discussion.pinned}
            onClick={() => {
              if (!pin.isPending) {
                pin.mutate(!discussion.pinned);
              }
            }}
          />
        </div>
        <dl className="flex flex-col gap-1.5">
          <AboutRow label="Fórum" value={discussion.forum.name} />
          <AboutRow label="Aberta por" value={`@${discussion.author.nickname}`} />
          <AboutRow
            label="Respostas"
            value={`${replyCount(discussion.replyCount)} · aberta em ${formatDiaryDay(discussion.createdAt)}`}
          />
          {discussion.status === 'resolved' && <AboutRow label="Situação" value="Resolvida" />}
        </dl>
        {discussion.topics.length > 0 && (
          <ul aria-label="Temas" className="flex flex-wrap gap-1.5">
            {discussion.topics.map((topic) => (
              <li key={topic.id}>
                <Chip>{topic.name}</Chip>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-2 flex flex-wrap gap-2">
          {discussion.can.resolve && (
            <Button
              variant={discussion.status === 'resolved' ? 'secondary' : 'primary'}
              className="gap-2"
              onClick={() => {
                if (!status.isPending) {
                  status.mutate({
                    resolved: discussion.status !== 'resolved',
                    answer: null,
                  });
                }
              }}
            >
              <DiaryIcon name="check" />
              {discussion.status === 'resolved' ? 'Reabrir' : 'Marcar resolvida'}
            </Button>
          )}
          {discussion.can.delete && (
            <Button
              variant="danger"
              className="gap-2"
              onClick={() => {
                setDeleting(true);
              }}
            >
              <DiaryIcon name="trash" />
              Apagar discussão
            </Button>
          )}
        </div>
      </Tile>
      {discussion.can.moderate && (
        <ModerationTile
          discussion={discussion}
          onRemoved={() => {
            void navigate(back.to, { replace: true });
          }}
        />
      )}
    </div>
  );

  return (
    <div className="mt-6 flex flex-col gap-2.5 md:mt-0 md:grid md:min-h-0 md:flex-1 md:grid-cols-12 md:grid-rows-[minmax(0,1fr)]">
      <Tile tone="dark" labelledBy={titleId} className={`overflow-hidden md:col-span-8 md:min-h-0 ${wide ? '' : phoneScreenClasses}`}>
        {wide ? (
          <div className="flex flex-col gap-1">
            <Link
              to={back.to}
              className="inline-flex min-h-11 items-center self-start text-sm font-semibold text-success-green underline-offset-4 hover:underline"
            >
              ‹ {back.label}
            </Link>
            <h2 id={titleId} tabIndex={-1} className="text-card-title font-bold wrap-anywhere">
              {discussion.title}
            </h2>
          </div>
        ) : (
          <ConversationBar titleId={titleId} title={discussion.title} back={back} subtitle={`${back.label} · Sobre`} details={aside} />
        )}
        <div className={wide ? 'contents' : phoneFeedClasses}>
          <DiscussionFeed discussion={discussion} onAnswer={answer} onArrived={read} />
        </div>
        <div className={wide ? 'contents' : phoneComposerClasses}>
          {discussion.locked ? (
            <p className="flex flex-none items-center gap-2 rounded-[1.375rem] bg-plant-black/40 px-4.5 py-3 text-sm">
              <DiaryIcon name="lock" size={18} />
              {discussionFailureTexts.locked}
            </p>
          ) : discussion.can.reply ? (
            <DiscussionComposer discussionId={discussion.id} author={discussion.author.nickname} />
          ) : (
            <p className="flex-none rounded-[1.375rem] bg-plant-black/40 px-4.5 py-3 text-sm">
              Sua conta pode ler esta discussão, mas ainda não responder.
            </p>
          )}
        </div>
      </Tile>
      {wide && aside}
      {deleting && (
        <DeleteDiscussionDialog
          discussion={discussion}
          onCancel={() => {
            setDeleting(false);
          }}
          onDeleted={() => {
            void navigate(back.to, { replace: true });
            showToast('Discussão apagada.');
          }}
        />
      )}
    </div>
  );
}

function AboutRow({ label, value }: { readonly label: string; readonly value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 text-sm">
      <dt className="text-off-white/80">{label}</dt>
      <dd className="text-right font-semibold wrap-anywhere">{value}</dd>
    </div>
  );
}

/** «Apagar esta discussão?»: only while nobody else has written in it (contract, `DELETE`). */
function DeleteDiscussionDialog({
  discussion,
  onCancel,
  onDeleted,
}: {
  readonly discussion: Discussion;
  readonly onCancel: () => void;
  readonly onDeleted: () => void;
}) {
  const queryClient = useQueryClient();

  const remove = useMutation({
    mutationFn: () => discussionsApi.remove(discussion.id),
    onSuccess: () => {
      dropDiscussion(queryClient, discussion.id);
      onDeleted();
    },
  });

  return (
    <ConfirmDialog
      title="Apagar esta discussão?"
      message="A discussão e as suas mensagens somem de vez. Não dá para desfazer."
      confirmLabel="Apagar"
      pendingLabel="Apagando…"
      tone="danger"
      pending={remove.isPending}
      error={remove.isError ? discussionFailureMessage(remove.error) : undefined}
      errorMessages={failureMessages}
      onConfirm={() => {
        remove.mutate();
      }}
      onCancel={onCancel}
    />
  );
}
