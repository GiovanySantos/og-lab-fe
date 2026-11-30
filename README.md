# og-lab-fe
OG Lab social media project

## Requirements

- Node.js 24.15.0 or later (`.nvmrc` selects 24), or Node.js 22 from 22.22.2 on. This is the `engines` range of `package.json`: `^22.22.2 || >=24.15.0`.
- npm.

## Getting started

```sh
npm install
npm run dev
```

Open `http://127.0.0.1:5173`. The dev server listens only there, with `strictPort`: when port 5173 is taken it stops instead of moving, because the live class room and og-lab-be's `APP_ORIGIN` trust that exact origin (see [The live class room](#the-live-class-room)). Every page except `/entrar` needs a session, so the app first shows the login page; after signing in, `/` redirects to `/academia`.

The app talks only to og-lab-be, on its own origin: the session routes (`/session`), the staff routes (`/admin`) and the academy (`/academy`). It holds no Supabase value. The refresh token lives only in og-lab-be's httpOnly cookie and the access token only in the app's memory; a reload restores the session through `POST /session/refresh` while «Verificando acesso…» shows.

With `npm run dev`, [MSW](https://mswjs.io) serves every contract: `contracts/session/v1/` (with a cookie jar held in the mock, never `document.cookie`), `contracts/admin/v1/`, `contracts/academy/v1/` and the live v1 join from `contracts/live/v1/`. Any e-mail and password sign in as Ana Souza, a student; `bruno.lima@example.com` signs in as Bruno Lima, an admin at his first sign-in, who goes to `/trocar-senha` and then to «Gestão»; Carla Mendes and `daniel.rocha@example.com` are inactive and get the sign-in error. The mocks keep their state in the page's memory, so a reload starts the scenario again.

Each endpoint takes a scenario from the address when the app starts; after the redirect to `/entrar`, the `voltar` parameter keeps it. For example `http://127.0.0.1:5173/academia?courses=empty&liveClasses=error`:

| Parameter | Values | What it does |
|---|---|---|
| `courses`, `liveClasses` | `default`, `empty`, `error` | The academy sections |
| `login` | `default`, `invalid-credentials`, `invalid-input`, `rate-limited`, `forbidden`, `unavailable` | The answer to the sign-in |
| `session` | `default`, `expired`, `remember`, `must-change`, `restore-failed` | `default`: no cookie, so the login page. `expired`: every refresh and API call answers 401, so the first call after signing in ends the session. `remember`: Ana's remembered cookie is there, so the start (and «Tentar novamente») restores her session. `must-change`: Bruno's cookie, with his password change pending. `restore-failed`: a cookie whose refresh answers 503, so «Não foi possível verificar seu acesso agora.» shows until a sign-in replaces it |
| `admin` | `default`, `error`, `forbidden` | The staff routes: `error` answers 503 everywhere, `forbidden` 403 |
| `liveJoin` | `default`, `forbidden`, `not-found`, `not-live`, `rate-limited`, `unavailable` | The answer to «Entrar na aula» on a live class page, one per fixture of `contracts/live/v1/`, headers included |
| `meeting` | `default`, `waiting`, `load-fail`, `join-fail`, `expired`, `closed` | Replaces the room with a fake that plays this scenario after the join, so the page's states show without the room or Zoom |

MSW logs the requests it mocks in the browser console, the sign-in and the password change included, so the typed password shows there. Against og-lab-be (below) the worker logs nothing.

## Against og-lab-be

`npm run dev:be` (Vite's mode `be`, read only by `src/main.tsx`) leaves every backend route to og-lab-be: the dev server's proxy forwards `/session`, `/admin` and `/academy` (the one key `^/(session|admin|academy)(/|\?|$)`, so `/gestao` and `/sessions` stay with the app) to `http://127.0.0.1:3000`, keeping the browser's `Origin` and adding no `X-Forwarded-*` header. MSW then serves only the courses, which og-lab-be has no route for yet; it asks the backend whether the Bearer may read the academy, through `GET /academy/live-classes`, and fails closed.

1. Start og-lab-be as its README says (`NODE_ENV=development npm run watch`, with `APP_ORIGIN=http://127.0.0.1:5173` and the local secret key in its `.env`), after its local Supabase.
2. Run `npm run dev:be` and sign in with an account of the local Supabase.

`.env.development.local` is no longer used: the app reads no Supabase value.

## The live class room

A live class page (`/academia/aula-ao-vivo/<id>`, from «Ver aula ao vivo» or «Ver detalhes» on a card) opens Zoom in a frame once the person clicks «Entrar na aula» there. Zoom's code runs only in the room, a separate package in `room/` with its own dependencies, served from its own origin. To try the page against the room, run its dev server beside the app's, in a second terminal:

```sh
npm --prefix room ci
npm --prefix room run dev
```

The room serves on `http://127.0.0.1:5174`, also with `strictPort`, and accepts messages only from `http://127.0.0.1:5173`, so open the app at that address, not at `localhost`. Without the room's server, «Entrar na aula» ends after 15 s in «Não foi possível abrir a sala da aula neste navegador.». With the mocked join the room gets the fixture's fictitious signature, which Zoom refuses; a real join needs og-lab-be, the local Supabase and a Zoom test meeting (spec `docs/specs/live-class-zoom.md`, criterion 19). To see the page's states without the room, add `meeting=` to the address (table above).

The two dev origins differ only by port, so they are one site to the browser: storage stays apart, but cookies are shared. The session cookie still stays with the app: `Path=/session` and `HttpOnly` keep the room from reading or receiving it. Production isolation comes from the hosting premises in the specs, not from this setup.

For the browser spike only, `ROOM_CSP_EVAL=wasm npm --prefix room run dev` serves the room with `'wasm-unsafe-eval'` instead of `'unsafe-eval'` in its CSP, to test whether Zoom runs without `eval` (spec, offline spike item 4 and online item 8). It changes nothing else and never reaches a build. Never put a `VITE_` name in a command's environment this way: both guards read the process environment.

Production builds do not include the mocks.

## Environment variables

Production builds read exactly one variable, public by design (see `.env.example`):

| Name | Value |
|---|---|
| `VITE_LIVE_ROOM_ORIGIN` | The live class room's origin, such as `https://room.example`: https, a host that is not this machine, and nothing after the host and port |

A build without it passes, and its live class page cannot open the room; development and tests use `http://127.0.0.1:5174` when it is empty. The room's origin is never the app's own. The room reads the app's origin from its own variable, `VITE_APP_ORIGIN` in `room/.env.example`; each name goes only into its own package's env file or build step, never exported at job level.

`config/publicEnv.ts` fails the build, the dev server and the tests on any other `VITE_` name (from `.env` files or the process environment, the old `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` included), a Vite `envPrefix` other than `VITE_`, and a `VITE_LIVE_ROOM_ORIGIN` that is not exactly an origin (a path, a trailing slash, a query, a hash or credentials), that is not https on a non-loopback host in a build, or that is not `127.0.0.1` or `[::1]` on the dev server and in tests; an empty value counts as not set. No message prints a value. The build also fails when a text file it writes to `dist/` contains `sb_secret_`, `sb_publishable_` or a JWT-shaped string: the bundle, `index.html` and the files copied from `public/`. No Supabase key of any kind ships in a client.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Development server on `http://127.0.0.1:5173`, with every contract mocked |
| `npm run dev:be` | The same server against og-lab-be on `127.0.0.1:3000`, only the courses mocked |
| `npm --prefix room run dev` | The live class room's development server on `http://127.0.0.1:5174` (after `npm --prefix room ci`) |
| `npm run build` | Type-check and production build into `dist/` |
| `npm run build:room` | The room's type-check and production build into `room/dist/`, with its own secret scan |
| `npm run preview` | Serve the production build in `dist/` on `http://127.0.0.1:5173` (see below) |
| `npm --prefix room run preview` | Serve the room's build in `room/dist/` on `http://127.0.0.1:5174` |
| `npm run typecheck` | TypeScript checks |
| `npm run lint` | ESLint with no warnings allowed; `room/` has its own (`npm --prefix room run lint`) |
| `npm test` | Vitest, once |
| `npm run test:watch` | Vitest in watch mode |
| `npm run test:dist` | The static audit of `dist/` and `room/dist/` (spec `docs/specs/auth-layer.md`, criterion 37): no inline script or style, event-handler attribute or `javascript:` URL in the HTML, every script and stylesheet from the same origin, no `data:` font, no `eval(` or `new Function(` in the app's chunks, no Supabase key or JWT-shaped string. Run it after both builds |
| `npm run check` | Lint, type-check, tests and build of the app, then the room's install (`--ignore-scripts`: the SDK's postinstall only prints a notice), lint, type-check, tests and build, then `test:dist` |

`npm run preview` serves `dist/` on `http://127.0.0.1:5173` with `strictPort`, the dev server's own origin, which the room and og-lab-be's `APP_ORIGIN` trust; stop the dev server first. Vite runs it as a `serve` command in `production` mode, so:

- it sends the app's whole versioned CSP (`config/securityHeaders.ts`: everything from `'self'`, images also from `data:`, frames only from the room, nothing framing the app, no `'unsafe-inline'`, `'unsafe-eval'` or wildcard), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY` and `Referrer-Policy: no-referrer`; the dev server keeps only the CSP's `frame-src` and `frame-ancestors`, since React Refresh needs an inline script there. Hosting copies these values later;
- it inherits the dev server's proxy, so the session, staff and academy routes reach og-lab-be on port 3000; the build has no mocks, so the courses section shows its error until the backend has a courses route;
- the public-variable guard applies its development rules: a `VITE_LIVE_ROOM_ORIGIN` must be loopback or preview refuses to start, and the CSP's `frame-src` names that value or the room's dev server.

To try the built app with the built room (the validation round of the auth layer spec, «The round on preview»): build the app with `VITE_LIVE_ROOM_ORIGIN=http://127.0.0.1:5174` and serve it with `npm run preview`; build the room with `VITE_APP_ORIGIN=http://127.0.0.1:5173` and serve it with `npm --prefix room run preview`, which sends the room's CSP without the dev server's socket.

## Dependencies

- `typescript` is pinned to patch releases (`~6.0.3`): TypeScript minor releases can change type checking, and `typescript-eslint` 8.74 supports TypeScript only below 6.1 (`>=4.8.4 <6.1.0`). Move both together once `typescript-eslint` accepts a newer TypeScript.
- The app's TypeScript projects check library declarations too (`skipLibCheck: false`) since `@supabase/auth-js`, whose declarations clashed with TypeScript 6's DOM library, left with the auth layer.
- `room/tsconfig.app.json` sets `skipLibCheck: true`: `@zoom/meetingsdk` 6.10.5's `index.d.ts` declares `startScreenShare`, `setActiveSpeaker` and `mirrorVideo` without a return type, which strict mode rejects (TS7010). The room's own code is still checked against those declarations, and `room/tsconfig.node.json` keeps it false. Re-check on every SDK upgrade.

## Documentation

- [Design system](docs/design-system.md): tokens, type, components, states and the accessibility rules they follow.
- [Decision log](docs/decisions.md): dated decisions with who made them, including the academy v1 contract conventions and what is still open.
- [Login and session decisions](docs/decisions.md#2026-11-28-slice-2-is-login-and-session): the entries of 2026-11-28 and 2026-11-29. The closed login spec stays in git history: `git show 5615f43:docs/specs/auth-login.md`.
- [Authentication layer spec](docs/specs/auth-layer.md): the session through og-lab-be, «Gestão», roles and the live class rule, the protections and the release gate.
- [Live class spec](docs/specs/live-class-zoom.md): the embedded Zoom class, the room, the handshake and the page's states.
- Contracts: the fixtures in `contracts/academy/v1/`, `contracts/session/v1/`, `contracts/admin/v1/`, `contracts/auth/v1/` (the shared 401 and the pending password change's 403) and `contracts/live/v1/`, one per endpoint response and scenario, each folder with its README where it has one.
