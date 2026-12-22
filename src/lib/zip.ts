/**
 * A ZIP archive of stored (uncompressed) files, built in the browser with no dependency: the
 * export of one's own data (contracts/profile/v1, reading 11) bundles its JSON and its images,
 * which are already compressed, so storing them loses nothing. Names are UTF-8 (flag bit 11);
 * sizes stay under the 4 GB of plain ZIP, far above an account's files.
 */
export interface ZipEntry {
  readonly name: string;
  readonly data: Uint8Array;
}

const crcTable: readonly number[] = Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1) {
    value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  }
  return value >>> 0;
});

/** The CRC-32 (IEEE 802.3) a ZIP header carries for each file. */
export function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of data) {
    crc = (crcTable[(crc ^ byte) & 0xff] ?? 0) ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/** The MS-DOS time and date of `when`, in local time, as ZIP headers keep them. */
function dosTime(when: Date): { readonly time: number; readonly date: number } {
  const year = Math.min(Math.max(when.getFullYear(), 1980), 2107);
  return {
    time: (when.getHours() << 11) | (when.getMinutes() << 5) | Math.floor(when.getSeconds() / 2),
    date: ((year - 1980) << 9) | ((when.getMonth() + 1) << 5) | when.getDate(),
  };
}

function header(size: number, write: (view: DataView) => void): Uint8Array {
  const bytes = new Uint8Array(size);
  write(new DataView(bytes.buffer));
  return bytes;
}

/** One archive holding `entries` in order, every one stored and dated `when`. */
export function zipStored(entries: readonly ZipEntry[], when: Date): Blob {
  const encoder = new TextEncoder();
  const { time, date } = dosTime(when);
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const name = encoder.encode(entry.name);
    const crc = crc32(entry.data);
    const size = entry.data.length;
    const common = (view: DataView, at: number) => {
      view.setUint16(at, 20, true); // version needed: 2.0
      view.setUint16(at + 2, 0x0800, true); // UTF-8 names
      view.setUint16(at + 4, 0, true); // stored
      view.setUint16(at + 6, time, true);
      view.setUint16(at + 8, date, true);
      view.setUint32(at + 10, crc, true);
      view.setUint32(at + 14, size, true);
      view.setUint32(at + 18, size, true);
      view.setUint16(at + 22, name.length, true);
      view.setUint16(at + 24, 0, true); // no extra field
    };
    const local = header(30, (view) => {
      view.setUint32(0, 0x04034b50, true);
      common(view, 4);
    });
    central.push(
      header(46, (view) => {
        view.setUint32(0, 0x02014b50, true);
        view.setUint16(4, 20, true); // made by: 2.0
        common(view, 6);
        view.setUint32(42, offset, true);
      }),
      name,
    );
    parts.push(local, name, entry.data);
    offset += local.length + name.length + size;
  }

  const centralSize = central.reduce((total, part) => total + part.length, 0);
  const end = header(22, (view) => {
    view.setUint32(0, 0x06054b50, true);
    view.setUint16(8, entries.length, true);
    view.setUint16(10, entries.length, true);
    view.setUint32(12, centralSize, true);
    view.setUint32(16, offset, true);
  });

  const all = [...parts, ...central, end];
  return new Blob(all.map((part) => new Uint8Array(part)), { type: 'application/zip' });
}
