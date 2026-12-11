import { useRef } from 'react';

import { readFailed, useAdminLiveClasses, useRoles } from '../api/adminApi';
import { GestaoHeader } from '../GestaoHeader';
import { ReadFailure } from '../ReadFailure';
import { LiveClassAccessForm } from './LiveClassAccessForm';

/**
 * `/gestao/aulas-ao-vivo`, «Acesso às aulas ao vivo» (spec «Screens»): every class that has not
 * ended, restricted ones included (Q3 (b)), each with the roles that may see and join it. The
 * forms wait for both reads; a failed read is one alert whose «Tentar novamente» reads again
 * what failed, with focus on the h1 meanwhile.
 */
export function LiveAccessPage() {
  const liveClasses = useAdminLiveClasses();
  const roles = useRoles();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const classesFailed = readFailed(liveClasses);
  const rolesFailed = readFailed(roles);
  const loading = !classesFailed && !rolesFailed && (liveClasses.data === undefined || roles.data === undefined);

  const retry = () => {
    if (classesFailed) {
      void liveClasses.refetch();
    }
    if (rolesFailed) {
      void roles.refetch();
    }
  };

  return (
    <>
      <title>Acesso às aulas ao vivo · Gestão · OGLAB</title>
      <GestaoHeader
        title="Acesso às aulas ao vivo"
        subtitle="Quem pode ver e entrar em cada aula. Sem cargos marcados, a aula fica aberta a todas as contas ativas."
        titleRef={titleRef}
      />
      <p role="status" className="mt-8 text-green-gray empty:sr-only short:mt-4">
        {loading
          ? 'Carregando aulas ao vivo…'
          : liveClasses.data?.length === 0
            ? 'Nenhuma aula ao vivo agendada.'
            : ''}
      </p>
      {(classesFailed || rolesFailed) && (
        <div className="mt-4">
          <ReadFailure
            key={classesFailed ? liveClasses.errorUpdatedAt : roles.errorUpdatedAt}
            error={classesFailed ? liveClasses.error : roles.error}
            message={classesFailed ? 'Não foi possível carregar as aulas ao vivo.' : 'Não foi possível carregar os cargos.'}
            focusRef={titleRef}
            onRetry={retry}
          />
        </div>
      )}
      {liveClasses.data !== undefined && roles.data !== undefined && liveClasses.data.length > 0 && (
        // From `md` the classes scroll inside the list, never the page (decisions, 2026-12-10).
        <ul aria-label="Aulas ao vivo" className="mt-8 flex flex-col gap-6 md:min-h-28 md:flex-1 md:scroll-inside short:mt-4">
          {liveClasses.data.map((liveClass) => (
            <li key={liveClass.id}>
              <LiveClassAccessForm
                liveClass={liveClass}
                roles={roles.data}
                refetchClass={async () =>
                  (await liveClasses.refetch()).data?.find((candidate) => candidate.id === liveClass.id)
                }
              />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
