import { useId, useState } from 'react';

import { CheckboxField } from '../../../components/CheckboxField';
import { fieldErrorClasses, fieldFillClasses } from '../../../components/fieldErrorClasses';
import { useAudienceOptions } from '../api/libraryApi';
import type { Audience, AudienceChoice } from '../api/libraryContract';

interface AudienceFieldsProps {
  /** The rule the text has now, `null` for every member who may view the Biblioteca. */
  readonly initial: Audience;
  readonly error?: string | undefined;
}

function ChoiceSelect({ label, name, choices, initial }: { readonly label: string; readonly name: string; readonly choices: readonly AudienceChoice[]; readonly initial: string | undefined }) {
  const selectId = useId();

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-2">
      <label htmlFor={selectId} className="font-semibold">
        {label}
      </label>
      <select id={selectId} name={name} defaultValue={initial ?? choices[0]?.id} className={`min-h-11.5 w-full min-w-0 rounded-lg px-4 ${fieldFillClasses}`}>
        {choices.map((choice) => (
          <option key={choice.id} value={choice.id}>
            {choice.name}
          </option>
        ))}
      </select>
    </div>
  );
}

/**
 * «Quem pode ler»: every member who may view the Biblioteca, or the readers the author chooses,
 * from a level and plan, by role, or both (library v1, reading 13). While the choices load, or
 * if they cannot, the field is left out of the form and the text keeps the rule it has.
 */
export function AudienceFields({ initial, error }: AudienceFieldsProps) {
  const options = useAudienceOptions();
  const errorId = useId();
  const [chosen, setChosen] = useState(initial !== null);
  const [byLevel, setByLevel] = useState((initial?.levelAndPlan ?? null) !== null);
  const keeps = initial === null ? 'todos os membros que podem ver a Biblioteca' : 'a regra que este texto já tem';

  if (options.isPending) {
    return <p className="text-sm text-green-gray">Carregando quem pode ler…</p>;
  }
  if (options.isError) {
    return (
      <p role="status" className="text-sm text-green-gray">
        Não foi possível carregar a escolha de quem pode ler. Fica valendo {keeps}.
      </p>
    );
  }

  const { levels, plans, roles } = options.data;
  const roleIds = new Set(initial?.roleIds);

  return (
    <fieldset className="flex flex-col gap-2" aria-describedby={error === undefined ? undefined : errorId}>
      <legend className="mb-2 font-semibold">Quem pode ler</legend>
      {(['all', 'chosen'] as const).map((value) => (
        <label key={value} className="flex min-h-11 cursor-pointer items-center gap-3">
          <input
            type="radio"
            name="audience"
            value={value}
            checked={chosen === (value === 'chosen')}
            onChange={() => {
              setChosen(value === 'chosen');
            }}
            className="size-5 shrink-0 cursor-pointer accent-success-green"
          />
          {value === 'all' ? 'Todos os membros que podem ver a Biblioteca' : 'Só quem eu escolher'}
        </label>
      ))}
      {chosen && (
        <div className="ml-8 flex flex-col gap-3">
          <CheckboxField
            label="A partir de um nível e um plano"
            name="byLevel"
            checked={byLevel}
            onChange={(event) => {
              setByLevel(event.target.checked);
            }}
          />
          {byLevel && (
            <div className="flex flex-col gap-3 sm:flex-row">
              <ChoiceSelect label="Nível mínimo" name="minLevelId" choices={levels} initial={initial?.levelAndPlan?.minLevelId} />
              <ChoiceSelect label="Plano mínimo" name="minPlanId" choices={plans} initial={initial?.levelAndPlan?.minPlanId} />
            </div>
          )}
          {roles.length > 0 && (
            <fieldset className="flex flex-col">
              <legend className="mb-1 text-sm text-green-gray">{byLevel ? 'Ou quem tiver um destes cargos, em qualquer nível:' : 'Quem tiver um destes cargos:'}</legend>
              <div className="grid gap-x-4 sm:grid-cols-2">
                {roles.map((role) => (
                  <CheckboxField key={role.id} label={role.name} name="roleIds" value={role.id} defaultChecked={roleIds.has(role.id)} />
                ))}
              </div>
            </fieldset>
          )}
        </div>
      )}
      {error !== undefined && (
        <p id={errorId} role="alert" className={fieldErrorClasses()}>
          {error}
        </p>
      )}
    </fieldset>
  );
}
