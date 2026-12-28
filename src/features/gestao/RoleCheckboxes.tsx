import type { Ref } from 'react';

import { CheckboxField } from '../../components/CheckboxField';
import { type AdminRole, adminRoleId, superadminRoleId } from './api/adminContract';

/** The `admin` box's hint in a person's roles: what the role gives. */
export const adminHint = 'Dá acesso à Gestão.';

/** The `superadmin` box's hint: only the operator gives or takes it (staff v1, readings chosen 13). */
export const superadminHint = 'Só o operador do sistema dá este cargo.';

/** The same hint on the signed-in admin's own roles. */
export const ownAdminHint = 'Sem este cargo, você perde o acesso à Gestão.';

interface RoleCheckboxesProps {
  /** Names the group, read before each box: «Cargos», «Cargos que dão acesso». */
  readonly legend: string;
  readonly roles: readonly AdminRole[];
  readonly selected: ReadonlySet<string>;
  readonly onChange: (roleId: string, checked: boolean) => void;
  /** A hint under the `admin` box, for a person's roles (`adminHint`, `ownAdminHint`). */
  readonly adminHint?: string | undefined;
  /** The first box, for a form that sends focus there. */
  readonly firstRef?: Ref<HTMLInputElement> | undefined;
  /** The legend for screen readers only, where a heading of the group already shows what the boxes are. */
  readonly legendHidden?: boolean;
  /** The boxes side by side, wrapping, instead of one under another («Acesso às aulas ao vivo»). */
  readonly inline?: boolean;
  readonly className?: string;
}

/**
 * One `CheckboxField` per role in a `fieldset` named by its legend. Every box is enabled for an
 * admin (Q3 (b)): admins may give any role, theirs included, but `superadmin`, which only the
 * operator gives and which is never taken away (staff v1, readings chosen 13).
 */
export function RoleCheckboxes({
  legend,
  roles,
  selected,
  onChange,
  adminHint: hint,
  firstRef,
  legendHidden = false,
  inline = false,
  className = '',
}: RoleCheckboxesProps) {
  return (
    <fieldset className={`flex min-w-0 ${inline ? 'flex-row flex-wrap gap-x-5' : 'flex-col'} ${className}`}>
      <legend className={legendHidden ? 'sr-only' : 'mb-1 font-semibold'}>{legend}</legend>
      {roles.map((role, index) => (
        <CheckboxField
          key={role.id}
          ref={index === 0 ? firstRef : undefined}
          label={role.name}
          hint={role.id === adminRoleId ? hint : role.id === superadminRoleId ? superadminHint : undefined}
          disabled={role.id === superadminRoleId}
          checked={selected.has(role.id)}
          onChange={(event) => {
            onChange(role.id, event.currentTarget.checked);
          }}
        />
      ))}
    </fieldset>
  );
}
