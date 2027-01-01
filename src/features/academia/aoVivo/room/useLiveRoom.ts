import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';

import { liveRoomApi } from '../api/liveRoomApi';
import { liveRoomPaths } from '../api/liveRoomPaths';
import { type LiveSnapshot, LiveConnection } from './liveConnection';
import { useLiveDevices } from './liveDevicesContext';

export interface LiveRoom {
  readonly connection: LiveConnection | null;
  readonly snapshot: LiveSnapshot | null;
  /** Enters again after the room closed (a failed connection, a full room). */
  readonly retry: () => void;
}

const noRoom = (): (() => void) => () => undefined;
const noSnapshot = (): null => null;

/**
 * The class's room while the page is open: entered at once (a ticket, then the socket), left
 * when the page goes, and entered again by `retry`. `classId` `null` enters nothing.
 */
export function useLiveRoom(classId: string | null): LiveRoom {
  const devices = useLiveDevices();
  const connection = useMemo(
    () =>
      classId === null
        ? null
        : new LiveConnection({
            classId,
            origin: window.location.origin,
            ticket: (id) => liveRoomApi.ticket(id),
            socketUrl: liveRoomPaths.socket,
            devices,
          }),
    [classId, devices],
  );
  const snapshot = useSyncExternalStore(connection?.subscribe ?? noRoom, connection?.getSnapshot ?? noSnapshot);

  useEffect(() => {
    void connection?.open();
    return () => {
      connection?.leave();
    };
  }, [connection]);

  const retry = useCallback(() => {
    void connection?.open();
  }, [connection]);

  return { connection, snapshot, retry };
}
