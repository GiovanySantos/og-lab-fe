import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type ReactNode, type RefObject, useEffect, useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import { FieldNeedMark } from '../../../components/FieldNeed';
import { type FieldNeed, needProps } from '../../../components/fieldNeedProps';
import { fieldFillClasses } from '../../../components/fieldErrorClasses';
import { FormDialog } from '../../../components/FormDialog';
import { TextField } from '../../../components/TextField';
import { useToast } from '../../../components/toastContext';
import { reportFirstInvalid, useFieldAlert } from '../../../components/useFieldAlert';
import { useProfile } from '../../perfil/api/profileApi';
import { academyLiveApi, refreshLiveClasses, useLiveManage, useLivePreview } from './api/liveApi';
import {
  isLiveRefusal,
  isNewLiveClassBody,
  type LiveClassWithMonth,
  liveFailureMessage,
  liveFailureTexts,
  liveRules,
  type NewLiveClass,
} from './api/liveContract';
import { durationText, estimateLine, monthLine, monthShare, saoPauloDate, saoPauloInstant } from './liveFormat';

/** How long the month waits after the last change before it is asked again. */
export const previewDebounceMs = 400;

const titleMissing = 'Escreva o título da aula.';
const titleLong = `O título tem até ${String(liveRules.titleMax)} caracteres.`;
const dayMissing = 'Escolha o dia da aula.';
const timeMissing = 'Escolha a hora de início.';
const inThePast = 'Escolha um dia e um início que ainda não passaram.';
const capacityOff = `Escreva um número de ${String(liveRules.capacity.min)} a ${String(liveRules.capacity.max)}.`;
export const nicknameMissing = 'Escolha seu @apelido no Início antes de agendar uma aula.';
export const manageFailed = 'Não foi possível carregar os cursos e quem ensina. Feche e tente de novo.';
const failureMessages: readonly string[] = [...Object.values(liveFailureTexts), nicknameMissing, manageFailed];

const durationOptions: readonly number[] = Array.from(
  { length: (liveRules.duration.max - liveRules.duration.min) / liveRules.duration.step + 1 },
  (_, index) => liveRules.duration.min + index * liveRules.duration.step,
);

/** The day's and start's first values: tomorrow at 19h, a common time for a class. */
const defaultTime = '19:00';
const defaultDuration = 60;
const defaultCapacity = 30;

/** `value`, once it has stopped changing for `ms`. */
function useSettled(value: string, ms: number): string {
  const [settled, setSettled] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSettled(value);
    }, ms);
    return () => {
      clearTimeout(timer);
    };
  }, [value, ms]);
  return settled;
}

const isWhole = (text: string) => /^\d+$/.test(text.trim());

function SelectField({
  label,
  need,
  value,
  onChange,
  children,
}: {
  readonly label: string;
  readonly need: FieldNeed;
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly children: ReactNode;
}) {
  const id = useId();

  return (
    <div className="flex flex-col gap-2 short:gap-1.5">
      <div className="flex flex-wrap items-baseline gap-x-1.5">
        <label htmlFor={id} className="font-semibold">
          {label}
        </label>
        <FieldNeedMark need={need} />
      </div>
      <select
        {...needProps(need)}
        id={id}
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
        }}
        className={`min-h-11.5 w-full min-w-0 rounded-lg px-4 ${fieldFillClasses}`}
      >
        {children}
      </select>
    </div>
  );
}

interface ScheduleDialogProps {
  /** Closes the dialog: the parent unmounts it. */
  readonly onClose: () => void;
  /** After og-lab-be saved the class, with the class and its month. */
  readonly onScheduled?: ((result: LiveClassWithMonth) => void) | undefined;
  readonly returnFocusRef?: RefObject<HTMLElement | null> | undefined;
}

/**
 * «Agendar aula ao vivo» (canvas «Academia OG», Agendar; contract, readings chosen 6), opened
 * from «Gestão › Academia» and from the entrance: «Título», «Curso (opcional)» from the
 * management read (none: «Nenhum: aula avulsa»), «Quem ensina» (a choice for admins, the reader
 * otherwise), «Dia» and «Início» in Brasília time, sent as an instant, «Duração» (30 min to 4 h
 * in steps of 15) and «Pessoas no máximo» (2 to 50). Under them the class's person-hours, worked
 * out as it is typed, and the month with the class, asked of og-lab-be once the typing pauses:
 * whether it fits the free tier, or how far over and about what it would cost, before sending.
 * Over the cap the class is still saved, waiting for a superadmin's release.
 */
export function ScheduleDialog({ onClose, onScheduled, returnFocusRef }: ScheduleDialogProps) {
  const queryClient = useQueryClient();
  const showToast = useToast();
  const manage = useLiveManage(null);
  const profile = useProfile();
  const fieldAlert = useFieldAlert();
  const titleRef = useRef<HTMLInputElement>(null);
  const dayRef = useRef<HTMLInputElement>(null);
  const timeRef = useRef<HTMLInputElement>(null);
  const capacityRef = useRef<HTMLInputElement>(null);
  // The past is judged from when the dialog opened while typing; og-lab-be judges it again on saving.
  const [openedAt] = useState(() => Date.now());
  const [title, setTitle] = useState('');
  const [courseId, setCourseId] = useState('');
  const [chosenHost, setChosenHost] = useState<string | null>(null);
  const [day, setDay] = useState(() => saoPauloDate(new Date(), 1));
  const [time, setTime] = useState(defaultTime);
  const [duration, setDuration] = useState(defaultDuration);
  const [capacity, setCapacity] = useState(String(defaultCapacity));
  const [errors, setErrors] = useState<{
    readonly title?: string | undefined;
    readonly day?: string | undefined;
    readonly time?: string | undefined;
    readonly capacity?: string | undefined;
  }>({});

  const ownNickname = profile.data?.nickname ?? null;
  const choosesHost = manage.data?.canChooseHost === true;
  const hosts = manage.data?.hosts ?? [];
  const fallbackHost = hosts.some((host) => host.nickname === ownNickname) ? ownNickname : (hosts[0]?.nickname ?? null);
  const host = choosesHost ? (chosenHost ?? fallbackHost) : ownNickname;
  const capacityNumber = isWhole(capacity) ? Number(capacity) : Number.NaN;
  const capacityValid = capacityNumber >= liveRules.capacity.min && capacityNumber <= liveRules.capacity.max;
  const startsAt = saoPauloInstant(day, time);
  const entry: NewLiveClass = {
    title: title.normalize('NFC').trim(),
    courseId: courseId === '' ? null : courseId,
    hostNickname: host ?? '',
    startsAt: startsAt ?? '',
    durationMinutes: duration,
    capacity: capacityValid ? capacityNumber : liveRules.capacity.min,
  };
  const entryText = JSON.stringify(entry);
  const settledText = useSettled(entryText, previewDebounceMs);
  const settled: unknown = JSON.parse(settledText);
  const settledEntry = isNewLiveClassBody(settled) ? settled : entry;
  const previewReady =
    settledText === entryText && capacityValid && isNewLiveClassBody(settled) && Date.parse(settledEntry.startsAt) > openedAt;
  const preview = useLivePreview(settledEntry, previewReady);

  const create = useMutation({
    mutationFn: academyLiveApi.create,
    onSuccess: (result) => {
      refreshLiveClasses(queryClient);
      onScheduled?.(result);
      onClose();
      showToast(
        result.class.release === 'pending'
          ? 'Aula agendada. Ela aparece para os membros quando um superadmin liberar.'
          : 'Aula agendada. Ela já aparece na agenda da Academia.',
      );
    },
    onError: (error) => {
      if (isLiveRefusal(error, 'startsInPast')) {
        setErrors({ day: liveFailureTexts.startsInPast });
        dayRef.current?.focus();
      }
    },
  });
  const fieldRefusal = isLiveRefusal(create.error, 'startsInPast');
  const blocked = manage.isError ? manageFailed : manage.data !== undefined && host === null ? nicknameMissing : undefined;
  const requestError = create.isError && !fieldRefusal ? liveFailureMessage(create.error) : undefined;

  // While the typing has not settled, the last month stays; an entry that cannot be asked shows none.
  const shownPreview = previewReady || settledText !== entryText ? preview.data : undefined;
  const over = shownPreview?.fits === false;
  let monthText = 'Preencha o título, o dia e o início para ver como fica o mês.';

  if (preview.isError && previewReady) {
    monthText = isLiveRefusal(preview.error, 'startsInPast') ? inThePast : 'Não foi possível calcular o mês agora.';
  } else if (shownPreview !== undefined) {
    monthText = monthLine(shownPreview);
  } else if (startsAt !== null && entry.title !== '' && capacityValid) {
    monthText = 'Calculando o mês…';
  }

  return (
    <FormDialog
      title="Agendar aula ao vivo"
      submitLabel="Agendar"
      pendingLabel="Agendando…"
      pending={create.isPending}
      error={requestError ?? blocked}
      errorMessages={failureMessages}
      fieldAlert={fieldAlert.text}
      initialFocusRef={titleRef}
      returnFocusRef={returnFocusRef}
      size="md"
      onCancel={onClose}
      onSubmit={() => {
        const found = {
          title: entry.title === '' ? titleMissing : Array.from(entry.title).length > liveRules.titleMax ? titleLong : undefined,
          day: /^\d{4}-\d{2}-\d{2}$/.test(day) ? undefined : dayMissing,
          time: startsAt === null ? timeMissing : Date.parse(startsAt) <= Date.now() ? inThePast : undefined,
          capacity: capacityValid ? undefined : capacityOff,
        };

        create.reset();
        flushSync(() => {
          setErrors(found);
          fieldAlert.clear();
        });
        if (
          !reportFirstInvalid(
            [
              { input: titleRef.current, error: found.title },
              { input: dayRef.current, error: found.day },
              { input: timeRef.current, error: found.time },
              { input: capacityRef.current, error: found.capacity },
            ],
            fieldAlert.announceLater,
          ) &&
          host !== null &&
          manage.data !== undefined
        ) {
          create.mutate({ ...entry, hostNickname: host });
        }
      }}
    >
      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <TextField need="required"
          ref={titleRef}
          label="Título"
          name="title"
          autoComplete="off"
          value={title}
          onChange={(event) => {
            setTitle(event.target.value);
          }}
          error={errors.title}
          errorMessages={[titleMissing, titleLong]}
          className="sm:col-span-2"
        />
        <SelectField label="Curso" need="optional" value={courseId} onChange={setCourseId}>
          <option value="">Nenhum: aula avulsa</option>
          {(manage.data?.courses ?? []).map((course) => (
            <option key={course.id} value={course.id}>
              {course.title}
            </option>
          ))}
        </SelectField>
        {choosesHost ? (
          <SelectField label="Quem ensina" need="required" value={host ?? ''} onChange={setChosenHost}>
            {hosts.map((item) => (
              <option key={item.nickname} value={item.nickname}>
                @{item.nickname}
              </option>
            ))}
          </SelectField>
        ) : (
          <div className="flex flex-col gap-2 short:gap-1.5">
            <span className="font-semibold">Quem ensina</span>
            <span className="flex min-h-11.5 items-center">{ownNickname === null ? '…' : `@${ownNickname} (você)`}</span>
          </div>
        )}
        <TextField need="required"
          ref={dayRef}
          label="Dia"
          name="day"
          type="date"
          value={day}
          onChange={(event) => {
            setDay(event.target.value);
          }}
          error={errors.day}
          errorMessages={[dayMissing, liveFailureTexts.startsInPast]}
        />
        <TextField need="required"
          ref={timeRef}
          label="Início"
          name="time"
          type="time"
          hint="Horário de Brasília."
          value={time}
          onChange={(event) => {
            setTime(event.target.value);
          }}
          error={errors.time}
          errorMessages={[timeMissing, inThePast]}
        />
        <SelectField
          need="required"
          label="Duração"
          value={String(duration)}
          onChange={(value) => {
            setDuration(Number(value));
          }}
        >
          {durationOptions.map((minutes) => (
            <option key={minutes} value={minutes}>
              {durationText(minutes)}
            </option>
          ))}
        </SelectField>
        <TextField need="required"
          ref={capacityRef}
          label="Pessoas no máximo"
          name="capacity"
          type="number"
          inputMode="numeric"
          min={liveRules.capacity.min}
          max={liveRules.capacity.max}
          step={1}
          value={capacity}
          onChange={(event) => {
            setCapacity(event.target.value);
          }}
          hint="De 2 a 50 pessoas na sala ao mesmo tempo."
          error={errors.capacity}
          errorMessages={[capacityOff]}
        />
      </div>
      <div
        className={`mt-4 flex flex-col gap-2 rounded-[1.375rem] border border-transparent px-4 py-3.5 ${over ? 'bg-alert-surface' : 'bg-plant-black/40'}`}
      >
        <p className="text-[0.9375rem] font-semibold">
          {capacityValid ? estimateLine(capacityNumber, duration) : `Esta aula: até ? × ${durationText(duration)}`}
        </p>
        <div aria-hidden="true" className="h-2 w-full rounded bg-plant-black/40">
          <div
            className={`h-full rounded ${over ? 'bg-og-gold' : 'bg-success-green'}`}
            style={{ width: `${String(shownPreview === undefined ? 0 : monthShare(shownPreview.month))}%` }}
          />
        </div>
        <p role="status" className={`text-sm ${over ? '' : 'text-green-gray'}`}>
          {monthText}
        </p>
      </div>
    </FormDialog>
  );
}
