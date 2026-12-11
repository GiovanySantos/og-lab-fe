import { type RefObject, useId, useRef } from 'react';

import { Button } from '../../../components/Button';
import { Tile, TileTitle } from '../../../components/Tile';
import { readFailed, type useRoles } from '../api/adminApi';
import type { AdminRole } from '../api/adminContract';
import { ReadFailure } from '../ReadFailure';

interface RolesTileProps {
  readonly roles: ReturnType<typeof useRoles>;
  /** «Novo cargo», where focus goes after a role is deleted. */
  readonly newRoleRef: RefObject<HTMLButtonElement | null>;
  readonly onCreate: () => void;
  readonly onOpen: (role: AdminRole) => void;
  readonly className?: string;
}

/** «18 pessoas». */
function peopleCount(count: number): string {
  return count === 1 ? '1 pessoa' : `${String(count)} pessoas`;
}

/**
 * «Cargos»: «Novo cargo» and one chip per role with its number of people, each a button that
 * opens the role («Cargo»), in the server's order (`admin` first).
 */
export function RolesTile({ roles, newRoleRef, onCreate, onOpen, className = '' }: RolesTileProps) {
  const titleId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const failed = readFailed(roles);

  return (
    <Tile tone="dark" labelledBy={titleId} className={className}>
      <div className="flex min-h-11 flex-wrap items-center gap-2.5">
        <TileTitle id={titleId} titleRef={headingRef}>
          Cargos
        </TileTitle>
        <Button ref={newRoleRef} variant="secondary" onClick={onCreate} className="ml-auto">
          Novo cargo
        </Button>
      </div>
      {roles.data === undefined && !failed && (
        <p role="status" className="text-sm text-green-gray">
          Carregando cargos…
        </p>
      )}
      {failed && (
        <ReadFailure
          key={roles.errorUpdatedAt}
          error={roles.error}
          message="Não foi possível carregar os cargos."
          focusRef={headingRef}
          onRetry={() => void roles.refetch()}
        />
      )}
      {roles.data !== undefined && (
        <ul aria-label="Cargos" className="flex flex-wrap gap-1.5">
          {roles.data.map((role) => (
            <li key={role.id}>
              <button
                type="button"
                onClick={() => {
                  onOpen(role);
                }}
                className="inline-flex min-h-11 max-w-full cursor-pointer items-center gap-2 rounded-[1.375rem] border border-transparent bg-plant-black/32 px-3.5 text-left text-sm font-semibold -outline-offset-2 hover:bg-off-white/8"
              >
                <span className="wrap-anywhere">{role.name}</span>
                <span className="font-normal whitespace-nowrap text-green-gray">{peopleCount(role.accountCount)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Tile>
  );
}
