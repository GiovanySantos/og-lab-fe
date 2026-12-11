import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router';

import { Button } from '../../components/Button';
import { IconButton } from '../../components/IconButton';
import { Tile } from '../../components/Tile';
import { useToast } from '../../components/toastContext';
import { HttpError } from '../../lib/http';
import { diariesApi, diaryKeys, storeDiary, useDiary, usePinnedDiary } from './api/diariesApi';
import { type Diary, diaryFailureMessage, isDiaryRefusal } from './api/diariesContract';
import { Composer } from './Composer';
import { DeleteDiaryDialog, SettingsDialog } from './DiaryDialogs';
import { BodyState, DiaryChips } from './diaryParts';
import { DiaryIcon } from './diaryIcons';
import { diariesPath } from './diaryPaths';
import { MessageFeed } from './MessageFeed';

interface DiaryPanelProps {
  /** The diary open; none from `md` while the list has none to open. */
  readonly id: string | undefined;
  /** Below `md` the diary is a screen of its own, with «Diários» to go back. */
  readonly standalone: boolean;
  /** After the diary is deleted, from its settings or by an admin. */
  readonly onDeleted: () => void;
  readonly className?: string;
}

/**
 * The diary tile (docs/specs/diaries.md, «Diary»): the header (name, «por @apelido», strains and
 * visibility, the pin, and the gear for the owner), the feed, which scrolls inside the tile, and
 * the text box, always in view under it.
 */
export function DiaryPanel({ id, standalone, onDeleted, className = '' }: DiaryPanelProps) {
  const titleId = useId();
  const diary = useDiary(id);

  return (
    <Tile tone="dark" labelledBy={titleId} className={`overflow-hidden ${className}`}>
      {id === undefined ? (
        <>
          <h2 id={titleId} className="sr-only">
            Diário
          </h2>
          <BodyState
            icon={<DiaryIcon name="leaf" />}
            title="Nenhum diário aberto."
            hint="Escolha um diário na lista ou crie o seu."
          />
        </>
      ) : diary.isPending ? (
        <>
          <PanelHeader titleId={titleId} title="Carregando diário…" standalone={standalone} />
          <BodyState role="status" icon={<DiaryIcon name="leaf" />} title="Carregando diário…" />
        </>
      ) : diary.isError ? (
        <>
          <PanelHeader titleId={titleId} title="Diário" standalone={standalone} />
          {isDiaryRefusal(diary.error, 'notFound') || (diary.error instanceof HttpError && diary.error.status === 400) ? (
            <BodyState
              role="alert"
              icon={<DiaryIcon name="alert" />}
              title="Este diário não existe mais ou você não tem acesso a ele."
              hint="Escolha outro diário na lista."
            />
          ) : (
            <BodyState
              role="alert"
              icon={<DiaryIcon name="alert" />}
              title="Não foi possível carregar o diário."
              hint="Tente de novo em alguns segundos."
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
        <LoadedDiary key={diary.data.id} diary={diary.data} titleId={titleId} standalone={standalone} onDeleted={onDeleted} />
      )}
    </Tile>
  );
}

interface PanelHeaderProps {
  readonly titleId: string;
  readonly title: string;
  readonly standalone: boolean;
  readonly actions?: ReactNode;
}

/** The back link (phone), the actions and the diary's name, the tile's h2. */
function PanelHeader({ titleId, title, standalone, actions }: PanelHeaderProps) {
  const heading = (
    <h2 id={titleId} tabIndex={-1} className="min-w-0 flex-1 text-card-title font-bold wrap-anywhere max-md:text-lg">
      {title}
    </h2>
  );

  return standalone ? (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-2.5">
        <Link
          to={diariesPath}
          className="inline-flex min-h-11 flex-1 items-center gap-1 text-back font-semibold text-success-green underline-offset-4 hover:underline"
        >
          <DiaryIcon name="back" />
          Diários
        </Link>
        {actions}
      </div>
      {heading}
    </div>
  ) : (
    <div className="flex min-h-11 items-center gap-2.5">
      {heading}
      {actions}
    </div>
  );
}

interface LoadedDiaryProps {
  readonly diary: Diary;
  readonly titleId: string;
  readonly standalone: boolean;
  readonly onDeleted: () => void;
}

function LoadedDiary({ diary, titleId, standalone, onDeleted }: LoadedDiaryProps) {
  const queryClient = useQueryClient();
  const showToast = useToast();
  const pinned = usePinnedDiary();
  const [dialog, setDialog] = useState<'settings' | 'delete' | null>(null);
  const gearRef = useRef<HTMLButtonElement>(null);

  // Opening a diary reads it: its gold dot goes, here and in the list.
  const markRead = useMutation({
    mutationFn: () => diariesApi.markRead(diary.id),
    onSuccess: () => {
      storeDiary(queryClient, { ...diary, hasNew: false });
    },
  });
  const { mutate: read } = markRead;
  useEffect(() => {
    read();
  }, [read]);

  const pin = useMutation({
    mutationFn: (next: boolean) => diariesApi.pin(diary.id, next),
    onSuccess: (updated, next) => {
      const previous = pinned.data;
      storeDiary(queryClient, updated);
      if (previous !== undefined && previous !== null && previous.id !== updated.id) {
        storeDiary(queryClient, { ...previous, pinned: false });
      }
      queryClient.setQueryData(diaryKeys.pinned, next ? updated : null);
      showToast(
        !next
          ? 'Diário desafixado do seu início.'
          : previous !== undefined && previous !== null && previous.id !== updated.id
            ? `Diário fixado no seu início. "${previous.title}" deixou de estar fixado.`
            : 'Diário fixado no seu início.',
      );
    },
    onError: (error) => {
      showToast(diaryFailureMessage(error));
    },
  });

  const actions = (
    <>
      <IconButton
        label="Fixar no início"
        icon={<DiaryIcon name="pin" />}
        pressed={diary.pinned}
        onClick={() => {
          if (!pin.isPending) {
            pin.mutate(!diary.pinned);
          }
        }}
      />
      {diary.isOwner ? (
        <IconButton
          ref={gearRef}
          label="Configurações do diário"
          icon={<DiaryIcon name="gear" />}
          onClick={() => {
            setDialog('settings');
          }}
        />
      ) : (
        diary.canDelete && (
          <IconButton
            label="Apagar diário"
            icon={<DiaryIcon name="trash" />}
            onClick={() => {
              setDialog('delete');
            }}
          />
        )
      )}
    </>
  );

  return (
    <>
      <PanelHeader titleId={titleId} title={diary.title} standalone={standalone} actions={actions} />
      <div className="-mx-5 -mt-1 flex items-center gap-1.5 overflow-x-auto px-5 [scrollbar-width:none] max-md:flex-nowrap md:flex-wrap short:-mx-4 short:px-4">
        <span className="flex-none text-sm whitespace-nowrap text-green-gray">por @{diary.owner.nickname}</span>
        <DiaryChips strains={diary.strains} visibility={diary.visibility} />
      </div>
      <MessageFeed diary={diary} />
      <Composer diaryId={diary.id} />
      {dialog === 'settings' && (
        <SettingsDialog
          diary={diary}
          onClose={() => {
            setDialog(null);
          }}
          onDeleted={onDeleted}
        />
      )}
      {dialog === 'delete' && (
        <DeleteDiaryDialog
          diary={diary}
          onCancel={() => {
            setDialog(null);
          }}
          onDeleted={onDeleted}
        />
      )}
    </>
  );
}
