import { type SubmitEvent, useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import { Button } from '../../../components/Button';
import { fieldFillClasses } from '../../../components/fieldErrorClasses';
import { TextAreaField } from '../../../components/TextAreaField';
import { TextField } from '../../../components/TextField';
import { reportFirstInvalid, useFieldAlert } from '../../../components/useFieldAlert';
import type { AdminAcademyResponse, AdminCourse, Progression } from '../../academia/api/recordedCoursesContract';
import { AudienceFields, type AudienceWording } from '../../biblioteca/editor/AudienceFields';
import { readAudience } from '../../biblioteca/editor/detailsForm';
import { academyAdminApi, type CourseChange } from './academyAdminApi';
import { formChoice, formText, optionalTextError, titleError } from './academyFormRules';
import type { CourseWrites } from './useCourseWrites';
import { FieldNeedMark } from '../../../components/FieldNeed';

const courseAudienceWording: AudienceWording = {
  legend: 'Quem pode ver',
  everyone: 'Todos os membros que podem ver a Academia',
  item: 'este curso',
};

const progressionChoices: readonly { readonly value: Progression; readonly label: string; readonly hint: string }[] = [
  {
    value: 'modulesInOrder',
    label: 'Módulos em ordem',
    hint: 'Cada módulo abre quando o anterior termina; dentro dele, as aulas são livres.',
  },
  { value: 'free', label: 'Tudo livre', hint: 'Todas as aulas abertas, em qualquer ordem.' },
];

interface DetailsErrors {
  readonly title?: string | undefined;
  readonly description?: string | undefined;
  readonly audience?: string | undefined;
}

interface CourseDetailsFormProps {
  readonly course: AdminCourse;
  readonly overview: AdminAcademyResponse;
  readonly writes: CourseWrites;
}

const selectClasses = `min-h-11.5 w-full min-w-0 rounded-lg px-4 ${fieldFillClasses}`;

/**
 * «Dados do curso»: title, description, teacher, track and place in it, progression («Módulos em
 * ordem» or «Tudo livre»), «Quem pode ver» (the Biblioteca's audience rule) and the support text,
 * one of the Biblioteca's published texts. «Salvar dados» sends them with the version read; the
 * parent remounts the form with each new version, so it always starts from what is stored.
 */
export function CourseDetailsForm({ course, overview, writes }: CourseDetailsFormProps) {
  const titleRef = useRef<HTMLInputElement>(null);
  const descriptionRef = useRef<HTMLTextAreaElement>(null);
  const teacherId = useId();
  const trackFieldId = useId();
  const positionId = useId();
  const supportId = useId();
  const [errors, setErrors] = useState<DetailsErrors>({});
  const [trackId, setTrackId] = useState(course.trackId ?? '');
  const fieldAlert = useFieldAlert();
  const chosenTrack = overview.tracks.find((track) => track.id === trackId);
  const stays = trackId !== '' && trackId === course.trackId;
  const places = chosenTrack === undefined ? 0 : chosenTrack.courses.length + (stays ? 0 : 1);
  const supportTexts =
    course.supportText === null || overview.supportTexts.some((text) => text.id === course.supportText?.id)
      ? overview.supportTexts
      : [course.supportText, ...overview.supportTexts];

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();

    const form = new FormData(event.currentTarget);
    const title = formText(form, 'title');
    const description = formText(form, 'description');
    const audience = readAudience(form, course.audience);
    const found: DetailsErrors = {
      title: titleError(title),
      description: optionalTextError(description, 600, true),
      audience: 'error' in audience ? audience.error : undefined,
    };

    flushSync(() => {
      setErrors(found);
      fieldAlert.clear();
    });
    if (
      reportFirstInvalid(
        [
          { input: titleRef.current, error: found.title },
          { input: descriptionRef.current, error: found.description },
          { input: null, error: found.audience, label: courseAudienceWording.legend },
        ],
        fieldAlert.announceLater,
      ) ||
      'error' in audience
    ) {
      return;
    }

    const nextTrack = formChoice(form, 'trackId');
    const change: CourseChange = {
      trackId: nextTrack,
      position: nextTrack === null ? null : Number(formText(form, 'position')) || 1,
      title,
      description,
      teacherId: formChoice(form, 'teacherId'),
      progression: form.get('progression') === 'free' ? 'free' : 'modulesInOrder',
      supportTextId: formChoice(form, 'supportTextId'),
      audience: audience.audience,
      expectedVersion: course.version,
    };
    writes.run(() => academyAdminApi.updateCourse(course.id, change), 'Dados do curso salvos.');
  };

  return (
    <form method="post" noValidate onSubmit={submit} aria-label="Dados do curso" className="flex flex-col gap-5">
      <p role="alert" className="sr-only">
        {fieldAlert.text}
      </p>
      <TextField need="required" ref={titleRef} label="Título" name="title" autoComplete="off" defaultValue={course.title} hint="Até 80 caracteres." error={errors.title} />
      <TextAreaField need="optional"
        ref={descriptionRef}
        label="Descrição"
        name="description"
        maxLength={600}
        defaultValue={course.description}
        error={errors.description}
      />
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-baseline gap-x-1.5">
          <label htmlFor={teacherId} className="font-semibold">
            Professor
          </label>
          <FieldNeedMark need="optional" />
        </div>
        <select id={teacherId} name="teacherId" defaultValue={course.teacher?.id ?? ''} className={selectClasses}>
          <option value="">Sem professor</option>
          {overview.teachers.map((teacher) => (
            <option key={teacher.id} value={teacher.id}>
              @{teacher.nickname}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="flex min-w-0 flex-[2] flex-col gap-2">
          <div className="flex flex-wrap items-baseline gap-x-1.5">
            <label htmlFor={trackFieldId} className="font-semibold">
              Trilha
            </label>
            <FieldNeedMark need="optional" />
          </div>
          <select
            id={trackFieldId}
            name="trackId"
            value={trackId}
            onChange={(event) => {
              setTrackId(event.target.value);
            }}
            className={selectClasses}
          >
            <option value="">Fora de trilha (curso avulso)</option>
            {overview.tracks.map((track) => (
              <option key={track.id} value={track.id}>
                {track.title}
              </option>
            ))}
          </select>
        </div>
        {chosenTrack !== undefined && (
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <div className="flex flex-wrap items-baseline gap-x-1.5">
              <label htmlFor={positionId} className="font-semibold">
                Posição na trilha
              </label>
              <FieldNeedMark need="required" />
            </div>
            <select
              key={trackId}
              id={positionId}
              name="position"
              defaultValue={String(stays && course.position !== null ? course.position : places)}
              className={selectClasses}
            >
              {Array.from({ length: places }, (_, index) => (
                <option key={index} value={String(index + 1)}>
                  Curso {index + 1} de {places}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 font-semibold">
          Progressão <FieldNeedMark need="required" />
        </legend>
        {progressionChoices.map((choice) => (
          <label key={choice.value} className="flex min-h-11 cursor-pointer items-start gap-3">
            <input
              type="radio"
              name="progression"
              value={choice.value}
              defaultChecked={course.progression === choice.value}
              className="mt-0.5 size-5 shrink-0 cursor-pointer accent-success-green"
            />
            <span className="flex flex-col">
              <span>{choice.label}</span>
              <span className="text-sm text-green-gray">{choice.hint}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <AudienceFields initial={course.audience} error={errors.audience} wording={courseAudienceWording} />
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-baseline gap-x-1.5">
          <label htmlFor={supportId} className="font-semibold">
            Texto de apoio
          </label>
          <FieldNeedMark need="optional" />
        </div>
        <select id={supportId} name="supportTextId" defaultValue={course.supportText?.id ?? ''} className={selectClasses}>
          <option value="">Nenhum</option>
          {supportTexts.map((text) => (
            <option key={text.id} value={text.id}>
              {text.title}
            </option>
          ))}
        </select>
        <p className="text-sm text-green-gray">Um texto publicado da Biblioteca, que o curso indica aos alunos.</p>
      </div>
      <div>
        <Button type="submit">{writes.pending ? 'Salvando…' : 'Salvar dados do curso'}</Button>
      </div>
    </form>
  );
}
