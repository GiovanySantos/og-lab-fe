import { unzipSync } from 'fflate';

import { ImportRefusedError } from './importModel';

/** The most bytes a file's entries may hold once unzipped, so a zip bomb stops early. */
const MAX_UNZIPPED = 300 * 1024 * 1024;

/** The entries of a zip (an EPUB, a DOCX) by path, refused in pt-BR when it is not one. */
export function readZip(bytes: Uint8Array): ReadonlyMap<string, Uint8Array> {
  let total = 0;
  try {
    const entries = unzipSync(bytes, {
      filter: (entry) => {
        total += entry.originalSize;
        if (total > MAX_UNZIPPED) {
          throw new ImportRefusedError('O arquivo é grande demais depois de aberto.');
        }
        return !entry.name.endsWith('/');
      },
    });
    return new Map(Object.entries(entries));
  } catch (error) {
    throw error instanceof ImportRefusedError ? error : new ImportRefusedError('Não conseguimos abrir este arquivo. Ele pode estar danificado.');
  }
}
