import { createContext, use } from 'react';

import { type UploadStorage, browserUploadStorage } from './uploadStorage';
import { type VideoConverter, loadMediabunnyConverter } from './videoConverter';

/** The browser pieces of «Enviar aula»: the converter, loaded on first use, and the device storage. */
export interface UploadServices {
  readonly loadConverter: () => Promise<VideoConverter>;
  readonly storage: UploadStorage;
}

let browserServices: UploadServices | null = null;

/** The real ones, made once: Mediabunny, OPFS and `localStorage`. */
export function defaultUploadServices(): UploadServices {
  browserServices ??= { loadConverter: loadMediabunnyConverter, storage: browserUploadStorage() };
  return browserServices;
}

/** `null` means the real services; the tests provide fakes. */
export const UploadServicesContext = createContext<UploadServices | null>(null);

export function useUploadServices(): UploadServices {
  return use(UploadServicesContext) ?? defaultUploadServices();
}
