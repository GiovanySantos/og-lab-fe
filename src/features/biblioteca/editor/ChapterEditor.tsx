import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useId, useRef, useState } from 'react';

import { Button } from '../../../components/Button';
import { ButtonLink } from '../../../components/ButtonLink';
import { ConfirmDialog } from '../../../components/ConfirmDialog';
import { fieldErrorClasses, fieldFillClasses } from '../../../components/fieldErrorClasses';
import { StatusBadge } from '../../../components/StatusBadge';
import { TextField } from '../../../components/TextField';
import { isContractError } from '../../../lib/httpErrors';
import { uploadImage, useImage } from '../../media/api/mediaApi';
import { imageAccept, imageUnreadableMessage, mediaFailureMessage, mediaLimits } from '../../media/api/mediaContract';
import { UnreadableImageError, reduceImage } from '../../media/reduceImage';
import { libraryApi, libraryKeys, refreshLibrary } from '../api/libraryApi';
import { type Chapter, libraryErrors } from '../api/libraryContract';
import { bibliotecaPaths } from '../bibliotecaPaths';
import { type BlockKind, blockKindLabels, chapterStatusLabels, shortTime } from '../libraryText';
import { chapterSaveOf, type EditorBlock, editorBlockOf, newKey, takesEmphasis, writableKinds } from './editorBlocks';

/** Why a save failed, in pt-BR; `stale` gets its own action. */
function saveFailure(error: unknown): string {
  if (isContractError(error, 409, libraryErrors.stale)) {
    return 'stale';
  }
  if (isContractError(error, 409, libraryErrors.limitReached)) {
    return 'O texto chegou a um limite da Biblioteca: 2 milhões de caracteres, 300 capítulos ou 300 imagens.';
  }
  if (isContractError(error, 422, libraryErrors.imageUnusable)) {
    return 'Uma imagem do capítulo não pode ser usada. Remova o bloco de imagem e salve de novo.';
  }
  return 'Não foi possível salvar. Confira os blocos e tente de novo.';
}

/** Wraps the selection of a block's field in a mark, or puts the mark pair at the caret. */
function wrapSelection(field: HTMLTextAreaElement, mark: string): string {
  const { selectionStart: start, selectionEnd: end, value } = field;

  return `${value.slice(0, start)}${mark}${value.slice(start, end)}${mark}${value.slice(end)}`;
}

/** A small view of an image block's picture, read as its author may read it. */
function EditorImage({ imageId }: { readonly imageId: string | null }) {
  const { url, failed } = useImage(imageId);

  if (url === null) {
    return <span className="text-sm text-green-gray">{failed ? 'Imagem indisponível' : 'Carregando a imagem…'}</span>;
  }
  return <img src={url} alt="" className="max-h-40 w-auto self-start rounded-lg" />;
}

interface ChapterEditorProps {
  readonly textId: string;
  readonly chapter: Chapter;
  /** Reads the chapter again and opens it afresh, after a stale save. */
  readonly onReload: () => void;
  /** After the chapter is deleted. */
  readonly onDeleted: () => void;
}

/**
 * One chapter, written in the app (the canvas approved on 2026-12-28, «Professor»): its title
 * and its blocks, saved whole against its version (reading 6), and published on its own
 * (reading 5). Bold and italic are marks in the text, set by «Negrito» and «Itálico».
 */
export function ChapterEditor({ textId, chapter, onReload, onDeleted }: ChapterEditorProps) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState(chapter.title);
  const [blocks, setBlocks] = useState<EditorBlock[]>(() => chapter.blocks.map(editorBlockOf));
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [version, setVersion] = useState(chapter.version);
  const [status, setStatus] = useState(chapter.status);
  const [deleting, setDeleting] = useState(false);
  const [deletePending, setDeletePending] = useState(false);
  const [deleteError, setDeleteError] = useState<string | undefined>(undefined);
  const [imageSending, setImageSending] = useState(false);
  const [imageProblem, setImageProblem] = useState<string | null>(null);
  const imageInput = useRef<HTMLInputElement>(null);
  const fields = useRef(new Map<string, HTMLTextAreaElement>());
  const focusNext = useRef<string | null>(null);
  const problemId = useId();

  useEffect(() => {
    if (focusNext.current !== null) {
      fields.current.get(focusNext.current)?.focus();
      focusNext.current = null;
    }
  }, [blocks]);

  // A page closed with unsaved changes asks first.
  useEffect(() => {
    if (!dirty) {
      return undefined;
    }

    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };

    window.addEventListener('beforeunload', warn);
    return () => {
      window.removeEventListener('beforeunload', warn);
    };
  }, [dirty]);

  const edit = (next: EditorBlock[]) => {
    setBlocks(next);
    setDirty(true);
  };

  const update = (key: string, change: Partial<EditorBlock>) => {
    edit(blocks.map((block) => (block.key === key ? { ...block, ...change } : block)));
  };

  const move = (index: number, by: -1 | 1) => {
    const next = [...blocks];
    const [taken] = next.splice(index, 1);

    if (taken !== undefined) {
      next.splice(index + by, 0, taken);
      focusNext.current = taken.key;
      edit(next);
    }
  };

  const add = (kind: Exclude<BlockKind, 'image'>) => {
    const block: EditorBlock = { key: newKey(), id: null, kind, value: '', imageId: null };

    focusNext.current = block.key;
    edit([...blocks, block]);
  };

  /** Reading 7: a new image is sent for the library, reduced as the app's photos are, and saved with the chapter. */
  const addImage = async (file: File) => {
    setImageProblem(null);
    setImageSending(true);
    try {
      const reduced = await reduceImage(file, mediaLimits.reduceTo.library, mediaLimits.maxBytes.library);
      const sent = await uploadImage('library', reduced);
      const block: EditorBlock = { key: newKey(), id: null, kind: 'image', value: '', imageId: sent.id };

      focusNext.current = block.key;
      edit([...blocks, block]);
    } catch (error) {
      setImageProblem(error instanceof UnreadableImageError ? imageUnreadableMessage : mediaFailureMessage(error));
    } finally {
      setImageSending(false);
    }
  };

  const applied = (saved: Chapter) => {
    queryClient.setQueryData(libraryKeys.chapter(textId, saved.id), saved);
    refreshLibrary(queryClient);
    setVersion(saved.version);
    setStatus(saved.status);
  };

  const save = () => {
    const built = chapterSaveOf(title, version, blocks);

    setProblem(null);
    if (typeof built === 'string') {
      setProblem(built);
      return;
    }
    setSaving(true);
    libraryApi.saveChapter(textId, chapter.id, built).then(
      (saved) => {
        setSaving(false);
        // The saved blocks carry their ids now; the editor keeps its own keys and order.
        setBlocks((current) => current.map((block, index) => ({ ...block, id: saved.blocks[index]?.id ?? block.id })));
        setDirty(false);
        setSavedAt(saved.updatedAt);
        applied(saved);
      },
      (error: unknown) => {
        setSaving(false);
        setProblem(saveFailure(error));
      },
    );
  };

  const publish = () => {
    setProblem(null);
    libraryApi.setChapterStatus(textId, chapter.id, status === 'published' ? 'draft' : 'published').then(applied, () => {
      setProblem('Não foi possível mudar o estado do capítulo. Tente de novo.');
    });
  };

  const remove = () => {
    setDeletePending(true);
    libraryApi.deleteChapter(textId, chapter.id).then(
      () => {
        refreshLibrary(queryClient);
        onDeleted();
      },
      () => {
        setDeletePending(false);
        setDeleteError('Não foi possível excluir o capítulo. Tente de novo.');
      },
    );
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2.5">
        <StatusBadge tone={status === 'published' ? 'standard' : 'muted'}>{chapterStatusLabels[status]}</StatusBadge>
        <p role="status" className="text-sm text-green-gray">
          {saving ? 'Salvando…' : dirty ? 'Alterações não salvas' : savedAt !== null ? `Salvo às ${shortTime(savedAt)}` : ''}
        </p>
        <div className="ml-auto flex flex-wrap gap-2">
          <ButtonLink variant="secondary" to={bibliotecaPaths.read(textId, chapter.id)}>
            Ver como aluno
          </ButtonLink>
          <Button variant="secondary" unavailable={dirty} onClick={publish}>
            {status === 'published' ? 'Voltar a rascunho' : 'Publicar capítulo'}
          </Button>
          <Button unavailable={saving || !dirty} onClick={save}>
            Salvar
          </Button>
        </div>
      </div>
      {dirty && <p className="text-sm text-green-gray">Salve antes de publicar ou de sair desta página.</p>}
      {problem !== null && (
        <div id={problemId} role="alert" className="flex flex-wrap items-center gap-3">
          <p className={fieldErrorClasses()}>{problem === 'stale' ? 'Este capítulo mudou em outro lugar desde que você abriu.' : problem}</p>
          {problem === 'stale' && (
            <Button variant="secondary" onClick={onReload}>
              Recarregar o capítulo
            </Button>
          )}
        </div>
      )}
      <TextField
        label="Título do capítulo"
        name="chapterTitle"
        autoComplete="off"
        value={title}
        onChange={(event) => {
          setTitle(event.target.value);
          setDirty(true);
        }}
      />
      <ol aria-label="Blocos do capítulo" className="flex flex-col gap-3">
        {blocks.map((block, index) => {
          const name = `Bloco ${String(index + 1)}, ${blockKindLabels[block.kind]}`;

          return (
            <li key={block.key} className="flex flex-col gap-2 rounded-xl bg-plant-black/25 p-3">
              <div className="flex flex-wrap items-center gap-2">
                {block.kind === 'image' ? (
                  <span className="text-sm font-semibold">{blockKindLabels.image}</span>
                ) : (
                  <label className="flex items-center gap-2 text-sm font-semibold">
                    <span className="sr-only">{`Tipo do bloco ${String(index + 1)}`}</span>
                    <select
                      value={block.kind}
                      onChange={(event) => {
                        const kind = writableKinds.find((each) => each === event.target.value);

                        if (kind !== undefined) {
                          update(block.key, { kind });
                        }
                      }}
                      className={`min-h-11 rounded-lg px-2 ${fieldFillClasses}`}
                    >
                      {writableKinds.map((kind) => (
                        <option key={kind} value={kind}>
                          {blockKindLabels[kind]}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {takesEmphasis(block.kind) && (
                  <>
                    <MarkButton label="Negrito" mark="**" field={() => fields.current.get(block.key)} onWrap={(value) => { update(block.key, { value }); }}>
                      B
                    </MarkButton>
                    <MarkButton label="Itálico" mark="*" field={() => fields.current.get(block.key)} onWrap={(value) => { update(block.key, { value }); }}>
                      I
                    </MarkButton>
                  </>
                )}
                <div className="ml-auto flex gap-1">
                  <SmallButton label={`Subir o bloco ${String(index + 1)}`} disabled={index === 0} onClick={() => { move(index, -1); }}>
                    ↑
                  </SmallButton>
                  <SmallButton label={`Descer o bloco ${String(index + 1)}`} disabled={index === blocks.length - 1} onClick={() => { move(index, 1); }}>
                    ↓
                  </SmallButton>
                  <SmallButton label={`Remover o bloco ${String(index + 1)}`} onClick={() => { edit(blocks.filter((each) => each.key !== block.key)); }}>
                    ✕
                  </SmallButton>
                </div>
              </div>
              {block.kind === 'image' && <EditorImage imageId={block.imageId} />}
              <textarea
                ref={(element) => {
                  if (element === null) {
                    fields.current.delete(block.key);
                  } else {
                    fields.current.set(block.key, element);
                  }
                }}
                aria-label={block.kind === 'image' ? `${name}: legenda` : name}
                value={block.value}
                rows={block.kind === 'heading2' || block.kind === 'heading3' || block.kind === 'image' ? 1 : 4}
                placeholder={block.kind === 'list' || block.kind === 'orderedList' ? 'Um item por linha' : block.kind === 'image' ? 'Legenda (opcional)' : ''}
                onChange={(event) => {
                  update(block.key, { value: event.target.value });
                }}
                className={`w-full rounded-lg px-3 py-2 ${fieldFillClasses} ${block.kind === 'heading2' ? 'text-lg font-bold' : block.kind === 'heading3' ? 'font-bold' : ''}`}
              />
            </li>
          );
        })}
      </ol>
      {blocks.length === 0 && <p className="text-green-gray">Este capítulo ainda não tem texto. Comece com um parágrafo.</p>}
      <div role="group" aria-label="Adicionar bloco" className="flex flex-wrap gap-2">
        {writableKinds.map((kind) => (
          <Button
            key={kind}
            variant="secondary"
            onClick={() => {
              add(kind);
            }}
          >
            {`+ ${blockKindLabels[kind]}`}
          </Button>
        ))}
        <Button
          variant="secondary"
          unavailable={imageSending}
          onClick={() => {
            imageInput.current?.click();
          }}
        >
          {imageSending ? 'Enviando a imagem…' : `+ ${blockKindLabels.image}`}
        </Button>
        <input
          ref={imageInput}
          type="file"
          accept={imageAccept}
          tabIndex={-1}
          aria-hidden="true"
          className="sr-only"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file !== undefined) {
              void addImage(file);
            }
          }}
        />
      </div>
      {imageProblem !== null && (
        <p role="alert" className={fieldErrorClasses()}>
          {imageProblem}
        </p>
      )}
      <p className="text-sm text-green-gray">
        Use **dois asteriscos** para negrito e *um* para itálico, ou os botões B e I. Uma imagem entra sem os dados de local e de aparelho, como as fotos do resto do app.
      </p>
      <div>
        <Button
          variant="danger"
          onClick={() => {
            setDeleting(true);
          }}
        >
          Excluir capítulo
        </Button>
      </div>
      {deleting && (
        <ConfirmDialog
          title="Excluir este capítulo?"
          message="O capítulo e todos os seus blocos são apagados para sempre, e quem parou nele volta ao começo do texto."
          confirmLabel="Excluir"
          tone="danger"
          pendingLabel="Excluindo…"
          pending={deletePending}
          error={deleteError}
          onConfirm={remove}
          onCancel={() => {
            setDeleting(false);
            setDeleteError(undefined);
          }}
        />
      )}
    </div>
  );
}

function SmallButton({
  label,
  disabled = false,
  onClick,
  children,
}: {
  readonly label: string;
  readonly disabled?: boolean;
  readonly onClick: () => void;
  readonly children: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="flex size-11 cursor-pointer items-center justify-center rounded-lg bg-off-white/10 font-semibold hover:bg-off-white/20 disabled:cursor-default disabled:opacity-40"
    >
      <span aria-hidden="true">{children}</span>
    </button>
  );
}

function MarkButton({
  label,
  mark,
  field,
  onWrap,
  children,
}: {
  readonly label: string;
  readonly mark: string;
  readonly field: () => HTMLTextAreaElement | undefined;
  readonly onWrap: (value: string) => void;
  readonly children: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      // Keeps the selection in the field, which a click would otherwise take away.
      onMouseDown={(event) => {
        event.preventDefault();
      }}
      onClick={() => {
        const element = field();

        if (element !== undefined) {
          onWrap(wrapSelection(element, mark));
          element.focus();
        }
      }}
      className={`flex size-11 cursor-pointer items-center justify-center rounded-lg bg-off-white/10 hover:bg-off-white/20 ${mark === '**' ? 'font-bold' : 'italic'}`}
    >
      <span aria-hidden="true">{children}</span>
    </button>
  );
}
