import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { roomFixedHeaders, roomStrictTransportSecurity } from '../room/config/roomHeaders.ts';
import { fixedSecurityHeaders, strictTransportSecurity } from './baseHeaders.ts';

// From the string, so Vitest's jsdom URL never reaches node:url.
const appDir = dirname(dirname(fileURLToPath(import.meta.url)));

function source(path: string): string {
  return readFileSync(join(appDir, path), 'utf8');
}

/**
 * A top-level function, up to its closing brace at the start of a line, or a constant, up to
 * the first line that ends with a semicolon. Comments and blank lines are left out, so only
 * code is compared.
 */
function declaration(text: string, name: string): string {
  const fn = new RegExp(`^(?:export )?function ${name}\\([\\s\\S]*?^\\}`, 'm');
  const constant = new RegExp(`^(?:export )?const ${name}\\b[\\s\\S]*?;$`, 'm');
  const found = (fn.exec(text) ?? constant.exec(text))?.[0];

  if (found === undefined) {
    throw new Error(`${name} is missing`);
  }
  return found
    .split('\n')
    .map((line) => line.replace(/\s*\/\/.*$/, ''))
    .filter((line) => line.trim() !== '')
    .join('\n');
}

/** The names that differ between the app's reader and the room's mirror, made equal. */
function neutralNames(text: string, names: Readonly<Record<string, string>>): string {
  return Object.entries(names).reduce((result, [from, to]) => result.replace(new RegExp(`\\b${from}\\b`, 'g'), to), text);
}

/**
 * The room cannot import the app's guard (it pulls in the root's `vite`) nor the app's reader
 * (it lives in the app's source), so each has a copy; this test fails as soon as a copy drifts
 * (CR-L6).
 */
describe('the copies shared by the app and the room', () => {
  const appGuard = source('config/publicEnv.ts');
  const roomGuard = source('room/config/publicChecks.ts');

  it.each(['checkPublicOrigin', 'isLocalHost', 'serveHosts', 'secretPatterns', 'findSecrets', 'publicEnvPrefix'])(
    "keeps the guards' %s identical",
    (name) => {
      expect(declaration(roomGuard, name)).toBe(declaration(appGuard, name));
    },
  );

  const appReader = source('src/features/auth/authConfig.ts');
  const roomReader = source('room/src/roomConfig.ts');

  it.each(['checkedOrigin', 'isLocalHost', 'devHosts'])("keeps the readers' %s identical", (name) => {
    expect(declaration(roomReader, name)).toBe(declaration(appReader, name));
  });

  it('keeps readLiveRoomOrigin and readAppOrigin the same function under their own names', () => {
    const app = neutralNames(declaration(appReader, 'readLiveRoomOrigin'), {
      readLiveRoomOrigin: 'READER',
      LiveRoomEnv: 'ENV',
      VITE_LIVE_ROOM_ORIGIN: 'NAME',
      devLiveRoomOrigin: 'DEV_ORIGIN',
      appOrigin: 'OWN_ORIGIN',
    });
    const room = neutralNames(declaration(roomReader, 'readAppOrigin'), {
      readAppOrigin: 'READER',
      RoomEnv: 'ENV',
      VITE_APP_ORIGIN: 'NAME',
      devAppOrigin: 'DEV_ORIGIN',
      roomOrigin: 'OWN_ORIGIN',
    });

    expect(room).toBe(app);
  });

  it('reads every isLocalHost the same in all four places', () => {
    const copies = [appGuard, roomGuard, appReader, roomReader].map((text) => declaration(text, 'isLocalHost'));

    expect(new Set(copies).size).toBe(1);
  });

  const appCrawlers = source('config/crawlers.ts');
  const roomCrawlers = source('room/config/crawlers.ts');

  it.each(['robotsDirective', 'robotsMeta'])("keeps the crawler directive's %s identical", (name) => {
    expect(declaration(roomCrawlers, name)).toBe(declaration(appCrawlers, name));
  });

  it('serves the same robots.txt from the app and the room', () => {
    expect(source('room/public/robots.txt')).toBe(source('public/robots.txt'));
  });

  it('keeps the room headers the app ones, without X-Frame-Options and with the room Permissions-Policy', () => {
    const { 'X-Frame-Options': frameOptions, 'Permissions-Policy': appPermissions, ...shared } = fixedSecurityHeaders;
    const { 'Permissions-Policy': roomPermissions, ...roomShared } = roomFixedHeaders;

    expect(frameOptions).toBe('DENY');
    expect(roomShared).toEqual(shared);
    expect(roomStrictTransportSecurity).toBe(strictTransportSecurity);
    // The room keeps the camera, the microphone and the screen for itself; the rest is off, as on
    // the app, which keeps only the microphone, for Canais.
    expect(roomPermissions.replace(/=\(self\)/g, '=()')).toBe(appPermissions.replace(/=\(self\)/g, '=()'));
  });
});
