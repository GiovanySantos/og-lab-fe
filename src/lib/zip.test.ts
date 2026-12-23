import { describe, expect, it } from 'vitest';

import { crc32, zipStored } from './zip';

/** Reads a stored archive back from its central directory, as an unzip tool would. */
function readArchive(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const end = bytes.length - 22;
  expect(view.getUint32(end, true)).toBe(0x06054b50);
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  const decoder = new TextDecoder();
  const files: { name: string; data: Uint8Array; flags: number; method: number; time: number; date: number }[] = [];

  for (let index = 0; index < count; index += 1) {
    expect(view.getUint32(at, true)).toBe(0x02014b50);
    const nameLength = view.getUint16(at + 28, true);
    const size = view.getUint32(at + 20, true);
    const crc = view.getUint32(at + 16, true);
    const local = view.getUint32(at + 42, true);
    expect(view.getUint32(local, true)).toBe(0x04034b50);
    const localName = view.getUint16(local + 26, true);
    const start = local + 30 + localName + view.getUint16(local + 28, true);
    const data = bytes.slice(start, start + size);
    expect(crc32(data)).toBe(crc);
    files.push({
      name: decoder.decode(bytes.slice(at + 46, at + 46 + nameLength)),
      data,
      flags: view.getUint16(at + 8, true),
      method: view.getUint16(at + 10, true),
      time: view.getUint16(at + 12, true),
      date: view.getUint16(at + 14, true),
    });
    at += 46 + nameLength;
  }
  return files;
}

describe('crc32', () => {
  it('matches the IEEE check value', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
    expect(crc32(new Uint8Array())).toBe(0);
  });
});

describe('zipStored', () => {
  it('stores each file as it came, with UTF-8 names and the local date', async () => {
    const when = new Date(2026, 11, 22, 14, 30, 58);
    const json = new TextEncoder().encode('{"format":"oglab-export/1"}');
    const image = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 255]);
    const blob = zipStored(
      [
        { name: 'dados.json', data: json },
        { name: 'imagens/ação.png', data: image },
      ],
      when,
    );

    expect(blob.type).toBe('application/zip');
    const files = readArchive(new Uint8Array(await blob.arrayBuffer()));
    expect(files.map(({ name }) => name)).toEqual(['dados.json', 'imagens/ação.png']);
    expect(Array.from(files[0]?.data ?? [])).toEqual(Array.from(json));
    expect(Array.from(files[1]?.data ?? [])).toEqual(Array.from(image));
    expect(files.every(({ flags, method }) => flags === 0x0800 && method === 0)).toBe(true);
    expect(files[0]?.time).toBe((14 << 11) | (30 << 5) | 29);
    expect(files[0]?.date).toBe(((2026 - 1980) << 9) | (12 << 5) | 22);
  });

  it('keeps a date ZIP cannot hold within its range, and an empty archive valid', async () => {
    const early = readArchive(new Uint8Array(await zipStored([{ name: 'a', data: new Uint8Array([1]) }], new Date(1970, 0, 1)).arrayBuffer()));
    expect(early[0]?.date).toBe((0 << 9) | (1 << 5) | 1);
    expect(readArchive(new Uint8Array(await zipStored([], new Date()).arrayBuffer()))).toEqual([]);
  });
});
