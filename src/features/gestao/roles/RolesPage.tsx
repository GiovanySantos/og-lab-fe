import { useId, useRef, useState } from 'react';

import { Button } from '../../../components/Button';
import { useAdminLiveClasses, useRoles } from '../api/adminApi';
import type { AdminRole } from '../api/adminContract';
import { GestaoHeader } from '../GestaoHeader';
import { ReadFailure } from '../ReadFailure';
import { DeleteRoleDialog } from './DeleteRoleDialog';
import { RoleNameDialog } from './RoleNameDialog';

type RolesDialog =
  | { readonly kind: 'create' }
  | { readonly kind: 'rename'; readonly role: AdminRole }
  | { readonly kind: 'delete'; readonly role: AdminRole };

const cell = 'border-b border-forest-green py-3 pr-4 align-top';

/**
 * `/gestao/cargos` (spec «Screens»): each role with its people and live class counts, «Novo
 * cargo», «Renomear» and «Excluir». The system role `admin` shows «Cargo do sistema» and no
 * action.
 */
export function RolesPage() {
  const roles = useRoles();
  const liveClasses = useAdminLiveClasses();
  const [dialog, setDialog] = useState<RolesDialog | null>(null);
  const [actionStatus, setActionStatus] = useState('');
  const newRoleRef = useRef<HTMLButtonElement>(null);
  const afterDeleteFocus = useRef<HTMLElement | null>(null);
  const captionId = useId();

  const open = (next: RolesDialog) => {
    afterDeleteFocus.current = null;
    setActionStatus('');
    setDialog(next);
  };
  const done = (status: string) => {
    setDialog(null);
    setActionStatus(status);
  };

  return (
    <>
      <title>Cargos · Gestão · OGLAB</title>
      <GestaoHeader title="Cargos" subtitle="Os cargos decidem quem vê e entra em cada aula ao vivo." />
      <div className="mt-8">
        <Button
          ref={newRoleRef}
          onClick={() => {
            open({ kind: 'create' });
          }}
        >
          Novo cargo
        </Button>
      </div>
      <p role="status" className="mt-4 empty:sr-only">
        {actionStatus}
      </p>
      <p role="status" className="mt-2 text-green-gray empty:sr-only">
        {roles.isPending ? 'Carregando cargos…' : ''}
      </p>
      {roles.isError && (
        <div className="mt-4">
          <ReadFailure error={roles.error} message="Não foi possível carregar os cargos." onRetry={() => void roles.refetch()} />
        </div>
      )}
      {roles.data !== undefined && (
        <div role="region" aria-labelledby={captionId} tabIndex={0} className="mt-4 overflow-x-auto rounded-sm">
          <table className="w-full min-w-xl border-collapse text-left">
            <caption id={captionId} className="sr-only">
              Cargos
            </caption>
            <thead>
              <tr className="border-b border-action-green">
                <th scope="col" className="py-2 pr-4 font-semibold">
                  Nome
                </th>
                <th scope="col" className="py-2 pr-4 font-semibold">
                  Pessoas
                </th>
                <th scope="col" className="py-2 pr-4 font-semibold">
                  Aulas ao vivo
                </th>
                <th scope="col" className="py-2 font-semibold">
                  Ações
                </th>
              </tr>
            </thead>
            <tbody>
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
            </tbody>
          </table>
        </div>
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
          liveClasses={liveClasses.data ?? []}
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
      <th scope="row" id={nameId} className={`${cell} font-normal wrap-anywhere`}>
        {role.name}
      </th>
      <td className={cell}>{role.accountCount}</td>
      <td className={cell}>{role.liveClassCount}</td>
      <td className="border-b border-forest-green py-3 align-top">
        {role.isSystem ? (
          <span className="text-green-gray">Cargo do sistema</span>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" aria-describedby={nameId} onClick={onRename}>
              Renomear
            </Button>
            <Button variant="secondary" aria-describedby={nameId} onClick={onDelete}>
              Excluir
            </Button>
          </div>
        )}
      </td>
    </tr>
  );
}
