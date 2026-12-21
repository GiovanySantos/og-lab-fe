import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import { fieldTitle, showErrorToast } from '../../components/errorToast';
import { fieldErrorClasses } from '../../components/fieldErrorClasses';
import { FormDialog } from '../../components/FormDialog';
import { ReservedMessage } from '../../components/ReservedMessage';
import { TextAreaField } from '../../components/TextAreaField';
import { TextField } from '../../components/TextField';
import { reportFirstInvalid, useFieldAlert } from '../../components/useFieldAlert';
import { discussionKeys, discussionsApi, storeDiscussion } from './api/discussionsApi';
import {
  type Discussion,
  type Forum,
  cleanText,
  discussionFailureMessage,
  discussionFailureTexts,
  discussionTitleError,
  discussionTitleMessages,
  messageMax,
  messageTextError,
  messageTextMessages,
  topicIdsError,
  topicMessages,
  topicsMax,
} from './api/discussionsContract';

const failureMessages: readonly string[] = Object.values(discussionFailureTexts);

/** A pressed-or-not pill of a single or multiple choice, as the canvas draws «Fórum» and «Temas». */
function ChoicePill({
  label,
  pressed,
  disabled = false,
  onToggle,
}: {
  readonly label: string;
  readonly pressed: boolean;
  readonly disabled?: boolean;
  readonly onToggle: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      aria-disabled={disabled ? true : undefined}
      onClick={() => {
        if (!disabled) {
          onToggle();
        }
      }}
      className={`inline-flex min-h-11 items-center rounded-[1.375rem] border px-4 text-sm ${pressed ? 'cursor-pointer border-transparent bg-off-white font-semibold text-plant-black' : disabled ? 'border-transparent bg-plant-black/20 text-green-gray' : 'cursor-pointer border-transparent bg-plant-black/40 hover:bg-plant-black/60'} forced-colors:border-[CanvasText] forced-colors:aria-pressed:border-[Highlight]`}
    >
      {label}
    </button>
  );
}

interface NewDiscussionDialogProps {
  /** The forums the reader may create in (`canCreate`), in the catalogue's order. */
  readonly forums: readonly Forum[];
  /** The forum and topic chosen at first: the screen it opened from. */
  readonly initialForum?: string | undefined;
  readonly initialTopic?: string | undefined;
  readonly onClose: () => void;
  readonly onCreated: (created: Discussion) => void;
}

/**
 * «Nova discussão» (canvas `DiscussoesBNova`): the forum, its topics (1 to 3, none in a forum
 * without topics), the title (3 to 120 characters) and the opening message (1 to 4000).
 */
export function NewDiscussionDialog({ forums, initialForum, initialTopic, onClose, onCreated }: NewDiscussionDialogProps) {
  const queryClient = useQueryClient();
  const topicsId = useId();
  const titleRef = useRef<HTMLInputElement>(null);
  const topicsRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const fieldAlert = useFieldAlert();
  const firstForum = forums.find((forum) => forum.id === initialForum) ?? forums[0];
  const [forumId, setForumId] = useState(firstForum?.id ?? '');
  const forum = forums.find((item) => item.id === forumId);
  const [topicIds, setTopicIds] = useState<readonly string[]>(
    initialTopic !== undefined && firstForum?.topics.some((topic) => topic.id === initialTopic) === true ? [initialTopic] : [],
  );
  const [errors, setErrors] = useState<{
    readonly title?: string | undefined;
    readonly topics?: string | undefined;
    readonly text?: string | undefined;
  }>({});

  const create = useMutation({
    mutationFn: discussionsApi.create,
    onSuccess: (created) => {
      storeDiscussion(queryClient, created);
      void queryClient.invalidateQueries({ queryKey: discussionKeys.lists });
      void queryClient.invalidateQueries({ queryKey: discussionKeys.forums });
      onCreated(created);
    },
  });

  const available = forum?.topics.length ?? 0;

  return (
    <FormDialog
      title="Nova discussão"
      submitLabel="Publicar"
      pendingLabel="Publicando…"
      size="md"
      pending={create.isPending}
      error={create.isError ? discussionFailureMessage(create.error) : undefined}
      errorMessages={failureMessages}
      fieldAlert={fieldAlert.text}
      initialFocusRef={titleRef}
      onCancel={onClose}
      onSubmit={(form) => {
        const titleValue = form.get('title');
        const textValue = form.get('text');
        const title = typeof titleValue === 'string' ? titleValue : '';
        const text = typeof textValue === 'string' ? textValue : '';
        const next = {
          title: discussionTitleError(title),
          topics: topicIdsError(topicIds, available),
          text: messageTextError(text),
        };

        create.reset();
        flushSync(() => {
          setErrors(next);
          fieldAlert.clear();
        });
        let failed = reportFirstInvalid([{ input: titleRef.current, error: next.title }], fieldAlert.announceLater);

        // The topics are buttons, which name no error when focused: the alert reads it.
        if (!failed && next.topics !== undefined) {
          topicsRef.current?.querySelector('button')?.focus();
          fieldAlert.announceLater(next.topics);
          showErrorToast({ title: fieldTitle('Temas'), detail: next.topics });
          failed = true;
        }
        failed ||= reportFirstInvalid([{ input: textRef.current, error: next.text }], fieldAlert.announceLater);

        if (!failed && forum !== undefined) {
          create.mutate({ forumId: forum.id, topicIds, title: cleanText(title), text: cleanText(text) });
        }
      }}
    >
      {forums.length > 1 && (
        <div className="flex flex-col gap-2">
          <span id={`${topicsId}-forum`} className="font-semibold">
            Fórum
          </span>
          <div role="group" aria-labelledby={`${topicsId}-forum`} className="flex flex-wrap gap-1.5">
            {forums.map((item) => (
              <ChoicePill
                key={item.id}
                label={item.name}
                pressed={item.id === forumId}
                onToggle={() => {
                  setForumId(item.id);
                  setTopicIds([]);
                  setErrors((current) => ({ ...current, topics: undefined }));
                }}
              />
            ))}
          </div>
        </div>
      )}
      <TextField
        ref={titleRef}
        label="Título"
        name="title"
        autoComplete="off"
        hint="De 3 a 120 caracteres. Diga o assunto numa linha."
        error={errors.title}
        errorMessages={discussionTitleMessages}
      />
      {available > 0 && (
        <div className="flex flex-col gap-2">
          <span id={`${topicsId}-label`} className="font-semibold">
            Temas <span className="font-normal text-green-gray">· de 1 a {topicsMax}</span>
          </span>
          <div
            ref={topicsRef}
            role="group"
            aria-labelledby={`${topicsId}-label`}
            aria-describedby={topicsId}
            className="flex flex-wrap gap-1.5"
          >
            {forum?.topics.map((topic) => {
              const pressed = topicIds.includes(topic.id);

              return (
                <ChoicePill
                  key={topic.id}
                  label={topic.name}
                  pressed={pressed}
                  disabled={!pressed && topicIds.length >= topicsMax}
                  onToggle={() => {
                    setTopicIds(pressed ? topicIds.filter((id) => id !== topic.id) : [...topicIds, topic.id]);
                    setErrors((current) => ({ ...current, topics: undefined }));
                  }}
                />
              );
            })}
          </div>
          <ReservedMessage id={topicsId} messages={topicMessages} message={errors.topics} messageClassName={fieldErrorClasses()} />
        </div>
      )}
      <TextAreaField
        ref={textRef}
        label="Mensagem"
        name="text"
        maxLength={messageMax}
        error={errors.text}
        errorMessages={messageTextMessages}
        sizeClassName="min-h-32"
      />
    </FormDialog>
  );
}
