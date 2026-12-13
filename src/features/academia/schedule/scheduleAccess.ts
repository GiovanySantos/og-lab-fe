import { mayAct, useMyAccess } from '../../access/accessApi';

/** The page whose `create-content` says who may schedule (`contracts/access/v1/`). */
export const schedulePageId = 'academia.aula-ao-vivo';

/** Whether the signed-in person may schedule live classes; `false` until the answer arrives. */
export function useMaySchedule(): boolean {
  const { data } = useMyAccess();

  return data !== undefined && mayAct(data, schedulePageId, 'create-content');
}
