// `npm run test:dist`: run by `check` after both builds, with Node's own type stripping.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import { type BuiltFile, auditBuild, auditHostingHeaders, auditPublicChunks, auditRoomHeaders } from './distAudit.ts';

const appDir = dirname(dirname(fileURLToPath(import.meta.url)));
// `_headers` has no extension: the headers Cloudflare sends with the app and with the room.
const textFiles = /(?:\.(?:html|js|mjs|css|json|svg|txt|map|webmanifest)|^_headers)$/;

function builtFiles(dir: string): BuiltFile[] {
  if (!existsSync(dir)) {
    throw new Error(`${dir} does not exist: build the app and the room first.`);
  }
  return readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((path) => textFiles.test(path) && statSync(join(dir, path)).isFile())
    .map((path) => ({ fileName: path.split(sep).join('/'), text: readFileSync(join(dir, path), 'utf8') }));
}

const app = builtFiles(join(appDir, 'dist'));
const room = builtFiles(join(appDir, 'room', 'dist'));
const problems = [
  ...auditBuild('dist', app, true),
  ...auditHostingHeaders('dist', app),
  ...auditPublicChunks('dist', app),
  ...auditBuild('room/dist', room, false),
  ...auditRoomHeaders('room/dist', room),
];

if (problems.length > 0) {
  console.error(`test:dist found ${String(problems.length)} problem(s):\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
console.log(`test:dist: ${String(app.length)} files in dist/ and ${String(room.length)} in room/dist/, no problem found.`);
