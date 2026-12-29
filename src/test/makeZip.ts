import { strToU8, zipSync } from 'fflate';

/** A zip of text and byte entries by path, for the EPUB and DOCX readers' tests. */
export function makeZip(entries: Readonly<Record<string, string | Uint8Array>>): Uint8Array {
  return zipSync(Object.fromEntries(Object.entries(entries).map(([path, value]) => [path, typeof value === 'string' ? strToU8(value) : value])));
}
