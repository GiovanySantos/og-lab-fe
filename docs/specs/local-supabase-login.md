# Local Supabase login (development)

- Date: 2026-11-28. Frontend branch `fe/dev-local-supabase`, from `feat/academia-og` 0b6bb08; it is integrated into `feat/academia-og` only after validation round `oglab-2026-11-28` closes. Backend branch `feat/local-supabase-seed`, from og-lab-be `origin/main` 6ca0d61 (worktree `be-local-seed`).
- Sources: the login spec, in git history since its slice closed (`git show 5615f43:docs/specs/auth-login.md`: criteria 11, 18, 19 and 21, the MSW mock rules; its decisions start at [Slice 2 is login and session](../decisions.md#2026-11-28-slice-2-is-login-and-session)), [decision log](../decisions.md), og-lab-be `AGENTS.md`, its dependency ledger and its unmerged branch `origin/feat/server-logging-dev-watch`.
- Review: an independent review of this spec (2026-11-28: 0 Blocker, 1 High, 8 Medium, 7 Low) is applied in full below. The code review of the frontend branch (2026-11-28: 0 Blocker, 0 High, 2 Medium, 5 Low) amends the frontend files table, F4, F5, F7, F8 and B3.

## Goal

When the backend's local Supabase is running, a developer runs the frontend in development with the two `VITE_SUPABASE_*` values set and signs in as `default@example.com` with the password `123@Mudar`. A wrong password shows «E-mail ou senha incorretos.». When neither value is set, development behaves exactly as it does today: MSW auth accepts any credentials.

## Decisions

- **2026-11-28, owner.** The user exists only on the local Supabase. The scope is the seed plus the app signing in to it. The backend part goes on a new branch from `origin/main` 6ca0d61.
- **2026-11-28, owner: who runs the local stack (an exception for oglab only).** The shell-agent runs `npm run db:start:local` once in the backend worktree. On a fresh volume, the first start applies the migrations and the seed. It then runs B4's curl checks and leaves the stack up for the owner's browser validation (F1). It never runs `db reset`, `stop --no-backup` or any command that deletes or recreates a volume, and it touches no other volume. Docker runs outside the sandbox once per command, and only after a denied socket. Before the start, `docker volume ls` must show no volume named for `og-lab-be`. If one exists (for example from the other branch's stack, which has the same `project_id`), the shell-agent stops and reports, because the seed would not run on it.
- **2026-11-28, owner: one restart, widening the exception above (oglab only).** To apply the `config.toml` fix of `[auth.email] enable_signup` (see the backend files below), the shell-agent restarts the og-lab-be local stack ONE time: `supabase stop` without `--no-backup`, which keeps the volumes, the database and the seeded user, and then `npm run db:start:local`. B4's checks follow. `--no-backup`, `db reset` and any deletion of a volume stay barred.
- **2026-11-28, Tech Lead.** These choices are taken, and the sections below write them out: the backend's CLI pin, `config.toml` edits, seed shape and guard, scripts and README warning; the frontend's rule for choosing the auth source, the loopback-only URL, MSW in local mode, where the values live and the docs.
- **Supersedes, for development with both values only,** these statements of the login spec: line 57 (the spec default «Development and tests always use the mock configuration»), criterion 18 at line 155 («In development and tests, the mock URL and key are always used»), criterion 21 (in local mode a live token is one the local GoTrue accepts, not one the auth mock issued), line 356 (`readAuthConfig` returns `mockAuthConfig` whenever DEV is true) and line 479 (the mock configuration in development even with values set). Line 527 still holds, because «Sair» revokes with `scope: 'local'` (`authClient.ts:118`). Line 525's follow-up is met for the local stack only. Tests keep the mock, because Vitest runs in mode `test` and never loads `.env.development.local`. The Tech Lead writes the `decisions.md` entry when the batch closes.
- **Spec defaults (react-specialist), argued below:** `config/publicEnv.ts` stays byte-identical, and the loopback rule is checked at runtime; the academy mock fails closed; the `/user` check has no cache; `[api]` stays enabled; the seed carries a guard on the CLI's default JWT secret.

## Backend (og-lab-be)

No change under `src/`. Files:

- `package.json` and `package-lock.json`: `supabase` is pinned to exactly `2.122.1`, with no caret. That version is npm's `v2.stable` tag, published 2026-11-02. npm's `latest` is 3.4.0 (2026-11-24), which is outside the 2.x line chosen.
- `docs/dependency-decisions.md`: a new `DD-002` record with every field the ledger requires: scope, version, reason, alternatives (3.x, a global install, `npx` without a pin), validation and when to revisit. It also carries:
  - the source of the tag, `https://registry.npmjs.org/-/package/supabase/dist-tags`. Its compatibility impact: 2.122.1 satisfies the other branch's `^2.121.0`, so both branches keep one 2.x line. A move to 3.x is its own decision, and the seed's guard hash must be checked again on any CLI upgrade;
  - the dependency path: `supabase` pulls the platform package `@supabase/cli-<os>-<cpu>` from `optionalDependencies`, with no postinstall download, plus `jose` and `eciesjs`. On Linux x64 that is about 65 MB to download and about 154 MB unpacked;
  - the other branch's range, `^2.121.0`, and why the exact pin is kept here.
- `supabase/config.toml` and `supabase/.gitignore`: written by that CLI's `npx supabase init`, with no IDE settings. After that, only these edits:
  - `project_id = "og-lab-be"`, because init writes the folder name. It matches the other branch on purpose, so both run the same local stack;
  - `[auth] enable_signup = false`, which alone closes signup; `[auth.email] enable_signup` stays `true`, as the template ships it. Corrected 2026-11-28: on the running stack, `false` there disabled the e-mail provider (422 `email_provider_disabled`), so the backend config is fixed. `[auth.email] enable_confirmations = false`; `[auth] enable_anonymous_sign_ins = false`;
  - `site_url = "http://127.0.0.1:5173"` and `additional_redirect_urls = ["http://127.0.0.1:5173"]`;
  - `[db.seed] enabled = true` with `sql_paths = ["./seed.sql"]`;
  - `enabled = false` for `[realtime]`, `[studio]`, `[local_smtp]`, `[storage]`, `[edge_runtime]` and `[analytics]`.

  The 2.122.1 template already ships the seed, confirmation and anonymous values above; they stay, stated on purpose. `[db]`, `[auth]` and `[api]` stay enabled. The gateway (Kong, port 54321) runs whatever `[api]` says. `[api]` is kept for PostgREST, which the other branch's REST adapter will need. The expected containers are Postgres, Kong, GoTrue and PostgREST.
- `supabase/seed.sql`, which opens with a header comment saying «local development only: never run against a hosted project». Then comes one `do $$ … $$` block:
  - **The guard, first.** It raises an exception unless `encode(extensions.digest(coalesce(current_setting('app.settings.jwt_secret', true), ''), 'sha256'), 'hex')` equals `a064b502e61d27e94b8717290e5e1b32e36720e9fbdf952ec81a84c07128cb37`. That is the sha256 of CLI 2.122.1's default local JWT secret. The CLI's bootstrap sets the setting with `ALTER DATABASE postgres SET "app.settings.jwt_secret"`, using the configured secret or that default. This was checked by reading the pinned binary's strings. The file holds the hash, never the secret.
  - **The inserts follow inside the same block,** so a runner that goes on after an error (psql without `ON_ERROR_STOP`, say) still cannot insert without passing the guard. Both inserts use `on conflict do nothing` with no target, which also covers `users_email_partial_key`. That clause is only defensive.
  - **The user, in `auth.users`,** with the fixed id `00000000-0000-4000-8000-000000000001`:
    - `instance_id` all zeros; `aud` and `role` `authenticated`; `email` `default@example.com`;
    - `encrypted_password` `extensions.crypt('123@Mudar', extensions.gen_salt('bf'))`. pgcrypto lives in the `extensions` schema, so every call is qualified;
    - `email_confirmed_at`, `created_at` and `updated_at` `now()`; `raw_app_meta_data` `{"provider":"email","providers":["email"]}`; `raw_user_meta_data` `{}`;
    - every token text column of the pinned auth schema is `''`, never NULL, because GoTrue fails to scan a NULL there: `confirmation_token`, `recovery_token`, `email_change_token_new`, `email_change_token_current`, `email_change`, `phone_change`, `phone_change_token` and `reauthentication_token`.
  - **Its identity, in `auth.identities`.** `provider` `email`, `provider_id` the user id as text, `identity_data` with `sub`, `email` and `email_verified: true`, and the timestamps. It does not write the generated `email` column.
- `package.json` scripts: `db:start:local` is `supabase start`, `db:stop:local` is `supabase stop` and `db:reset:local` is `supabase db reset --local`. `start` and `stop` only ever manage the local containers.
- `README.md`: a short «Local Supabase» section with:
  - the three scripts, `npx supabase status` for the API URL and the publishable key, the seeded account and the four containers;
  - the ports: by default the CLI publishes them on all interfaces. Check the Ports column of `docker ps` (`0.0.0.0:54321->…` versus `127.0.0.1:54321->…`). The mitigations are given as information only: `"ip": "127.0.0.1"` in Docker's `daemon.json`, or a firewall;
  - `SUPABASE_TELEMETRY_DISABLED=1`, which turns off the CLI's telemetry;
  - a warning: run `db reset` and `db push --include-seed` only with `--local`. Never run them with `--linked`, `--project-ref` or `--db-url`, never run `config push`, and never turn on Branching or the GitHub integration. That includes the other branch's remote `--project-ref` scripts. Each of these would plant the account and its public password on a hosted project, or push this local auth configuration to one.
- Process: run `AGENTS.md`'s guidance-consistency review, with `docs/ci-cd.md` and `.github/instructions/software-architecture.instructions.md` as the likely targets. Do not run its push step: nothing is pushed without the repository owner's agreement.

**Reconciliation with `origin/feat/server-logging-dev-watch`** (7ac6389 «configure Supabase CLI migrations», tip 9863e1e), which is not merged. That branch already adds `supabase/config.toml` and `supabase/.gitignore`, the same three `db:*:local` scripts plus remote `--project-ref` ones, and `supabase` `^2.121.0`, and it sets `[db.seed] enabled = false`. The notes below keep the two branches compatible:

- DD-002 cites `^2.121.0`, and the exact 2.122.1 satisfies it.
- The README warning points at that branch's remote flows: they never take `--include-seed`.
- The seed is on here because the account exists only through it (owner decision), and the guard confines it to a database that carries the CLI's default secret. The merge keeps it on.
- Whoever merges second resolves `config.toml` as one file, keeping `project_id` and this spec's auth and seed values.

## Frontend (og-lab-fe)

**Which auth the app uses.** Only `authConfig.ts` reads the `VITE_*` values (criterion 19). An empty value counts as not set, as it does today.

| Mode | Values set | Auth | MSW |
|---|---|---|---|
| DEV | neither | `{ kind: 'mock', config: mockAuthConfig }`, as today | auth and academy handlers; tokens checked in the mock registry |
| DEV | both | `{ kind: 'local', config }`, the URL passing the loopback rule | academy handlers only; tokens checked at the local GoTrue |
| DEV | exactly one | throws «Set both VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY, or neither.», the rule of `config/publicEnv.ts:40-41`, which already stops the dev server | none |
| Build | any | unchanged | none |

- **The source has a `kind`.** `readDevAuthSource(env)`, in `authConfig.ts`, returns the DEV rows above or throws. It is called only inside `import.meta.env.DEV` branches (`readAuthConfig`, `main.tsx` and `devAuthCheck.ts`), so a production bundle drops it, as `authConfig.ts:27` intends today. The callers branch on `kind`, never on object identity.
- **The loopback rule.** The value goes through `new URL(value)`, and a parse failure throws. It is accepted only when all of these hold:
  - `protocol` is `http:` or `https:`, and `username` and `password` are empty;
  - `hostname` is exactly `127.0.0.1` or `localhost` after the URL's own normalization, so `LOCALHOST` passes;
  - `pathname` is `/`, and `search` and `hash` are empty.

  `config.url` is then `origin`. Anything else throws an error that names `VITE_SUPABASE_URL` and never shows the value. `[::1]` is refused on purpose, so the rule fails closed.
- **A DEV configuration error is readable.** `App.tsx:17` reads the config at module scope, and `main.tsx` imports `App` statically, so today the error fires while the modules evaluate. That is before `main.tsx`'s `try`, and the page stays blank. The smallest fix is a new `src/devAuthCheck.ts`, which `main.tsx` imports before `./app/App`. In DEV it calls `readDevAuthSource(import.meta.env)`. On a throw, it writes the message into `#root` as `textContent` and rethrows, so `App` never evaluates. A build folds it to nothing.
- **The build path does not change.** `config/publicEnv.ts`, its test and the dist secret sweep stay byte-identical: the build still refuses http, still requires the `sb_publishable_` prefix and still refuses other `VITE_` names. The dev server's guard already applies the pairing, prefix and credentials rules. Only the loopback rule is new, and it runs only at runtime, so the build path's diff stays empty.
- **The local key.** This was checked in the `@supabase/cli-linux-x64` 2.122.1 binary by reading its strings, without running it:
  - the CLI has one fixed default local key, `sb_publishable_` followed by 31 characters. `[auth] publishable_key` in `config.toml` can override it;
  - `supabase status` prints it as «Publishable» under «Authentication Keys» (`PUBLISHABLE_KEY` with `-o env`).

  The `sb_publishable_` rule therefore holds unchanged. The app sends the key as `apikey`, as auth-js does; nothing here relies on the gateway requiring it. The dev server refuses the secret key, the anon key and the service_role key that `status` also prints.
- **Where the values live.** Only in `.env.development.local`, which `.gitignore:70` (`.env.*`) ignores, as `git check-ignore -v` confirms. Vite reads that file only in mode `development`, so `npm test` and `npm run build` never see it. The values are never committed and never put in `.env`, in `.env.local` or in a command's environment, because those reach Vitest and the build too. No new `VITE_` name is added.

Files:

| File | Change |
|---|---|
| `src/features/auth/authConfig.ts` (+ test) | `readDevAuthSource` and the DEV rules above; `readAuthConfig`'s DEV branch returns its `config`. The test that asserts «the mocks even with values set» is replaced by the DEV cases; the production cases stay. The doc comment drops «Development and tests always use the mocks». |
| `src/devAuthCheck.ts` (+ test), new | The readable DEV error above. |
| `src/main.tsx` | Imports `./devAuthCheck` first. Its DEV branch reads `readDevAuthSource(import.meta.env)` and calls `startMockWorker(search, source)`; the `try` still catches worker failures only. |
| `src/mocks/devHandlers.ts` (+ test and `devHandlers.node.test.ts`), new | `devHandlers(params, source)`. For `kind: 'mock'` it returns today's handler list. For `kind: 'local'` it returns only `academyHandlers(scenarios, goTrueUserCheck(source.config))`, with no auth handler and the `login` scenario ignored. |
| `src/mocks/browser.ts` | Uses `devHandlers`. It keeps `onUnhandledFrame: 'bypass'`, which is how auth-js reaches the local GoTrue. In local mode it starts with `quiet: true`, so the real Bearer is not logged. |
| `src/mocks/academyHandlers.ts` | An optional `isLiveToken: (token) => boolean \| Promise<boolean>`, which defaults to `isLiveMockAccessToken`, so the existing callers do not change. The order stays: `session=expired`, then a missing Bearer, then the check. Each refusal gets `unauthorized.json`. |
| `src/mocks/goTrueUserCheck.ts` (+ `goTrueUserCheck.node.test.ts`), new | `goTrueUserCheck(config)` sends `GET <url>/auth/v1/user` through msw's `bypass()`, with `apikey` and `Authorization: Bearer <token>`. It sets a 5 s timeout with `setTimeout` and an `AbortController`, so fake timers drive it. It answers true only for a 200 whose JSON body has a non-empty string `id`. Anything else gives false (fail closed). It never decodes the JWT and keeps no cache, so a token whose session «Sair» ended is refused at once. |
| `src/features/auth/authClient.test.ts` | One local-mode case; see criterion F6. |
| `tsconfig.test-node.json`, new | Typechecks the `src/**/*.node.test.ts` files, the tests that run a `node:http` stand-in, with the types `vite/client` and `node`. It extends `tsconfig.app.json`, keeps its own `tsBuildInfoFile` and sets `exclude: []`; without that empty exclude it would inherit the app's and include nothing. |
| `tsconfig.app.json` | `"exclude": ["src/**/*.node.test.ts"]`, so Node's globals never reach the app's typecheck. |
| `tsconfig.json` | References `tsconfig.test-node.json`, so `tsc -b` checks those tests and ESLint's project service finds them. |
| `README.md` | «Against the local Supabase»: start the backend's stack, copy the API URL and the Publishable value into `.env.development.local`, restart `npm run dev`, and sign in with the account in og-lab-be's README. The academy data still comes from the fixtures, `login=` has no effect, and removing the file brings the mocks back. Line 39 says that tests always use the mocks and that development does too, unless that file sets both values. Line 47 says the dev server uses the mocks or the local Supabase. It also says that mock mode logs the mocked requests in the browser console, the typed password included, and that local mode logs nothing. |
| `.env.example` | Only the comment changes: hosted values go in `.env.production.local`, local ones in `.env.development.local`. Its two `VITE_` lines stay. |

These stay unchanged: `src/app/App.tsx` (a non-null config already builds the real client), `config/`, `vite.config.ts`, `src/env.d.ts`, `contracts/`, `package.json` and the lockfile.

A difference to accept: in local mode, an access token from before a refresh stays live until it expires, as it does on the real GoTrue, while the mock registry refuses it.

## Acceptance criteria

Backend:

- **B1.** `npm run pipeline` passes, as it does on 6ca0d61, without `AGENTS.md`'s push step. `git diff 6ca0d61 -- src` is empty.
- **B2.** `supabase/config.toml` differs from a fresh 2.122.1 `init` output only by the edits listed above. `package.json` holds no `--linked`, `--db-url`, `--project-ref`, `db push`, `config push` or `--include-seed`.
- **B3.** The output of `supabase start` prints the local default keys and JWT secret in clear, so the B3 and B4 procedure never reads it except through a filter that keeps only the lines starting with «Seeding», plus the exit code. On the decided run's first `db:start:local`, on a fresh volume, the CLI applies `seed.sql` with no exception. That is the guard's local pass, and B4's sign-in proves both rows. If the setting were absent locally, the start would fail here, closed. The negative case is a static check of the SQL, because no `db:*` script can run it:
  - the guard is the block's first statement, before both inserts;
  - its hash equals the sha256 of the default secret read from the 2.122.1 binary's strings, which is never printed;
  - that hash differs from the sha256 of the empty string (`e3b0c442…7852b855`), so an absent or emptied setting raises;
  - `seed.sql` holds no secret literal.
- **B4.** On the decided run, the shell-agent runs these with curl against `http://127.0.0.1:54321`. Each request carries the local publishable key as `apikey` and `X-Supabase-Api-Version: 2024-01-01`. The output shows only status codes and the `code`, `id` and `email` fields, never a token:
  - `POST /auth/v1/token?grant_type=password` returns 200 and `user.email = default@example.com` for the seeded password, and 400 with `code: invalid_credentials` for a wrong one;
  - `GET /auth/v1/user` with that Bearer returns 200 with the seeded id;
  - after `POST /auth/v1/token?grant_type=refresh_token`, the old access token still gets 200 there;
  - after `POST /auth/v1/logout?scope=local` with the current token, that token gets 403 `session_not_found` there;
  - `POST /auth/v1/signup` returns 422 `signup_disabled`.
- **B5.** The README lists the four containers and carries the ports note and the warning. The run's report records the containers and the `docker ps` Ports column it observed. A difference from the README is fixed before integration.

Frontend:

- **F1.** On the decided run, in the owner's browser validation: with the stack up and both values set, `npm run dev`, `/entrar`, `default@example.com` and `123@Mudar` lead to `/academia` with the fixture data. The password grant goes to the local origin and gets a 200. A wrong password shows «E-mail ou senha incorretos.».
- **F2.** Without the file, the dev server behaves as today: any credentials work, and every README scenario works, `login=` included.
- **F3.** `authConfig.test.ts` (DEV) and `devAuthCheck.test.ts`:
  - neither value gives `kind: 'mock'`. Loopback values give `kind: 'local'` with `config.url` the origin: `http://127.0.0.1:54321`, `localhost`, `LOCALHOST`, https and a trailing slash. Exactly one value, or one value empty, gives the pairing error;
  - these throw, with a message that names `VITE_SUPABASE_URL` and does not contain the value: `https://<ref>.supabase.co`, `http://192.168.0.10:54321`, `http://127.0.0.1.nip.io:54321`, `http://[::1]:54321`, `http://0.0.0.0:54321`, `http://localhost.:54321`, `http://sub.localhost:54321`, `http://127.0.0.2:54321`, `http://127.0.0.1@evil.example`, `http://evil.example#@127.0.0.1`, `http://localhost.evil.example`, `ftp://127.0.0.1`, a URL with credentials, a path, a query or a fragment, and a value that does not parse;
  - with a refused URL, `devAuthCheck` leaves that message as text in `#root` and rethrows.
- **F4.** `devHandlers.test.ts`, with msw's `getResponse`: for `kind: 'local'`, no handler answers `<local>/auth/v1/token` or `<local>/auth/v1/logout`, even with `login=invalid-credentials`. For `kind: 'mock'`, the mock origin answers as today. The academy paths answer for both kinds. `devHandlers.node.test.ts` proves that the `local` branch wires `goTrueUserCheck(source.config)`, against a stand-in like F5's on `127.0.0.1`, port 0 (never 54321, where the real stack may be up), with the source read from the stand-in's URL:
  - a token the stand-in knows gets 200 on an academy path, and the stand-in records the request;
  - a live token from `issueMockSession()` gets 401.
- **F5.** `goTrueUserCheck.node.test.ts` uses a `node:http` stand-in for GoTrue on `127.0.0.1`, port 0, which records each request.
  - A token the stand-in knows gets the academy fixtures.
  - These get 401 `unauthorized.json`:
    - a missing Bearer; the publishable key used as the Bearer;
    - a JWT-shaped token with a plausible payload that the stand-in rejects; a token after the stand-in revokes it;
    - a 5xx; a 403 `session_not_found`; a 200 that is not JSON; a 200 with `{}`, `{"id":""}` or `{"id":1}`;
    - a stand-in that never answers, once fake timers pass 5 s; any request once the stand-in is closed.
  - With `session=expired`, the answer is 401 and the stand-in is not called.
  - The stand-in sees `apikey` and the Bearer while the setup's unhandled-request check stays on, which proves the request bypassed MSW.
- **F6.** Memory-only. The existing negative controls pass unchanged: `persistSession: true` in `authClient.test.ts`, and the router and cache controls in `sessionFlow.test.tsx`. One new case: the DEV config read from `http://127.0.0.1:54321`, with the auth handlers mounted at that URL, goes through sign-in, a refresh (`expires_in: 60`) and sign-out under criterion 11's spies. Afterwards both storage lengths are 0, `setItem` is never called, `document.cookie` is `''` and no `BroadcastChannel` is constructed.
- **F7.** The build path: `git diff 0b6bb08 -- config vite.config.ts src/env.d.ts` is empty, and in `.env.example` only comment lines change. The tsconfig files change on purpose, for the typecheck only (`noEmit`; see the files table). With `.env.development.local` present, `npm run build` passes. A production build never loads that file, so the local URL and key are absent from `dist/` by construction. The scan still asserts that `dist/` holds neither them nor `supabase.mock.invalid`, as today, and none of these DEV-only markers: the two DEV error messages (the pairing one and the loopback one), `canParse`, `msw/passthrough`, `/auth/v1/user` and `127.0.0.1`. `vite build --mode development` fails on the https rule.
- **F8.** The project check is green on the files touched, with the hygiene limits respected. `tsc -p tsconfig.app.json --listFilesOnly` lists no file under `@types/node`.

## Security notes and limits

- **The password is public.** `123@Mudar` is in `seed.sql`, in og-lab-be's README and in this spec. Three things protect it: the seed's guard, the `--local`-only scripts and the README warning. The paths that would plant the account on a hosted database are the commands that warning names, plus Branching, whose preview branches run `supabase/seed.sql`.
- **The guard's limits.** It stops accidents, not an attacker, because the hash is public and anyone can set the setting:
  - to slip through, a hosted project would have to carry the CLI's default secret, and so would a self-hosted stack;
  - it does not stop someone from copying the inserts;
  - a local stack with a custom `[auth] jwt_secret` or `SUPABASE_AUTH_JWT_SECRET` fails closed, and so does a CLI whose default changes. The seed then errors at start, and DD-002's revisit names the hash.
- **The ports.** By default the CLI publishes the stack's ports on all interfaces. On a reachable network, anyone could then sign in with the public password, or reach Postgres on 54322 with its default password. Restricting this through `daemon.json` or a firewall is the developer's choice. No agent changes Docker's daemon configuration, and B5 records what the run saw.
- **The local keys are CLI defaults,** the same on every machine. They protect nothing, which is acceptable only because the stack holds fictitious data.
- **The academy mock forwards the Bearer only to the configured GoTrue,** which DEV restricts to loopback, so a token never leaves the machine. In local mode the worker is quiet, so nothing is logged. In mock mode, msw logs the mocked requests to the console, the typed password included, as the README says. http is allowed on loopback in DEV only; a build still refuses it.
- **The session stays in memory:** the auth client options of criterion 12 do not change (F6).

## Premises to confirm with the backend owner

1. No Supabase project has Branching or the GitHub integration on for og-lab-be.
2. No hosted or self-hosted database of the project carries the CLI's default JWT secret.
3. The reconciliation with `origin/feat/server-logging-dev-watch`: the shared `project_id`, the seed on, the pin within `^2.121.0` and one merged `config.toml`.

## Out of scope

The backend's own auth and JWT checks (they live on an unmerged branch); production configuration, RLS, roles and the hosted project; migrations; reaching the hosted project from development (still a follow-up of the login spec); automated tests against a running stack; `decisions.md`, which the Tech Lead writes when the batch closes; push and pull requests.
