import type { ReactNode } from 'react';

import { PageTitle } from '../../../components/PageTitle';
import { Tile } from '../../../components/Tile';
import { TileMessage } from '../../../components/TileMessage';
import { useMyAccess } from '../../access/accessApi';
import { useMaySchedule } from './scheduleAccess';

interface RequireScheduleProps {
  /** What anyone who may not schedule sees: the app's not-found page. */
  readonly fallback: ReactNode;
  readonly children: ReactNode;
}

/**
 * The schedule exists on screen only for who may use it; anyone else gets `fallback` and sends
 * no schedule request. It only serves the UI: og-lab-be decides again on every request.
 */
export function RequireSchedule({ fallback, children }: RequireScheduleProps) {
  const access = useMyAccess();
  const maySchedule = useMaySchedule();

  if (access.data !== undefined) {
    return maySchedule ? children : fallback;
  }
  const failed = access.isError && !access.isFetching;

  return (
    <>
      <title>Agenda de aulas · OGLAB</title>
      <PageTitle className="sr-only">Agenda de aulas</PageTitle>
      <Tile tone="deep-green" label="Agenda de aulas" className="mt-6 md:mt-0 md:flex-1">
        <TileMessage
          role={failed ? 'alert' : 'status'}
          title={failed ? 'Não foi possível verificar seu acesso.' : 'Carregando…'}
          onRetry={
            failed
              ? () => {
                  void access.refetch();
                }
              : undefined
          }
        />
      </Tile>
    </>
  );
}
