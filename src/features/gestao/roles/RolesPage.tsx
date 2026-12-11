import { useId, useRef, useState } from 'react';

import { Button } from '../../../components/Button';
import { DataTable, dataCell, lastDataCell } from '../../../components/DataTable';
import { useLiveText } from '../../../components/useLiveText';
import { readFailed, useAdminLiveClasses, useRoles } from '../api/adminApi';
import type { AdminRole } from '../api/adminContract';
import { GestaoHeader } from '../GestaoHeader';
import { ReadFailure } from '../ReadFailure';
import { DeleteRoleDialog } from './DeleteRoleDialog';
import { RoleNameDialog } from './RoleNameDialog';

type RolesDialog =
  | { readonly kind: 'create' }
  | { readonly kind: 'rename'; readonly role: AdminRole }
  | { readonly kind: 'delete'; readonly role: AdminRole };

const columns = ['Nome', 'Pessoas', 'Aulas ao vivo', 'Ações'] as const;

function countText(count: number): string {
  return count === 1 ? '1 cargo.' : `${String(count)} cargos.`;
}

/**
 * `/gestao/cargos` (spec «Screens»): each role with its people and live class counts, «Novo
 * cargo», «Renomear» and «Excluir». The system role `admin` shows «Cargo do sistema» and no
 * action. Laid out like «Pessoas»: the list's h2, its status lines, then the table.
 */
export function RolesPage() {
  const roles = useRoles();
  const liveClasses = useAdminLiveClasses();
  const [dialog, setDialog] = useState<RolesDialog | null>(null);
  const actionStatus = useLiveText();
  const newRoleRef = useRef<HTMLButtonElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const afterDeleteFocus = useRef<HTMLElement | null>(null);
  const failed = readFailed(roles);

  const open = (next: RolesDialog) => {
    afterDeleteFocus.current = null;
    actionStatus.clear();
    setDialog(next);
  };
  const done = (status: string) => {
    setDialog(null);
    actionStatus.announceLater(status);
  };

  return (
    <>
      <title>Cargos · Gestão · OGLAB</title>
      <GestaoHeader title="Cargos" subtitle="Os cargos decidem quem vê e entra em cada aula ao vivo." />
      <div className="mt-8 short:mt-4">
        <Button
          ref={newRoleRef}
          onClick={() => {
            open({ kind: 'create' });
          }}
        >
          Novo cargo
        </Button>
      </div>
      <h2 ref={headingRef} tabIndex={-1} className="mt-10 text-section font-semibold short:mt-5">
        Cargos cadastrados
      </h2>
      {/* Present from the first render, so a confirmed action is announced. */}
      <p role="status" className="mt-2 empty:sr-only">
        {actionStatus.text}
      </p>
      <p role="status" className="mt-2 text-green-gray empty:sr-only">
        {roles.data !== undefined ? countText(roles.data.length) : failed ? '' : 'Carregando cargos…'}
      </p>
      {failed && (
        <div className="mt-4">
          <ReadFailure
            key={roles.errorUpdatedAt}
            error={roles.error}
            message="Não foi possível carregar os cargos."
            focusRef={headingRef}
            onRetry={() => void roles.refetch()}
          />
        </div>
      )}
      {roles.data !== undefined && (
        <DataTable caption="Cargos cadastrados" columns={columns} minWidth="min-w-xl" className="mt-4">
          {roles.data.map((role) => (
            <RoleRow
              key={role.id}
              role={role}
              onRename={() => {
                open({ kind: 'rename', role });
              }}
              onDelete={() => {
                open({ kind: 'delete', role });
              }}
            />
          ))}
        </DataTable>
      )}
      {(dialog?.kind === 'create' || dialog?.kind === 'rename') && (
        <RoleNameDialog
          role={dialog.kind === 'rename' ? dialog.role : undefined}
          onDone={done}
          onCancel={() => {
            setDialog(null);
          }}
        />
      )}
      {dialog?.kind === 'delete' && (
        <DeleteRoleDialog
          role={dialog.role}
          liveClasses={liveClasses.data}
          afterDeleteFocusRef={afterDeleteFocus}
          onDone={(status) => {
            // The row and its «Excluir» go away; «Novo cargo» stays.
            afterDeleteFocus.current = newRoleRef.current;
            done(status);
          }}
          onCancel={() => {
            setDialog(null);
          }}
        />
      )}
    </>
  );
}

interface RoleRowProps {
  readonly role: AdminRole;
  readonly onRename: () => void;
  readonly onDelete: () => void;
}

function RoleRow({ role, onRename, onDelete }: RoleRowProps) {
  const nameId = useId();

  return (
    <tr>
      <th scope="row" id={nameId} className={`${dataCell} font-normal wrap-anywhere`}>
        {role.name}
      </th>
      <td className={dataCell}>{role.accountCount}</td>
      <td className={dataCell}>{role.liveClassCount}</td>
      <td className={lastDataCell}>
        {role.isSystem ? (
          <span className="text-green-gray">Cargo do sistema</span>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" aria-describedby={nameId} onClick={onRename}>
              Renomear
            </Button>
            <Button variant="danger" aria-describedby={nameId} onClick={onDelete}>
              Excluir
            </Button>
          </div>
        )}
      </td>
    </tr>
  );
}
