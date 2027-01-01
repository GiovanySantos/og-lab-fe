import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type KeyboardEvent, type RefObject, useEffect, useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useNavigate } from 'react-router';

import { Button } from '../../components/Button';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { fieldFillClasses } from '../../components/fieldErrorClasses';
import { FormDialog } from '../../components/FormDialog';
import { IconButton } from '../../components/IconButton';
import { TextField } from '../../components/TextField';
import { useToast } from '../../components/toastContext';
import { reportFirstInvalid, useFieldAlert } from '../../components/useFieldAlert';
import { DiaryIcon } from '../diarios/diaryIcons';
import { communityApi, communityKeys, refreshManaged } from './api/communityApi';
import {
  communityFailureMessage,
  communityFailureTexts,
  isCommunityRefusal,
  type ManagedTab,
  slugOf,
  type TabGroup,
} from './api/communityContract';
import { comunidadePath, tabPath } from './comunidadePaths';
import { FieldNeedMark } from '../../components/FieldNeed';

/*
 * The admins' management of Comunidade's tabs (contract, readings chosen 12 and 13; the canvas
 * «Comunidade: criar e apagar abas», approved by the owner on 2026-12-27): «Nova aba» in the
 * list, and on each tab «Arquivar aba» (or «Desarquivar») and «Apagar de vez».
 */

const failureMessages: readonly string[] = Object.values(communityFailureTexts);

const nameMax = 40;
const descriptionMax = 300;
const groupNameMax = 60;
/** The select's value for «Novo grupo…»: no group id has a `:`. */
const newGroup = ':novo';

const nameMissing = 'Escreva o nome da aba, com pelo menos uma letra.';
const groupNameMissing = 'Escreva o nome do grupo novo, com pelo menos uma letra.';
const descriptionBreak = 'A descrição fica em uma linha só.';
const nameMessages = [nameMissing, communityFailureTexts.nameTaken];
const groupNameMessages = [groupNameMissing, communityFailureTexts.groupTaken];

const lettersOf = (value: string) => slugOf(value.normalize('NFC').trim());

/** The pt-BR count with its article and noun: «a única mensagem», «as 1.240 mensagens». */
function counted(count: number, one: string, many: string): string {
  return count === 1 ? `a única ${one}` : `as ${count.toLocaleString('pt-BR')} ${many}`;
}

/** The sentence's first letter in upper case. */
const sentence = (text: string) => `${text.charAt(0).toUpperCase()}${text.slice(1)}`;

interface NewTabDialogProps {
  readonly groups: readonly TabGroup[];
  readonly onClose: () => void;
  readonly returnFocusRef?: RefObject<HTMLElement | null>;
}

/**
 * «Nova aba»: «Nome» (up to 40 characters, its address shown as it is typed), «Descrição»
 * (optional, up to 300) and «Grupo», an existing one or «Novo grupo…» with «Nome do grupo
 * novo». Once created, the toast says so and the new tab opens.
 */
export function NewTabDialog({ groups, onClose, returnFocusRef }: NewTabDialogProps) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const showToast = useToast();
  const groupFieldId = useId();
  const nameRef = useRef<HTMLInputElement>(null);
  const descriptionRef = useRef<HTMLInputElement>(null);
  const groupNameRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState('');
  const [group, setGroup] = useState(groups[0]?.id ?? newGroup);
  const [errors, setErrors] = useState<{ readonly name?: string | undefined; readonly description?: string | undefined; readonly groupName?: string | undefined }>({});
  const fieldAlert = useFieldAlert();
  const slug = lettersOf(name);

  const create = useMutation({
    mutationFn: communityApi.createTab,
    onSuccess: (created) => {
      refreshManaged(queryClient);
      onClose();
      showToast(`Aba ${created.name} criada.`);
      void navigate(tabPath(created.id));
    },
    onError: (error) => {
      if (isCommunityRefusal(error, 'nameTaken')) {
        setErrors({ name: communityFailureTexts.nameTaken });
        nameRef.current?.focus();
      } else if (isCommunityRefusal(error, 'groupTaken')) {
        setErrors({ groupName: communityFailureTexts.groupTaken });
        groupNameRef.current?.focus();
      }
    },
  });
  const fieldRefusal = isCommunityRefusal(create.error, 'nameTaken') || isCommunityRefusal(create.error, 'groupTaken');

  return (
    <FormDialog
      title="Nova aba"
      submitLabel="Criar aba"
      pendingLabel="Criando…"
      pending={create.isPending}
      error={create.isError && !fieldRefusal ? communityFailureMessage(create.error) : undefined}
      errorMessages={failureMessages}
      fieldAlert={fieldAlert.text}
      initialFocusRef={nameRef}
      returnFocusRef={returnFocusRef}
      size="md"
      onCancel={onClose}
      onSubmit={(form) => {
        const text = (key: string) => {
          const value = form.get(key);
          return typeof value === 'string' ? value.normalize('NFC').trim() : '';
        };
        const description = text('description');
        const groupName = text('groupName');
        const found = {
          name: lettersOf(text('name')) === '' ? nameMissing : undefined,
          description: /[\n\r]/u.test(description) ? descriptionBreak : undefined,
          groupName: group === newGroup && lettersOf(groupName) === '' ? groupNameMissing : undefined,
        };

        create.reset();
        flushSync(() => {
          setErrors(found);
          fieldAlert.clear();
        });
        if (
          !reportFirstInvalid(
            [
              { input: nameRef.current, error: found.name },
              { input: descriptionRef.current, error: found.description },
              { input: groupNameRef.current, error: found.groupName },
            ],
            fieldAlert.announceLater,
          )
        ) {
          create.mutate({
            name: text('name'),
            description,
            place: group === newGroup ? { groupName } : { groupId: group },
          });
        }
      }}
    >
      <div className="mt-4 flex flex-col gap-4">
        <TextField need="required"
          ref={nameRef}
          label="Nome"
          name="name"
          maxLength={nameMax}
          autoComplete="off"
          value={name}
          onChange={(event) => {
            setName(event.target.value);
          }}
          hint={`Até 40 caracteres. O endereço da aba vem do nome: ${slug === '' ? '…' : slug}.`}
          error={errors.name}
          errorMessages={nameMessages}
        />
        <TextField need="optional"
          ref={descriptionRef}
          label="Descrição"
          name="description"
          maxLength={descriptionMax}
          autoComplete="off"
          hint="Aparece abaixo do nome. Até 300 caracteres."
          error={errors.description}
        />
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-baseline gap-x-1.5">
            <label htmlFor={groupFieldId} className="font-semibold">
              Grupo
            </label>
            <FieldNeedMark need="required" />
          </div>
          <select
            id={groupFieldId}
            name="group"
            value={group}
            onChange={(event) => {
              setGroup(event.target.value);
            }}
            className={`min-h-11.5 w-full min-w-0 rounded-lg px-4 ${fieldFillClasses}`}
          >
            {groups.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
            <option value={newGroup}>Novo grupo…</option>
          </select>
        </div>
        {group === newGroup && (
          <TextField need="required"
            ref={groupNameRef}
            label="Nome do grupo novo"
            name="groupName"
            maxLength={groupNameMax}
            autoComplete="off"
            error={errors.groupName}
            errorMessages={groupNameMessages}
          />
        )}
        <p className="text-sm text-green-gray">
          A aba entra no fim do grupo. Quem já vê a Comunidade passa a ver e escrever nela. Para fechar a aba a um grupo de pessoas, use «Gestão» › «Acesso».
        </p>
      </div>
    </FormDialog>
  );
}

interface TabDialogProps {
  readonly tab: ManagedTab;
  readonly onClose: () => void;
  readonly returnFocusRef?: RefObject<HTMLElement | null>;
}

/** «Arquivar a aba …?»: the tab leaves the members' Comunidade and stays, whole, for the admins. */
export function ArchiveTabDialog({ tab, onClose, returnFocusRef }: TabDialogProps) {
  const queryClient = useQueryClient();
  const showToast = useToast();
  const archive = useMutation({
    mutationFn: () => communityApi.setArchived(tab.id, true),
    onSuccess: () => {
      refreshManaged(queryClient);
      onClose();
      showToast(`Aba ${tab.name} arquivada.`);
    },
  });

  return (
    <ConfirmDialog
      title={`Arquivar a aba ${tab.name}?`}
      message="A aba sai da Comunidade para todos os membros e fica visível só para admins, sem receber mensagens novas. Ela também sai dos «Feeds fixados» de quem a fixou."
      confirmLabel="Arquivar aba"
      pendingLabel="Arquivando…"
      pending={archive.isPending}
      error={archive.isError ? communityFailureMessage(archive.error) : undefined}
      errorMessages={failureMessages}
      onConfirm={() => {
        archive.mutate();
      }}
      onCancel={onClose}
      returnFocusRef={returnFocusRef}
    >
      <p className="mt-3">
        <strong>Nada é apagado.</strong> Ao desarquivar, a aba volta com todas as mensagens e fotos, no mesmo lugar.
      </p>
    </ConfirmDialog>
  );
}

/**
 * «Apagar de vez a aba …?»: the counts of what goes, that nothing is left, not even in the audit,
 * and «Arquivar» for only taking the tab down. The tab's name, typed, confirms.
 */
export function DeleteTabDialog({ tab, onClose, returnFocusRef }: TabDialogProps) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const showToast = useToast();
  const confirmRef = useRef<HTMLInputElement>(null);
  const [typed, setTyped] = useState('');
  const [error, setError] = useState<string | undefined>(undefined);
  const fieldAlert = useFieldAlert();
  const mismatch = `Digite ${tab.name} para confirmar.`;

  // The counts read again as the dialog opens: messages sent since the list came are counted too.
  useEffect(() => {
    void queryClient.invalidateQueries({ queryKey: communityKeys.managed });
  }, [queryClient]);

  const remove = useMutation({
    mutationFn: () => communityApi.deleteTab(tab.id),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: communityKeys.tab(tab.id) });
      queryClient.removeQueries({ queryKey: communityKeys.messages(tab.id) });
      refreshManaged(queryClient);
      onClose();
      showToast(`Aba ${tab.name} apagada de vez.`);
      void navigate(comunidadePath, { replace: true });
    },
  });

  return (
    <ConfirmDialog
      title={`Apagar de vez a aba ${tab.name}?`}
      message={`${sentence(counted(tab.messageCount, 'mensagem', 'mensagens'))}, ${counted(tab.imageCount, 'foto', 'fotos')} e tudo o que se refere a esta aba (leituras, fixados no Início, denúncias, regras de acesso) serão apagados sem deixar rastro, nem na auditoria.`}
      confirmLabel="Apagar de vez"
      pendingLabel="Apagando…"
      tone="danger"
      size="md"
      pending={remove.isPending}
      error={remove.isError ? communityFailureMessage(remove.error) : undefined}
      errorMessages={failureMessages}
      onConfirm={() => {
        const refused = typed.normalize('NFC').trim() === tab.name ? undefined : mismatch;

        flushSync(() => {
          setError(refused);
          fieldAlert.clear();
        });
        if (!reportFirstInvalid([{ input: confirmRef.current, error: refused }], fieldAlert.announceLater)) {
          remove.mutate();
        }
      }}
      onCancel={onClose}
      returnFocusRef={returnFocusRef}
    >
      <p className="mt-3">Para só tirar a aba do ar, use «Arquivar».</p>
      <p className="mt-3 font-semibold">Isso não pode ser desfeito.</p>
      <TextField need="required"
        ref={confirmRef}
        className="mt-4"
        label={`Digite ${tab.name} para confirmar`}
        name="confirm"
        autoComplete="off"
        value={typed}
        onChange={(event) => {
          setTyped(event.target.value);
        }}
        error={error}
        errorMessages={[mismatch]}
      />
      <p role="alert" className="sr-only">
        {fieldAlert.text}
      </p>
    </ConfirmDialog>
  );
}

interface TabMenuProps {
  readonly tab: ManagedTab;
  readonly onArchive: () => void;
  readonly onUnarchive: () => void;
  readonly onDelete: () => void;
  readonly buttonRef: RefObject<HTMLButtonElement | null>;
}

/**
 * The tab's «⋯» (WAI-ARIA APG menu button): «Arquivar aba» or «Desarquivar», then «Apagar de
 * vez», and «Só admins veem estas opções.». It opens over the feed, under the button; ↓ and ↑
 * move and wrap, Escape closes it and focus returns to the button, Tab closes it.
 */
export function TabMenu({ tab, onArchive, onUnarchive, onDelete, buttonRef }: TabMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const noteId = useId();
  const items = [
    tab.archived ? { id: 'archive', label: 'Desarquivar', run: onUnarchive } : { id: 'archive', label: 'Arquivar aba', run: onArchive },
    { id: 'delete', label: 'Apagar de vez', run: onDelete },
  ];

  const menuItems = (): HTMLElement[] => [...(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];

  useEffect(() => {
    if (!open) {
      return undefined;
    }
    menuItems()[0]?.focus();
    const clickOutside = (event: MouseEvent) => {
      if (!(event.target instanceof Node && rootRef.current?.contains(event.target) === true)) {
        setOpen(false);
      }
    };
    document.addEventListener('click', clickOutside, true);
    return () => {
      document.removeEventListener('click', clickOutside, true);
    };
  }, [open]);

  const close = () => {
    setOpen(false);
    buttonRef.current?.focus();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const found = menuItems();
    const current = found.findIndex((item) => item === document.activeElement);

    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close();
    } else if (event.key === 'Tab') {
      setOpen(false);
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      found[(current + step + found.length) % found.length]?.focus();
    }
  };

  return (
    <div ref={rootRef} className="relative flex-none">
      <IconButton
        ref={buttonRef}
        label="Gerenciar aba"
        icon={<DiaryIcon name="more" />}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => {
          setOpen((value) => !value);
        }}
      />
      {open && (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-label={`Gerenciar a aba ${tab.name}`}
          aria-describedby={noteId}
          onKeyDown={handleKeyDown}
          className="absolute top-full right-0 z-20 mt-2 flex w-60 flex-col gap-2 rounded-[1.375rem] bg-plant-black p-3 shadow-lg forced-colors:border-2"
        >
          {items.map((item) => (
            <Button
              key={item.id}
              variant={item.id === 'delete' ? 'danger' : 'secondary'}
              role="menuitem"
              tabIndex={-1}
              onClick={() => {
                close();
                item.run();
              }}
            >
              {item.label}
            </Button>
          ))}
          <p id={noteId} className="px-1 text-[0.8125rem] text-green-gray">
            Só admins veem estas opções.
          </p>
        </div>
      )}
    </div>
  );
}
