import { isRecord } from '../../../../lib/json';
import type { UploadReservation } from '../../api/recordedCoursesContract';
import type { ConversionResult, PositionedWrite } from './videoConverter';

/**
 * Where an approved request's converted video waits until it is sent, and how far its upload
 * went, so a reload goes on from the next part (reading 13). The video is a file of the origin
 * private file system (OPFS), never held in memory; the small record beside it lives in
 * `localStorage`. Nothing here leaves the device.
 */
export interface StoredUpload {
  readonly converted: ConversionResult & { readonly sizeBytes: number };
  /** The reservation the parts went to, `null` before one. */
  readonly reservation: UploadReservation | null;
  /** The parts that arrived, from 1, in order. */
  readonly partsDone: number;
}

export interface UploadStorage {
  /** Whether this browser offers the origin private file system with writable files. */
  supported(): Promise<boolean>;
  /** Whether the device has room for `bytes` more. */
  hasRoomFor(bytes: number): Promise<boolean>;
  /** A fresh, empty file for the request's converted video. */
  openTarget(requestId: string): Promise<WritableStream<PositionedWrite>>;
  /** The request's converted video, or `null` when there is none. */
  readFile(requestId: string): Promise<File | null>;
  /** Deletes the request's video and record. */
  remove(requestId: string): Promise<void>;
  readRecord(requestId: string): StoredUpload | null;
  writeRecord(requestId: string, record: StoredUpload): void;
}

const directoryName = 'academia-envios';
const recordPrefix = 'oglab-academia-envio:';

function fileName(requestId: string): string {
  return `${requestId}.mp4`;
}

/** The parts of OPFS read here, so the tests can stand in for it. */
interface FileHandleLike {
  getFile(): Promise<File>;
  createWritable?: ((options?: { keepExistingData?: boolean }) => Promise<WritableStream<PositionedWrite>>) | undefined;
}

interface DirectoryLike {
  getFileHandle(name: string, options?: { create?: boolean }): Promise<FileHandleLike>;
  removeEntry(name: string): Promise<void>;
}

interface StorageWindow {
  readonly navigator: {
    readonly storage?:
      | {
          getDirectory(): Promise<{ getDirectoryHandle(name: string, options?: { create?: boolean }): Promise<DirectoryLike> }>;
          estimate(): Promise<StorageEstimate>;
        }
      | undefined;
  };
  readonly localStorage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
}

function isWholeNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function readReservation(value: unknown): UploadReservation | null {
  if (!isRecord(value)) {
    return null;
  }
  const { videoId, partSize, partCount } = value;
  return typeof videoId === 'string' && isWholeNumber(partSize) && isWholeNumber(partCount)
    ? { videoId, partSize, partCount }
    : null;
}

function readConverted(value: unknown): StoredUpload['converted'] | null {
  if (!isRecord(value)) {
    return null;
  }
  const { width, height, durationSeconds, sizeBytes } = value;
  return isWholeNumber(width) && isWholeNumber(height) && isWholeNumber(durationSeconds) && isWholeNumber(sizeBytes)
    ? { width, height, durationSeconds, sizeBytes }
    : null;
}

/** The stored record, or `null` when there is none or it is not one this code wrote. */
export function parseStoredUpload(text: string | null): StoredUpload | null {
  if (text === null) {
    return null;
  }
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isRecord(value)) {
    return null;
  }
  const converted = readConverted(value['converted']);
  const partsDone = value['partsDone'];
  if (converted === null || !isWholeNumber(partsDone)) {
    return null;
  }
  return { converted, reservation: readReservation(value['reservation']), partsDone };
}

/** The browser's storage: OPFS for the video, `localStorage` for the record. */
export function browserUploadStorage(scope: StorageWindow = window): UploadStorage {
  const directory = async () => {
    const storage = scope.navigator.storage;
    if (storage === undefined) {
      throw new Error('No storage manager');
    }
    const root = await storage.getDirectory();
    return root.getDirectoryHandle(directoryName, { create: true });
  };

  return {
    async supported() {
      try {
        const handle = await (await directory()).getFileHandle('.probe', { create: true });
        const writable = typeof handle.createWritable === 'function';
        await (await directory()).removeEntry('.probe');
        return writable;
      } catch {
        return false;
      }
    },
    async hasRoomFor(bytes) {
      try {
        const estimate = await scope.navigator.storage?.estimate();
        if (estimate?.quota === undefined) {
          return true;
        }
        return estimate.quota - (estimate.usage ?? 0) > bytes;
      } catch {
        return true;
      }
    },
    async openTarget(requestId) {
      const handle = await (await directory()).getFileHandle(fileName(requestId), { create: true });
      if (handle.createWritable === undefined) {
        throw new Error('No writable files');
      }
      return handle.createWritable({ keepExistingData: false });
    },
    async readFile(requestId) {
      try {
        const handle = await (await directory()).getFileHandle(fileName(requestId));
        return await handle.getFile();
      } catch {
        return null;
      }
    },
    async remove(requestId) {
      scope.localStorage.removeItem(recordPrefix + requestId);
      try {
        await (await directory()).removeEntry(fileName(requestId));
      } catch {
        // Nothing stored, or already gone.
      }
    },
    readRecord(requestId) {
      try {
        return parseStoredUpload(scope.localStorage.getItem(recordPrefix + requestId));
      } catch {
        return null;
      }
    },
    writeRecord(requestId, record) {
      try {
        scope.localStorage.setItem(recordPrefix + requestId, JSON.stringify(record));
      } catch {
        // Without the record a reload starts the upload again from its first part.
      }
    },
  };
}
