import { useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';

import { Button } from '../../../components/Button';
import { ConfirmDialog } from '../../../components/ConfirmDialog';
import { fieldErrorClasses } from '../../../components/fieldErrorClasses';
import { FormDialog } from '../../../components/FormDialog';
import { PageHeader } from '../../../components/PageHeader';
import { StatusBadge } from '../../../components/StatusBadge';
import { TextField } from '../../../components/TextField';
import { Tile, TilePlaceholder } from '../../../components/Tile';
import { isContractError } from '../../../lib/httpErrors';
import { BodyState } from '../../diarios/diaryParts';
import { DiaryIcon } from '../../diarios/diaryIcons';
import { libraryApi, libraryKeys, refreshLibrary, useChapter, useLibraryText } from '../api/libraryApi';
import { type CoverColor, type LibraryText, libraryErrors, libraryLimits } from '../api/libraryContract';
import { bibliotecaPaths } from '../bibliotecaPaths';
import { chapterStatusLabels, textStatusLabels } from '../libraryText';
import { ChapterEditor } from './ChapterEditor';
import { type DetailsErrors, readDetailsForm } from './detailsForm';
import { TextDetailsFields } from './TextDetailsFields';

const back = { to: bibliotecaPaths.mine, label: 'Voltar a Meus textos' };

/**
 * A Professor's editor of one of their texts (the plan's phase 3): its chapters in order, each
 * written in the app and published on its own, and the text's details, status and deletion.
 */
export function EditorPage() {
  const { textId = '', chapterId: chapterParam } = useParams();
  const text = useLibraryText(textId);

  if (text.isPending) {
    return (
      <div role="status" className="flex flex-col gap-4">
        <PageHeader title="Editar texto" subtitle="" back={back} />
        <span className="sr-only">Carregando o texto…</span>
        <TilePlaceholder className="h-72" />
      </div>
    );
  }
  if (text.isError || !text.data.canEdit) {
    const missing = text.isError && isContractError(text.error, 404, libraryErrors.notFound);

    return (
      <div className="flex flex-col gap-4">
        <PageHeader title="Editar texto" back={back} />
        <Tile tone="dark" label="Texto">
          <BodyState
            role="alert"
            icon={<DiaryIcon name="alert" />}
            title={
              text.isError
                ? missing
                  ? 'Este texto não existe ou você não tem acesso a ele.'
                  : 'Não foi possível carregar o texto.'
                : 'Só quem escreveu este texto pode editá-lo.'
            }
          >
            {text.isError && !missing && (
              <Button
                variant="secondary"
                onClick={() => {
                  void text.refetch();
                }}
              >
                Tentar novamente
              </Button>
            )}
          </BodyState>
        </Tile>
      </div>
    );
  }
  return <Editor text={text.data} chapterId={chapterParam ?? text.data.chapters[0]?.id} />;
}

function Editor({ text, chapterId }: { readonly text: LibraryText; readonly chapterId: string | undefined }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const chapter = useChapter(text.id, chapterId);
  const chaptersTitleId = useId();
  const [newTitle, setNewTitle] = useState('');
  const [newError, setNewError] = useState<string | undefined>(undefined);
  const [adding, setAdding] = useState(false);
  const [editingDetails, setEditingDetails] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<string | undefined>(undefined);
  const [reloads, setReloads] = useState(0);

  const addChapter = () => {
    const title = newTitle.normalize('NFC').trim();

    if (title === '' || Array.from(title).length > libraryLimits.chapterTitle) {
      setNewError(title === '' ? 'Dê um título ao capítulo.' : `Até ${String(libraryLimits.chapterTitle)} caracteres.`);
      return;
    }
    setNewError(undefined);
    setAdding(true);
    libraryApi.createChapter(text.id, title).then(
      (created) => {
        setAdding(false);
        setNewTitle('');
        queryClient.setQueryData(libraryKeys.chapter(text.id, created.id), created);
        refreshLibrary(queryClient);
        void navigate(bibliotecaPaths.edit(text.id, created.id));
      },
      (error: unknown) => {
        setAdding(false);
        setNewError(isContractError(error, 409, libraryErrors.limitReached) ? 'O texto já tem 300 capítulos.' : 'Não foi possível criar o capítulo.');
      },
    );
  };

  const reorder = (index: number, by: -1 | 1) => {
    const ids = text.chapters.map((entry) => entry.id);
    const [taken] = ids.splice(index, 1);

    if (taken !== undefined) {
      ids.splice(index + by, 0, taken);
      setFailure(undefined);
      libraryApi.orderChapters(text.id, ids).then(
        (saved) => {
          queryClient.setQueryData(libraryKeys.text(text.id), saved);
          refreshLibrary(queryClient);
        },
        () => {
          setFailure('Não foi possível mudar a ordem. Tente de novo.');
        },
      );
    }
  };

  const setStatus = (status: 'draft' | 'published') => {
    setFailure(undefined);
    libraryApi.setTextStatus(text.id, status).then(
      (saved) => {
        queryClient.setQueryData(libraryKeys.text(text.id), saved);
        refreshLibrary(queryClient);
      },
      () => {
        setFailure('Não foi possível mudar o estado do texto. Tente de novo.');
      },
    );
  };

  const remove = () => {
    setPending(true);
    libraryApi.deleteText(text.id).then(
      () => {
        refreshLibrary(queryClient);
        void navigate(bibliotecaPaths.mine);
      },
      () => {
        setPending(false);
        setFailure('Não foi possível excluir o texto. Tente de novo.');
      },
    );
  };

  const published = text.chapters.some((entry) => entry.status === 'published');

  return (
    <div className="flex flex-col gap-4 md:h-full md:min-h-0">
      <title>{`Editar ${text.title} · Biblioteca · OGLAB`}</title>
      <PageHeader title={text.title} subtitle={`${textStatusLabels[text.status]} · escrito por você`} back={back} />
      <div className="grid gap-4 md:min-h-0 md:flex-1 md:grid-cols-12">
        <Tile tone="dark" labelledBy={chaptersTitleId} className="md:col-span-4 md:scroll-inside">
          <h2 id={chaptersTitleId} className="text-card-title font-bold">
            Capítulos
          </h2>
          <ol className="flex flex-col gap-1">
            {text.chapters.map((entry, index) => (
              <li key={entry.id} className="flex items-center gap-1">
                <Link
                  to={bibliotecaPaths.edit(text.id, entry.id)}
                  aria-current={entry.id === chapterId ? 'page' : undefined}
                  className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-lg px-2 hover:bg-off-white/10 aria-[current=page]:bg-off-white/15 aria-[current=page]:font-semibold"
                >
                  <span className="w-5 flex-none text-right text-green-gray">{index + 1}</span>
                  <span className="min-w-0 flex-1 truncate">{entry.title}</span>
                  {entry.status === 'draft' && <span className="text-xs text-green-gray">{chapterStatusLabels.draft}</span>}
                </Link>
                <OrderButton label={`Subir ${entry.title}`} disabled={index === 0} onClick={() => { reorder(index, -1); }}>
                  ↑
                </OrderButton>
                <OrderButton label={`Descer ${entry.title}`} disabled={index === text.chapters.length - 1} onClick={() => { reorder(index, 1); }}>
                  ↓
                </OrderButton>
              </li>
            ))}
          </ol>
          <form
            noValidate
            className="flex flex-col gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              addChapter();
            }}
          >
            <TextField
              label="Novo capítulo"
              name="newChapter"
              autoComplete="off"
              value={newTitle}
              error={newError}
              onChange={(event) => {
                setNewTitle(event.target.value);
              }}
            />
            <Button type="submit" variant="secondary" unavailable={adding}>
              + Novo capítulo
            </Button>
          </form>
          <div className="mt-2 flex flex-col gap-2 border-t border-off-white/14 pt-3">
            <p className="flex items-center gap-2">
              Texto: <StatusBadge tone={text.status === 'published' ? 'standard' : 'muted'}>{textStatusLabels[text.status]}</StatusBadge>
            </p>
            {text.status === 'published' ? (
              <Button variant="secondary" onClick={() => { setStatus('draft'); }}>
                Voltar a rascunho
              </Button>
            ) : (
              <Button onClick={() => { setStatus('published'); }}>Publicar texto</Button>
            )}
            {text.status !== 'archived' && !published && (
              <p className="text-sm text-green-gray">O texto entra na estante quando estiver publicado e tiver ao menos um capítulo publicado.</p>
            )}
            <Button variant="secondary" onClick={() => { setEditingDetails(true); }}>
              Dados do texto
            </Button>
            <Button variant="danger" onClick={() => { setDeleting(true); }}>
              Excluir texto
            </Button>
            {failure !== undefined && (
              <p role="alert" className={fieldErrorClasses()}>
                {failure}
              </p>
            )}
          </div>
        </Tile>
        <Tile tone="dark" label="Capítulo" className="md:col-span-8 md:scroll-inside">
          {chapterId === undefined ? (
            <BodyState icon={<DiaryIcon name="pen" />} title="Este texto ainda não tem capítulos." hint="Dê um título ao primeiro capítulo, ao lado, para começar a escrever." />
          ) : chapter.data === undefined ? (
            chapter.isError ? (
              <BodyState role="alert" icon={<DiaryIcon name="alert" />} title="Não foi possível carregar o capítulo.">
                <Button variant="secondary" onClick={() => { void chapter.refetch(); }}>
                  Tentar novamente
                </Button>
              </BodyState>
            ) : (
              <p role="status">Carregando o capítulo…</p>
            )
          ) : (
            <ChapterEditor
              key={`${chapter.data.id}:${String(reloads)}`}
              textId={text.id}
              chapter={chapter.data}
              onReload={() => {
                void chapter.refetch().then(() => {
                  setReloads((count) => count + 1);
                });
              }}
              onDeleted={() => {
                void navigate(bibliotecaPaths.edit(text.id));
              }}
            />
          )}
        </Tile>
      </div>
      {editingDetails && (
        <DetailsDialog
          text={text}
          onDone={() => {
            setEditingDetails(false);
          }}
        />
      )}
      {deleting && (
        <ConfirmDialog
          title="Excluir este texto?"
          message="O texto, todos os capítulos e o ponto de leitura de cada pessoa são apagados para sempre. Para só tirar da estante, volte-o a rascunho."
          confirmLabel="Excluir"
          tone="danger"
          pendingLabel="Excluindo…"
          pending={pending}
          onConfirm={remove}
          onCancel={() => {
            setDeleting(false);
          }}
        />
      )}
    </div>
  );
}

function OrderButton({ label, disabled, onClick, children }: { readonly label: string; readonly disabled: boolean; readonly onClick: () => void; readonly children: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="flex size-11 flex-none cursor-pointer items-center justify-center rounded-lg hover:bg-off-white/10 disabled:cursor-default disabled:opacity-30"
    >
      <span aria-hidden="true">{children}</span>
    </button>
  );
}

function DetailsDialog({ text, onDone }: { readonly text: LibraryText; readonly onDone: () => void }) {
  const queryClient = useQueryClient();
  const [errors, setErrors] = useState<DetailsErrors>({});
  const [cover, setCover] = useState<CoverColor>(text.cover);
  const [title, setTitle] = useState(text.title);
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<string | undefined>(undefined);

  return (
    <FormDialog
      title="Dados do texto"
      submitLabel="Salvar"
      pendingLabel="Salvando…"
      pending={pending}
      error={failure}
      size="md"
      onCancel={onDone}
      onSubmit={(form) => {
        const read = readDetailsForm(form, text.audience);

        if ('errors' in read) {
          setErrors(read.errors);
          return;
        }
        setErrors({});
        setPending(true);
        libraryApi.updateText(text.id, read.details).then(
          (saved) => {
            queryClient.setQueryData(libraryKeys.text(text.id), saved);
            refreshLibrary(queryClient);
            onDone();
          },
          () => {
            setPending(false);
            setFailure('Não foi possível salvar. Tente de novo.');
          },
        );
      }}
    >
      <TextDetailsFields initial={text} errors={errors} cover={cover} onCover={setCover} previewTitle={title} onTitle={setTitle} />
      <p className="mt-4 text-sm text-green-gray">
        {text.audience === null
          ? 'Quem pode ler: todos os membros que podem ver a Biblioteca.'
          : 'Quem pode ler: a regra que este texto já tem, mantida.'}
      </p>
    </FormDialog>
  );
}
