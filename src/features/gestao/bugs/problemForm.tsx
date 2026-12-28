import { type Ref, useId } from 'react';

import { TextAreaField } from '../../../components/TextAreaField';
import { TextField } from '../../../components/TextField';
import { fieldFillClasses } from '../../../components/fieldErrorClasses';
import { type ProblemFields, type ProblemLayer, type ProblemStatus, layerLabels, problemLayers, problemLimits, problemStatuses, statusLabels } from './bugsContract';
import { type ProblemFieldErrors, areaMessages, pullRequestsMessages, titleMessages } from './problemRules';

interface ChoiceFieldProps<T extends string> {
  readonly label: string;
  readonly name: string;
  readonly options: readonly T[];
  readonly labels: Readonly<Record<T, string>>;
  readonly defaultValue: T;
}

function ChoiceField<T extends string>({ label, name, options, labels, defaultValue }: ChoiceFieldProps<T>) {
  const id = useId();

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <label htmlFor={id} className="font-semibold">
        {label}
      </label>
      <select id={id} name={name} defaultValue={defaultValue} className={`min-h-11.5 w-full min-w-0 rounded-lg px-4 ${fieldFillClasses}`}>
        {options.map((option) => (
          <option key={option} value={option}>
            {labels[option]}
          </option>
        ))}
      </select>
    </div>
  );
}

export function LayerField({ defaultValue }: { readonly defaultValue: ProblemLayer }) {
  return <ChoiceField label="Camada" name="layer" options={problemLayers} labels={layerLabels} defaultValue={defaultValue} />;
}

export function StatusField({ defaultValue }: { readonly defaultValue: ProblemStatus }) {
  return <ChoiceField label="Status" name="status" options={problemStatuses} labels={statusLabels} defaultValue={defaultValue} />;
}

interface FieldsProps {
  readonly values: ProblemFields;
  readonly errors: ProblemFieldErrors;
  readonly titleRef: Ref<HTMLInputElement>;
}

/** The title, the layer and the area: what a problem needs when it is created from a report. */
export function ProblemNameFields({ values, errors, titleRef }: FieldsProps) {
  return (
    <>
      <TextField
        ref={titleRef}
        label="Título"
        name="title"
        defaultValue={values.title}
        autoComplete="off"
        hint="A causa, não o sintoma: «Envio de foto fica carregando quando o feed responde 503»."
        error={errors.title}
        errorMessages={titleMessages}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <LayerField defaultValue={values.layer} />
        <TextField
          label="Área"
          name="area"
          defaultValue={values.area}
          autoComplete="off"
          placeholder="Diários"
          error={errors.area}
          errorMessages={areaMessages}
        />
      </div>
    </>
  );
}

/** Every field of a problem, as «Problemas» edits it. */
export function ProblemAllFields({ values, errors, titleRef }: FieldsProps) {
  return (
    <>
      <ProblemNameFields values={values} errors={errors} titleRef={titleRef} />
      <TextAreaField
        label="Causa de raiz"
        name="rootCause"
        maxLength={problemLimits.rootCause}
        defaultValue={values.rootCause}
        error={errors.rootCause}
        sizeClassName="min-h-28"
      />
      <TextAreaField
        label="Onde mais esse padrão aparece"
        name="reach"
        maxLength={problemLimits.reach}
        defaultValue={values.reach}
        error={errors.reach}
        sizeClassName="min-h-24"
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <StatusField defaultValue={values.status} />
        <TextField
          label="PRs"
          name="pullRequests"
          defaultValue={values.pullRequests}
          autoComplete="off"
          placeholder="og-lab-be PR 97"
          error={errors.pullRequests}
          errorMessages={pullRequestsMessages}
        />
      </div>
    </>
  );
}
