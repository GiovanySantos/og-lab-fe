import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type RefObject, useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useNavigate } from 'react-router';

import { ConfirmDialog } from '../../components/ConfirmDialog';
import { fieldFillClasses } from '../../components/fieldErrorClasses';
import { FormDialog } from '../../components/FormDialog';
import { TextField } from '../../components/TextField';
import { useToast } from '../../components/toastContext';
import { reportFirstInvalid, useFieldAlert } from '../../components/useFieldAlert';
import { refreshChannels, voiceApi, voiceKeys } from './api/voiceApi';
import { capacityRange, type ChannelGroup, channelSlugOf, isVoiceRefusal, voiceFailureTexts } from './api/voiceContract';
import { canaisPath, channelPath } from './canaisPaths';
import { manageFailureMessage, manageFailureTexts } from './manageText';
import { FieldNeedMark } from '../../components/FieldNeed';

/*
 * The moderators' management of «Canais» (contract, readings chosen 10; the canvas «Canais de voz
 * e cotas na Saúde», section «Moderadores: criar e excluir canais», approved by the owner on
 * 2026-12-28): «Novo canal» above the list and, on each channel, «Excluir canal».
 */

const nameMax = 40;
const descriptionMax = 300;
const groupNameMax = 60;
/** The select's value for «Novo grupo…»: no group id has a `:`. */
const newGroup = ':novo';

const nameMissing = 'Escreva o nome do canal, com pelo menos uma letra.';
const groupNameMissing = 'Escreva o nome do grupo novo, com pelo menos uma letra.';
const descriptionBreak = 'A descrição fica em uma linha só.';
const capacityOff = `Escreva um número de ${String(capacityRange.min)} a ${String(capacityRange.max)}.`;
const failureMessages: readonly string[] = Object.values(manageFailureTexts);
const nameMessages = [nameMissing, voiceFailureTexts.channelTaken];
const groupNameMessages = [groupNameMissing, voiceFailureTexts.groupTaken];

const lettersOf = (value: string) => channelSlugOf(value.normalize('NFC').trim());

interface NewChannelDialogProps {
  readonly groups: readonly ChannelGroup[];
  readonly onClose: () => void;
  readonly returnFocusRef?: RefObject<HTMLElement | null>;
}

/**
 * «Novo canal»: «Nome» (up to 40 characters, its address shown as it is typed), «Descrição»
 * (optional, up to 300), «Grupo», an existing one or «Novo grupo…» with «Nome do grupo novo»,
 * and «Limite de pessoas» (2 to 50, 50 at first). Once created, the toast says so and the new
 * channel opens.
 */
export function NewChannelDialog({ groups, onClose, returnFocusRef }: NewChannelDialogProps) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const showToast = useToast();
  const groupFieldId = useId();
  const nameRef = useRef<HTMLInputElement>(null);
  const descriptionRef = useRef<HTMLInputElement>(null);
  const groupNameRef = useRef<HTMLInputElement>(null);
  const capacityRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState('');
  const [group, setGroup] = useState(groups[0]?.id ?? newGroup);
  const [errors, setErrors] = useState<{
    readonly name?: string | undefined;
    readonly description?: string | undefined;
    readonly groupName?: string | undefined;
    readonly capacity?: string | undefined;
  }>({});
  const fieldAlert = useFieldAlert();
  const slug = lettersOf(name);

  const create = useMutation({
    mutationFn: voiceApi.createChannel,
    onSuccess: (created) => {
      refreshChannels(queryClient);
      onClose();
      showToast(`Canal ${created.name} criado.`);
      void navigate(channelPath(created.id));
    },
    onError: (error) => {
      if (isVoiceRefusal(error, 'channelTaken')) {
        setErrors({ name: voiceFailureTexts.channelTaken });
        nameRef.current?.focus();
      } else if (isVoiceRefusal(error, 'groupTaken')) {
        setErrors({ groupName: voiceFailureTexts.groupTaken });
        groupNameRef.current?.focus();
      } else if (isVoiceRefusal(error, 'notFound')) {
        refreshChannels(queryClient);
      }
    },
  });
  const fieldRefusal = isVoiceRefusal(create.error, 'channelTaken') || isVoiceRefusal(create.error, 'groupTaken');

  return (
    <FormDialog
      title="Novo canal"
      submitLabel="Criar canal"
      pendingLabel="Criando…"
      pending={create.isPending}
      error={create.isError && !fieldRefusal ? manageFailureMessage(create.error) : undefined}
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
        const capacity = Number(text('capacity'));
        const found = {
          name: lettersOf(text('name')) === '' ? nameMissing : undefined,
          description: /[\n\r]/u.test(description) ? descriptionBreak : undefined,
          groupName: group === newGroup && lettersOf(groupName) === '' ? groupNameMissing : undefined,
          capacity: Number.isInteger(capacity) && capacity >= capacityRange.min && capacity <= capacityRange.max ? undefined : capacityOff,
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
              { input: capacityRef.current, error: found.capacity },
            ],
            fieldAlert.announceLater,
          )
        ) {
          create.mutate({
            name: text('name'),
            description,
            capacity,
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
          hint={`Até 40 caracteres. Endereço: /canais/${slug === '' ? '…' : slug}`}
          error={errors.name}
          errorMessages={nameMessages}
        />
        <TextField need="optional"
          ref={descriptionRef}
          label="Descrição"
          name="description"
          maxLength={descriptionMax}
          autoComplete="off"
          hint="Aparece abaixo do nome da sala. Até 300 caracteres."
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
        <TextField need="required"
          ref={capacityRef}
          label="Limite de pessoas"
          name="capacity"
          type="number"
          inputMode="numeric"
          min={capacityRange.min}
          max={capacityRange.max}
          step={1}
          defaultValue={capacityRange.max}
          hint="De 2 a 50 pessoas. O canal entra por último no grupo e fica aberto a quem já vê Canais. Para fechar a alguém, use «Gestão» › «Acesso»."
          error={errors.capacity}
          errorMessages={[capacityOff]}
        />
      </div>
    </FormDialog>
  );
}

interface DeleteChannelDialogProps {
  readonly channel: { readonly id: string; readonly name: string };
  readonly onClose: () => void;
  readonly returnFocusRef?: RefObject<HTMLElement | null>;
}

/**
 * «Excluir o canal «…»?»: the channel leaves everyone's list, whoever is in its room leaves at
 * once with a notice, and its access rules go with it. Nothing of a conversation is kept, since
 * the rooms record nothing. It cannot be undone.
 */
export function DeleteChannelDialog({ channel, onClose, returnFocusRef }: DeleteChannelDialogProps) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const showToast = useToast();
  const remove = useMutation({
    mutationFn: () => voiceApi.deleteChannel(channel.id),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: voiceKeys.people(channel.id) });
      refreshChannels(queryClient);
      onClose();
      showToast(`Canal ${channel.name} excluído.`);
      void navigate(canaisPath, { replace: true });
    },
  });

  return (
    <ConfirmDialog
      title={`Excluir o canal «${channel.name}»?`}
      message="O canal sai da lista de todo mundo. Quem estiver na sala agora sai na hora e vê um aviso."
      confirmLabel="Excluir canal"
      pendingLabel="Excluindo…"
      tone="danger"
      pending={remove.isPending}
      error={remove.isError ? manageFailureMessage(remove.error) : undefined}
      errorMessages={failureMessages}
      onConfirm={() => {
        remove.mutate();
      }}
      onCancel={onClose}
      returnFocusRef={returnFocusRef}
    >
      <p className="mt-3">Nada da conversa fica guardado, porque as salas não gravam. As regras de acesso do canal são apagadas junto.</p>
      <p className="mt-3 font-semibold">Isso não pode ser desfeito.</p>
    </ConfirmDialog>
  );
}
