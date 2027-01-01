import { createContext, useContext } from 'react';

import { browserLiveDevices } from './browserLiveDevices';
import type { LiveDevices } from './liveDevices';

/** The browser's devices for the live class room; the tests provide their own. */
export const LiveDevicesContext = createContext<LiveDevices>(browserLiveDevices);

export function useLiveDevices(): LiveDevices {
  return useContext(LiveDevicesContext);
}
