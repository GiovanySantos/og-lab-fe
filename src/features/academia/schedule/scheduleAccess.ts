import { createContext, useContext, useEffect } from 'react';

import { mayAct, useMyAccess } from '../../access/accessApi';

/** The page whose `create-content` says who may schedule (`contracts/access/v1/`). */
export const schedulePageId = 'academia.aula-ao-vivo';

/** Whether the signed-in person may schedule live classes; `false` until the answer arrives. */
export function useMaySchedule(): boolean {
  const { data } = useMyAccess();

  return data !== undefined && mayAct(data, schedulePageId, 'create-content');
}

/** Tells `RequireSchedule` to keep what it shows, whatever a later read of the access says. */
export const HoldScheduleContext = createContext<(held: boolean) => void>(() => undefined);

/**
 * A class that is running goes on with its teacher as host (docs/specs/live-class-scheduling.md),
 * so while `held` the page stays even if they lose the right to schedule meanwhile.
 */
export function useHoldSchedule(held: boolean): void {
  const hold = useContext(HoldScheduleContext);

  useEffect(() => {
    hold(held);
    return () => {
      hold(false);
    };
  }, [hold, held]);
}
