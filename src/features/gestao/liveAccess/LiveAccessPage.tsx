import { useAdminLiveClasses, useRoles } from '../api/adminApi';
import { GestaoHeader } from '../GestaoHeader';
import { ReadFailure } from '../ReadFailure';
import { LiveClassAccessForm } from './LiveClassAccessForm';

/**
 * `/gestao/aulas-ao-vivo`, «Acesso às aulas ao vivo» (spec «Screens»): every class that has not
 * ended, restricted ones included (Q3 (b)), each with the roles that may see and join it.
 */
export function LiveAccessPage() {
  const liveClasses = useAdminLiveClasses();
  const roles = useRoles();
  const loading = liveClasses.isPending || roles.isPending;

  return (
    <>
      <title>Acesso às aulas ao vivo · Gestão · OGLAB</title>
      <GestaoHeader
        title="Acesso às aulas ao vivo"
        subtitle="Quem pode ver e entrar em cada aula. Sem cargos marcados, a aula fica aberta a todas as contas ativas."
      />
      <p role="status" className="mt-8 text-green-gray empty:sr-only">
        {loading
          ? 'Carregando aulas ao vivo…'
          : liveClasses.data?.length === 0
            ? 'Nenhuma aula ao vivo agendada.'
            : ''}
      </p>
      {liveClasses.isError && (
        <div className="mt-4">
          <ReadFailure
            error={liveClasses.error}
            message="Não foi possível carregar as aulas ao vivo."
            onRetry={() => void liveClasses.refetch()}
          />
        </div>
      )}
      {roles.isError && (
        <div className="mt-4">
          <ReadFailure error={roles.error} message="Não foi possível carregar os cargos." onRetry={() => void roles.refetch()} />
        </div>
      )}
      {liveClasses.data !== undefined && roles.data !== undefined && liveClasses.data.length > 0 && (
        <ul className="mt-8 flex flex-col gap-6">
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
