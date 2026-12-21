import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type KeyboardEvent, useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import { Button } from '../../components/Button';
import { CheckboxField } from '../../components/CheckboxField';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { fieldErrorClasses, fieldFillClasses } from '../../components/fieldErrorClasses';
import { FormDialog } from '../../components/FormDialog';
import { ReservedMessage } from '../../components/ReservedMessage';
import { TextField } from '../../components/TextField';
import { useToast } from '../../components/toastContext';
import { reportFirstInvalid, useFieldAlert } from '../../components/useFieldAlert';
import { type DiaryDraft, diariesApi, diaryKeys, dropDiary, publicDiaryUrl, storeDiary } from './api/diariesApi';
import {
  type Diary,
  cleanText,
  diaryFailureMessage,
  diaryFailureMessages,
  diaryTitleError,
  diaryTitleMessages,
  isDiaryRefusal,
  newStrainError,
  strainMessages,
  strainsError,
} from './api/diariesContract';
import { DiaryIcon } from './diaryIcons';

const visibilityHint = 'Desmarcado, só membros leem. Marcado, qualquer pessoa com o link lê, sem entrar, e vê só o seu @apelido.';

interface DiaryFormProps {
  readonly title: string;
  readonly submitLabel: string;
  readonly pendingLabel: string;
  readonly initial: DiaryDraft;
  readonly pending: boolean;
  readonly error: string | undefined;
  readonly onSave: (draft: DiaryDraft) => void;
  readonly onCancel: () => void;
  /** Settings only: the diary whose public link and «Apagar diário» the form shows. */
  readonly settingsOf?: { readonly id: string; readonly onDelete: () => void } | undefined;
  /** A new value puts `initial` back in the fields, in the same open dialog (a stale save). */
  readonly version?: number;
}

/**
 * The form of «Novo diário» and «Configurações do diário» (docs/specs/diaries.md): the name, the
 * strains as chips (at least one, at most ten), «Público por link» and, in the settings, the
 * public link with «Copiar link» and «Apagar diário». Every message keeps its room, and so does
 * the public link while the diary is for members only, so nothing in the dialog moves.
 */
function DiaryForm({
  title,
  submitLabel,
  pendingLabel,
  initial,
  pending,
  error,
  onSave,
  onCancel,
  settingsOf,
  version = 0,
}: DiaryFormProps) {
  const titleRef = useRef<HTMLInputElement>(null);
  const strainRef = useRef<HTMLInputElement>(null);
  const strainErrorId = useId();
  const strainFieldId = useId();
  const showToast = useToast();
  const fieldAlert = useFieldAlert();
  const [strains, setStrains] = useState<readonly string[]>(initial.strains);
  const [candidate, setCandidate] = useState('');
  const [isPublic, setIsPublic] = useState(initial.visibility === 'public');
  const [errors, setErrors] = useState<{ readonly title?: string | undefined; readonly strains?: string | undefined }>({});
  const [shownVersion, setShownVersion] = useState(version);

  // Reloaded after a stale save: the fields take the fresh values; the dialog stays as it is.
  if (shownVersion !== version) {
    setShownVersion(version);
    setStrains(initial.strains);
    setCandidate('');
    setIsPublic(initial.visibility === 'public');
    setErrors({});
  }

  const addStrain = (): readonly string[] | string => {
    const refused = newStrainError(candidate, strains);

    if (refused !== undefined) {
      return refused;
    }
    const next = [...strains, cleanText(candidate)];
    setStrains(next);
    setCandidate('');
    return next;
  };

  const handleAdd = () => {
    const added = addStrain();
    setErrors((current) => ({ ...current, strains: typeof added === 'string' ? added : undefined }));
    strainRef.current?.focus();
  };

  const handleStrainKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      handleAdd();
    }
  };

  const handleSubmit = (form: FormData) => {
    const value = form.get('title');
    const name = typeof value === 'string' ? value : '';
    // A strain typed but not added yet joins the list on save.
    const added = candidate.trim() === '' ? strains : addStrain();
    const next = {
      title: diaryTitleError(name),
      strains: typeof added === 'string' ? added : strainsError(added),
    };

    flushSync(() => {
      setErrors(next);
      fieldAlert.clear();
    });

    const failed = reportFirstInvalid(
      [
        { input: titleRef.current, error: next.title },
        { input: strainRef.current, error: next.strains, label: 'Genéticas' },
      ],
      fieldAlert.announceLater,
    );

    if (!failed && typeof added !== 'string') {
      onSave({ title: cleanText(name), strains: added, visibility: isPublic ? 'public' : 'members' });
    }
  };

  const link = settingsOf === undefined ? '' : publicDiaryUrl(settingsOf.id);

  return (
    <FormDialog
      title={title}
      submitLabel={submitLabel}
      pendingLabel={pendingLabel}
      pending={pending}
      error={error}
      errorMessages={diaryFailureMessages}
      fieldAlert={fieldAlert.text}
      initialFocusRef={titleRef}
      onCancel={onCancel}
      onSubmit={handleSubmit}
    >
      <TextField
        key={version}
        ref={titleRef}
        label="Nome do diário"
        name="title"
        defaultValue={initial.title}
        autoComplete="off"
        error={errors.title}
        errorMessages={diaryTitleMessages}
      />
      <fieldset className="flex min-w-0 flex-col gap-2">
        <legend className="mb-2 font-semibold">Genéticas</legend>
        {strains.length > 0 && (
          <ul aria-label="Genéticas do diário" className="flex flex-wrap gap-1.5">
            {strains.map((strain) => (
              <li
                key={strain}
                className="inline-flex min-h-11 max-w-full items-center gap-1 rounded-[1.375rem] border border-transparent bg-plant-black/45 py-1 pr-1 pl-4"
              >
                <span className="wrap-anywhere">{strain}</span>
                <button
                  type="button"
                  aria-label={`Remover ${strain}`}
                  onClick={() => {
                    setStrains(strains.filter((item) => item !== strain));
                    strainRef.current?.focus();
                  }}
                  className="flex size-9 flex-none cursor-pointer items-center justify-center rounded-full hover:bg-off-white/12"
                >
                  <span aria-hidden="true" className="text-xl leading-none">
                    ×
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor={strainFieldId} className="sr-only">
            Adicionar genética
          </label>
          <input
            ref={strainRef}
            id={strainFieldId}
            value={candidate}
            placeholder="Adicionar genética"
            autoComplete="off"
            aria-invalid={errors.strains === undefined ? undefined : true}
            aria-describedby={`${strainErrorId}-dica ${strainErrorId}`}
            onChange={(event) => {
              setCandidate(event.currentTarget.value);
            }}
            onKeyDown={handleStrainKey}
            className={`min-h-11 min-w-0 flex-[1_1_12rem] rounded-[1.375rem] px-4 ${fieldFillClasses}`}
          />
          <Button variant="secondary" onClick={handleAdd}>
            Adicionar
          </Button>
        </div>
        <p id={`${strainErrorId}-dica`} className="text-sm text-green-gray">
          Pelo menos uma, até dez.
        </p>
        <ReservedMessage id={strainErrorId} messages={strainMessages} message={errors.strains} messageClassName={fieldErrorClasses()} />
      </fieldset>
      <CheckboxField
        label="Público por link"
        name="public"
        checked={isPublic}
        onChange={(event) => {
          setIsPublic(event.currentTarget.checked);
        }}
        hint={visibilityHint}
      />
      {settingsOf !== undefined && (
        <>
          <div aria-hidden={!isPublic} className={`flex flex-col gap-2 ${isPublic ? '' : 'invisible'}`}>
            <p className="rounded-[1.375rem] bg-plant-black/45 px-4 py-2.5 text-sm wrap-anywhere">{link}</p>
            <Button
              variant="secondary"
              tabIndex={isPublic ? undefined : -1}
              className="gap-2 self-start"
              onClick={() => {
                const copy = 'clipboard' in navigator ? navigator.clipboard.writeText(link) : Promise.reject(new Error('No clipboard'));
                copy.then(
                  () => {
                    showToast('Link copiado.');
                  },
                  () => {
                    showToast('Não foi possível copiar. Selecione o link e copie.');
                  },
                );
              }}
            >
              <DiaryIcon name="link" />
              Copiar link
            </Button>
          </div>
          <Button variant="danger" className="gap-2 self-start" onClick={settingsOf.onDelete}>
            <DiaryIcon name="trash" />
            Apagar diário
          </Button>
        </>
      )}
    </FormDialog>
  );
}

/** «Novo diário»: opens the new diary once created. */
export function NewDiaryDialog({ onClose, onCreated }: { readonly onClose: () => void; readonly onCreated: (diary: Diary) => void }) {
  const queryClient = useQueryClient();
  const showToast = useToast();

  const create = useMutation({
    mutationFn: (draft: DiaryDraft) => diariesApi.create(draft),
    onSuccess: (created) => {
      queryClient.setQueryData(diaryKeys.diary(created.id), created);
      void queryClient.invalidateQueries({ queryKey: diaryKeys.lists });
      onCreated(created);
      showToast('Diário criado.');
    },
  });

  return (
    <DiaryForm
      title="Novo diário"
      submitLabel="Criar diário"
      pendingLabel="Criando…"
      initial={{ title: '', strains: [], visibility: 'members' }}
      pending={create.isPending}
      error={create.isError ? diaryFailureMessage(create.error) : undefined}
      onSave={(draft) => {
        create.mutate(draft);
      }}
      onCancel={onClose}
    />
  );
}

/**
 * «Configurações do diário», the owner's: a save sends the whole set with the `updatedAt` it
 * read, and a stale one (another tab saved since) reads the diary again and shows it, with a
 * message, so nothing is overwritten unseen.
 */
export function SettingsDialog({
  diary,
  onClose,
  onDeleted,
}: {
  readonly diary: Diary;
  readonly onClose: () => void;
  readonly onDeleted: () => void;
}) {
  const queryClient = useQueryClient();
  const showToast = useToast();
  const [base, setBase] = useState(diary);
  const [version, setVersion] = useState(0);
  const [deleting, setDeleting] = useState(false);

  const save = useMutation({
    mutationFn: (draft: DiaryDraft) => diariesApi.update(base.id, draft, base.updatedAt),
    onSuccess: (updated) => {
      storeDiary(queryClient, updated);
      void queryClient.invalidateQueries({ queryKey: diaryKeys.lists });
      void queryClient.invalidateQueries({ queryKey: diaryKeys.pinned });
      onClose();
      showToast('Configurações salvas.');
    },
    onError: async (error) => {
      if (isDiaryRefusal(error, 'stale')) {
        const fresh = await queryClient.query({
          queryKey: diaryKeys.diary(base.id),
          queryFn: ({ signal }) => diariesApi.read(base.id, signal),
          staleTime: 0,
        });
        storeDiary(queryClient, fresh);
        setBase(fresh);
        setVersion((current) => current + 1);
      }
    },
  });

  return (
    <>
      <DiaryForm
        version={version}
        title="Configurações do diário"
        submitLabel="Salvar"
        pendingLabel="Salvando…"
        initial={{ title: base.title, strains: base.strains, visibility: base.visibility }}
        pending={save.isPending}
        error={save.isError ? diaryFailureMessage(save.error) : undefined}
        onSave={(draft) => {
          save.mutate(draft);
        }}
        onCancel={onClose}
        settingsOf={{
          id: base.id,
          onDelete: () => {
            setDeleting(true);
          },
        }}
      />
      {deleting && (
        <DeleteDiaryDialog
          diary={base}
          onCancel={() => {
            setDeleting(false);
          }}
          onDeleted={onDeleted}
        />
      )}
    </>
  );
}

/** «Apagar o diário…?»: the owner's, from the settings, or an admin's, from the diary itself. */
export function DeleteDiaryDialog({
  diary,
  onCancel,
  onDeleted,
}: {
  readonly diary: Diary;
  readonly onCancel: () => void;
  readonly onDeleted: () => void;
}) {
  const queryClient = useQueryClient();
  const showToast = useToast();

  const remove = useMutation({
    mutationFn: () => diariesApi.remove(diary.id),
    onSuccess: () => {
      dropDiary(queryClient, diary.id);
      void queryClient.invalidateQueries({ queryKey: diaryKeys.lists });
      void queryClient.invalidateQueries({ queryKey: diaryKeys.pinned });
      onDeleted();
      showToast('Diário apagado.');
    },
  });

  return (
    <ConfirmDialog
      title={`Apagar o diário "${diary.title}"?`}
      message="O diário e todas as mensagens dele somem de vez. Não dá para desfazer."
      confirmLabel="Apagar diário"
      pendingLabel="Apagando…"
      tone="danger"
      pending={remove.isPending}
      error={remove.isError ? diaryFailureMessage(remove.error) : undefined}
      errorMessages={diaryFailureMessages}
      onConfirm={() => {
        remove.mutate();
      }}
      onCancel={onCancel}
    />
  );
}
