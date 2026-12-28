import { useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { Link, useParams } from 'react-router';

import { Button } from '../../components/Button';
import { ButtonLink } from '../../components/ButtonLink';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { PageHeader } from '../../components/PageHeader';
import { ProgressBar } from '../../components/ProgressBar';
import { StatusBadge } from '../../components/StatusBadge';
import { Tile, TilePlaceholder } from '../../components/Tile';
import { isContractError } from '../../lib/httpErrors';
import { BodyState } from '../diarios/diaryParts';
import { DiaryIcon } from '../diarios/diaryIcons';
import { RetryButton } from '../parceiros/partnerParts';
import { libraryApi, refreshLibrary, useLibraryText } from './api/libraryApi';
import { type LibraryText, libraryErrors } from './api/libraryContract';
import { bibliotecaPaths } from './bibliotecaPaths';
import { Cover } from './Cover';
import { chapterStatusLabels, textMeta, textOnlyNote, textStatusLabels } from './libraryText';

const back = { to: bibliotecaPaths.home, label: 'Voltar à Biblioteca' };

/** One text: its cover, its details, where the reader stopped and its chapters (reading 3). */
export function TextPage() {
  const { textId = '' } = useParams();
  const text = useLibraryText(textId);

  if (text.isPending) {
    return (
      <div role="status" className="flex flex-col gap-4">
        <PageHeader title="Biblioteca" subtitle="" back={back} />
        <span className="sr-only">Carregando o texto…</span>
        <TilePlaceholder className="h-72" />
      </div>
    );
  }
  if (text.isError) {
    const missing = isContractError(text.error, 404, libraryErrors.notFound);

    return (
      <div className="flex flex-col gap-4">
        <PageHeader title="Biblioteca" back={back} />
        <Tile tone="dark" label="Texto">
          {missing ? (
            <BodyState role="alert" icon={<DiaryIcon name="alert" />} title="Este texto não existe ou você não tem acesso a ele." />
          ) : (
            <BodyState role="alert" icon={<DiaryIcon name="alert" />} title="Não foi possível carregar o texto." hint="Tente de novo em alguns segundos.">
              <RetryButton
                onRetry={() => {
                  void text.refetch();
                }}
              />
            </BodyState>
          )}
        </Tile>
      </div>
    );
  }
  return <TextDetails text={text.data} />;
}

function TextDetails({ text }: { readonly text: LibraryText }) {
  const queryClient = useQueryClient();
  const chaptersTitleId = useId();
  const [archiving, setArchiving] = useState(false);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState<string | undefined>(undefined);
  const first = text.chapters[0];
  const place = text.progress !== null && text.chapters.some((chapter) => chapter.id === text.progress?.chapterId) ? text.progress : null;
  const byLine = [text.author, `por @${text.creatorNickname}`].filter((each) => each !== '').join(' · ');

  const archive = () => {
    setPending(true);
    setFailed(undefined);
    libraryApi.setTextStatus(text.id, 'archived').then(
      () => {
        setPending(false);
        setArchiving(false);
        refreshLibrary(queryClient);
      },
      () => {
        setPending(false);
        setFailed('Não foi possível arquivar. Tente de novo.');
      },
    );
  };

  return (
    <div className="flex flex-col gap-4 md:h-full md:min-h-0">
      <title>{`${text.title} · Biblioteca · OGLAB`}</title>
      <PageHeader title={text.title} subtitle={byLine} back={back} />
      <div className="grid gap-4 md:min-h-0 md:flex-1 md:grid-cols-12">
        <Tile tone="dark" label="Sobre o texto" className="md:col-span-5 md:scroll-inside">
          <div className="flex gap-4">
            <Cover text={text} className="w-32 flex-none sm:w-40" />
            <div className="flex min-w-0 flex-col gap-2">
              <p className="text-sm text-green-gray">{textMeta(text)}</p>
              {text.status !== 'published' && (
                <span>
                  <StatusBadge tone="muted">{textStatusLabels[text.status]}</StatusBadge>
                </span>
              )}
              {place !== null && (
                <div className="flex flex-col gap-1">
                  <span className="text-sm">{`${String(place.percent)}% lido`}</span>
                  <ProgressBar label={`Progresso de ${text.title}`} percent={place.percent} />
                </div>
              )}
            </div>
          </div>
          {text.description !== '' && <p className="whitespace-pre-line">{text.description}</p>}
          <div className="flex flex-wrap gap-2.5">
            {first !== undefined && (
              <ButtonLink to={bibliotecaPaths.read(text.id, place?.chapterId ?? first.id)}>{place === null ? 'Começar a ler' : 'Continuar lendo'}</ButtonLink>
            )}
            {text.canEdit && (
              <ButtonLink variant="secondary" to={bibliotecaPaths.edit(text.id)}>
                Editar texto
              </ButtonLink>
            )}
            {text.canArchive && text.status !== 'archived' && (
              <Button
                variant="secondary"
                onClick={() => {
                  setArchiving(true);
                }}
              >
                Arquivar
              </Button>
            )}
          </div>
          <p className="text-sm text-green-gray">{textOnlyNote}</p>
        </Tile>
        <Tile tone="dark" labelledBy={chaptersTitleId} className="md:col-span-7 md:scroll-inside">
          <h2 id={chaptersTitleId} className="text-card-title font-bold">
            Sumário
          </h2>
          {text.chapters.length === 0 ? (
            <p className="text-green-gray">Este texto ainda não tem capítulos.</p>
          ) : (
            <ol className="flex flex-col gap-1">
              {text.chapters.map((chapter, index) => (
                <li key={chapter.id}>
                  <Link
                    to={bibliotecaPaths.read(text.id, chapter.id)}
                    aria-current={place?.chapterId === chapter.id ? 'step' : undefined}
                    className="flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 hover:bg-off-white/10 aria-[current=step]:bg-off-white/10"
                  >
                    <span className="w-6 flex-none text-right text-green-gray">{index + 1}</span>
                    <span className="flex-1 wrap-break-word">{chapter.title}</span>
                    {chapter.status === 'draft' && <StatusBadge tone="muted">{chapterStatusLabels.draft}</StatusBadge>}
                  </Link>
                </li>
              ))}
            </ol>
          )}
        </Tile>
      </div>
      {archiving && (
        <ConfirmDialog
          title="Arquivar este texto?"
          message="Ele sai da estante e ninguém mais o lê, mas nada é apagado. Quem escreveu pode trazê-lo de volta."
          confirmLabel="Arquivar"
          pendingLabel="Arquivando…"
          pending={pending}
          error={failed}
          onConfirm={archive}
          onCancel={() => {
            setArchiving(false);
            setFailed(undefined);
          }}
        />
      )}
    </div>
  );
}
