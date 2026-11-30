/** The room's dev server, which the app frames in development and tests. */
export const devLiveRoomOrigin = 'http://127.0.0.1:5174';

/** The part of `import.meta.env` the live class room needs: the app's only `VITE_` variable. */
export interface LiveRoomEnv {
  readonly VITE_LIVE_ROOM_ORIGIN?: string | undefined;
}

/**
 * The live class room's origin, the only peer of the room client, or `null`: then the page
 * sends no join, renders no frame and shows its room failure. The value follows the build
 * check's origin rule (spec T7-M1), repeated here because `config/publicEnv.ts` pulls in
 * `vite` and `node:fs`; the room's `readAppOrigin` mirrors it, and `config/duplicates.test.ts`
 * fails when either drifts. An absent value falls back to the room's dev server in DEV and
 * Vitest only, and the app's own origin is never accepted, since sharing it would undo the
 * isolation. This module is the app's only reader of a `VITE_` variable.
 */
export function readLiveRoomOrigin(env: LiveRoomEnv, appOrigin: string): string | null {
  // Read here, not from `env`, so a production build folds it and drops the dev address.
  const dev = import.meta.env.DEV;
  const value = env.VITE_LIVE_ROOM_ORIGIN ?? '';
  const origin = value.trim() === '' ? (dev ? devLiveRoomOrigin : null) : checkedOrigin(value, dev);

  return origin === appOrigin ? null : origin;
}

const devHosts: readonly string[] = ['127.0.0.1', '[::1]'];

function checkedOrigin(value: string, dev: boolean): string | null {
  if (!URL.canParse(value)) {
    return null;
  }

  const url = new URL(value);
  // Equal to its own origin: no path, trailing slash, query, hash or credentials.
  const exact = url.origin === value;
  const allowed = dev
    ? (url.protocol === 'http:' || url.protocol === 'https:') && devHosts.includes(url.hostname)
    : url.protocol === 'https:' && !isLocalHost(url.hostname);

  return exact && allowed ? value : null;
}

/** Loopback names and addresses, plus the unspecified ones, which also reach this machine. */
function isLocalHost(hostname: string): boolean {
  return (
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    /^127\.\d+\.\d+\.\d+$/.test(hostname) ||
    hostname === '0.0.0.0' ||
    hostname === '[::1]' ||
    hostname === '[::]' ||
    /^\[::ffff:7f[0-9a-f]{2}:[0-9a-f]{1,4}\]$/.test(hostname)
  );
}
