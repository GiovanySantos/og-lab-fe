import { describe, expect, it } from 'vitest';

import { browserUploadStorage, parseStoredUpload } from './uploadStorage';

/** A stand-in for the origin private file system: files are byte arrays written at offsets. */
function fakeStorageManager(options: { readonly writable?: boolean; readonly quota?: number; readonly failEstimate?: boolean } = {}) {
  const files = new Map<string, Uint8Array>();
  const fileHandle = (name: string) => ({
    getFile() {
      const bytes = files.get(name);
      return bytes === undefined
        ? Promise.reject(new DOMException('gone', 'NotFoundError'))
        : Promise.resolve(new File([bytes.slice()], name));
    },
    ...(options.writable === false
      ? {}
      : {
          createWritable() {
            let bytes = new Uint8Array(0);
            return Promise.resolve(new WritableStream<{ type: 'write'; data: Uint8Array; position: number }>({
              write(chunk) {
                const end = chunk.position + chunk.data.length;
                if (end > bytes.length) {
                  const grown = new Uint8Array(end);
                  grown.set(bytes);
                  bytes = grown;
                }
                bytes.set(chunk.data, chunk.position);
              },
              close() {
                files.set(name, bytes);
              },
            }));
          },
        }),
  });
  const directory = {
    getFileHandle(name: string, init?: { create?: boolean }) {
      if (!files.has(name)) {
        if (init?.create !== true) {
          return Promise.reject(new DOMException('missing', 'NotFoundError'));
        }
        files.set(name, new Uint8Array(0));
      }
      return Promise.resolve(fileHandle(name));
    },
    removeEntry(name: string) {
      return files.delete(name) ? Promise.resolve() : Promise.reject(new DOMException('missing', 'NotFoundError'));
    },
  };
  const root = { getDirectoryHandle: () => Promise.resolve(directory) };
  const manager = {
    getDirectory: () => Promise.resolve(root),
    estimate: (): Promise<StorageEstimate> =>
      options.failEstimate === true
        ? Promise.reject(new Error('no estimate'))
        : Promise.resolve(options.quota === undefined ? {} : { quota: options.quota, usage: 100 }),
  };
  return { manager, files };
}

function scopeWith(manager: ReturnType<typeof fakeStorageManager>['manager'] | undefined) {
  return { navigator: { storage: manager }, localStorage: window.localStorage };
}

const record = {
  converted: { width: 1280, height: 720, durationSeconds: 1140, sizeBytes: 3 },
  reservation: { videoId: 'v', partSize: 10, partCount: 1 },
  partsDone: 0,
};

describe('the device storage of a converted video', () => {
  it('writes the video at offsets to a file and reads it back, then removes it with its record', async () => {
    const { manager, files } = fakeStorageManager();
    const storage = browserUploadStorage(scopeWith(manager));
    expect(await storage.supported()).toBe(true);

    const target = await storage.openTarget('r1');
    const writer = target.getWriter();
    await writer.write({ type: 'write', data: new Uint8Array([9, 9, 9]), position: 0 });
    await writer.write({ type: 'write', data: new Uint8Array([1]), position: 0 });
    await writer.close();
    storage.writeRecord('r1', record);

    const file = await storage.readFile('r1');
    expect(new Uint8Array(await (file ?? new Blob()).arrayBuffer())).toEqual(new Uint8Array([1, 9, 9]));
    expect(storage.readRecord('r1')).toEqual(record);

    await storage.remove('r1');
    expect(files.has('r1.mp4')).toBe(false);
    expect(storage.readRecord('r1')).toBeNull();
    expect(await storage.readFile('r1')).toBeNull();
    await expect(storage.remove('r1')).resolves.toBeUndefined();
  });

  it('is not supported without writable files or without a storage manager', async () => {
    expect(await browserUploadStorage(scopeWith(fakeStorageManager({ writable: false }).manager)).supported()).toBe(false);
    expect(await browserUploadStorage(scopeWith(undefined)).supported()).toBe(false);
  });

  it('tells whether the device has room, assuming so when it cannot tell', async () => {
    expect(await browserUploadStorage(scopeWith(fakeStorageManager({ quota: 1000 }).manager)).hasRoomFor(500)).toBe(true);
    expect(await browserUploadStorage(scopeWith(fakeStorageManager({ quota: 1000 }).manager)).hasRoomFor(950)).toBe(false);
    expect(await browserUploadStorage(scopeWith(fakeStorageManager().manager)).hasRoomFor(950)).toBe(true);
    expect(await browserUploadStorage(scopeWith(fakeStorageManager({ failEstimate: true }).manager)).hasRoomFor(950)).toBe(true);
  });

  it('survives a storage that refuses its record', () => {
    const broken = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('full');
      },
      removeItem: () => undefined,
    };
    const storage = browserUploadStorage({ navigator: {}, localStorage: broken });
    expect(() => {
      storage.writeRecord('r', record);
    }).not.toThrow();
    expect(storage.readRecord('r')).toBeNull();
  });

  it('reads back only a record it wrote', () => {
    expect(parseStoredUpload(JSON.stringify(record))).toEqual(record);
    expect(parseStoredUpload(JSON.stringify({ ...record, reservation: null }))).toEqual({ ...record, reservation: null });
    expect(parseStoredUpload(JSON.stringify({ ...record, reservation: { videoId: 1 } }))).toEqual({ ...record, reservation: null });
    expect(parseStoredUpload(null)).toBeNull();
    expect(parseStoredUpload('{')).toBeNull();
    expect(parseStoredUpload('[]')).toBeNull();
    expect(parseStoredUpload(JSON.stringify({ ...record, partsDone: -1 }))).toBeNull();
    expect(parseStoredUpload(JSON.stringify({ ...record, converted: null }))).toBeNull();
    expect(parseStoredUpload(JSON.stringify({ ...record, converted: { ...record.converted, width: 1.5 } }))).toBeNull();
  });
});
