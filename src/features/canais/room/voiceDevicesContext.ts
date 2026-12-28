import { createContext, useContext } from 'react';

import { browserDevices } from './browserDevices';
import type { VoiceDevices } from './voiceConnection';

/** The browser's devices; the tests provide their own. */
export const VoiceDevicesContext = createContext<VoiceDevices>(browserDevices);

export function useVoiceDevices(): VoiceDevices {
  return useContext(VoiceDevicesContext);
}
