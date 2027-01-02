import { type Ref, useId } from 'react';

import { TextField } from '../../../components/TextField';
import { fieldFillClasses } from '../../../components/fieldErrorClasses';
import { type ProblemFields, type ProblemLayer, type ProblemStatus, layerLabels, problemLayers, problemStatuses, statusLabels } from './bugsContract';
import { type ProblemFieldErrors, areaMessages, titleMessages } from './problemRules';
import { FieldNeedMark } from '../../../components/FieldNeed';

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
      <div className="flex flex-wrap items-baseline gap-x-1.5">
        <label htmlFor={id} className="font-semibold">
          {label}
        </label>
        <FieldNeedMark need="required" />
      </div>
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
      <TextField need="required"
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
        <TextField need="optional"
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
