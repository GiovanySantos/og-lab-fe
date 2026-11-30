import type { Ref } from 'react';

import { CheckboxField } from '../../components/CheckboxField';
import type { AdminRole } from './api/adminContract';

interface RoleCheckboxesProps {
  /** Names the group, read before each box: «Cargos», «Cargos que dão acesso». */
  readonly legend: string;
  readonly roles: readonly AdminRole[];
  readonly selected: ReadonlySet<string>;
  readonly onChange: (roleId: string, checked: boolean) => void;
  /** The first box, for a form that sends focus there. */
  readonly firstRef?: Ref<HTMLInputElement> | undefined;
  readonly className?: string;
}

/**
 * One `CheckboxField` per role in a `fieldset` named by its legend. Every box is enabled for an
 * admin (Q3 (b)): admins may give any role, theirs included.
 */
export function RoleCheckboxes({ legend, roles, selected, onChange, firstRef, className = '' }: RoleCheckboxesProps) {
  return (
    <fieldset className={`flex min-w-0 flex-col ${className}`}>
      <legend className="mb-1 font-semibold">{legend}</legend>
      {roles.map((role, index) => (
        <CheckboxField
          key={role.id}
          ref={index === 0 ? firstRef : undefined}
          label={role.name}
          checked={selected.has(role.id)}
          onChange={(event) => {
            onChange(role.id, event.currentTarget.checked);
          }}
        />
      ))}
    </fieldset>
  );
}
