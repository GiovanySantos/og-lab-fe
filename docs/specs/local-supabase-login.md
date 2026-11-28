# Local Supabase login (development)

- Date: 2026-11-28. Frontend branch `fe/dev-local-supabase`, from `feat/academia-og` 0b6bb08; it is integrated into `feat/academia-og` only after validation round `oglab-2026-11-28` closes. Backend branch `feat/local-supabase-seed`, from og-lab-be `origin/main` 6ca0d61 (worktree `be-local-seed`).
- Sources: [login spec](auth-login.md) (criteria 11, 18 and 19, the MSW mock rules), [decision log](../decisions.md), og-lab-be `AGENTS.md` and its dependency ledger.
- Review: this touches authentication and commits a fixed password, so an independent code reviewer reads this spec before any code is written.

## Goal

When the backend's local Supabase is running, a developer runs the frontend in development with the two `VITE_SUPABASE_*` values set and signs in as `default@example.com` with the password `123@Mudar`. A wrong password shows «E-mail ou senha incorretos.». When neither value is set, development behaves exactly as it does today: MSW auth accepts any credentials.

## Decisions

- **2026-11-28, owner.** The user exists only on the local Supabase. The scope is the seed plus the app signing in to it. The backend part goes on a new branch from `origin/main` 6ca0d61.
- **2026-11-28, Tech Lead.** These choices are taken, and the sections below write them out: the backend's CLI pin, `config.toml` edits, seed shape, scripts and README warning; the frontend's rule for choosing the auth source, the loopback-only URL, MSW in local mode, where the values live and the docs.
- **Supersedes, for development with both values only:** two statements of the login spec, the spec default «Development and tests always use the mock configuration» and criterion 18's «In development and tests, the mock URL and key are always used». Tests keep the mock, because Vitest runs in mode `test` and never loads `.env.development.local`. The Tech Lead writes the `decisions.md` entry when the batch closes.
- **Spec defaults (react-specialist), argued below, for the reviewer to challenge:** `config/publicEnv.ts` stays byte-identical, and the loopback rule is checked at runtime in `readAuthConfig`; the academy mock fails closed; the `/user` check has no cache; `[api]` stays enabled; the README warning also names `--db-url` and Supabase Branching.

## Backend (og-lab-be)

No change under `src/`. Files:

- `package.json` and `package-lock.json`: `supabase` is pinned to exactly `2.122.1`, with no caret. That version is npm's `v2.stable` tag, published 2026-11-02. npm's `latest` is 3.4.0 (2026-11-24), which is outside the 2.x line chosen. The binary comes from platform `optionalDependencies` (`@supabase/cli-<os>-<cpu>`) with no postinstall download, so `npm ci` fetches about 65 MB on Linux x64.
- `docs/dependency-decisions.md`: a new `DD-002` record for the exact pin and the 2.x line, with every field the ledger requires: scope, version, reason, alternatives (3.x, a global install, `npx` without a pin), validation, and when to revisit.
- `supabase/config.toml` and `supabase/.gitignore`: written by that CLI's `npx supabase init`, with no IDE settings. After that, only these edits:
  - `project_id = "og-lab-be"`, because init writes the folder name;
  - `enable_signup = false` in both `[auth]` and `[auth.email]`; `[auth.email] enable_confirmations = false`; `[auth] enable_anonymous_sign_ins = false`;
  - `site_url = "http://127.0.0.1:5173"` and `additional_redirect_urls = ["http://127.0.0.1:5173"]`;
  - `[db.seed] enabled = true` with `sql_paths = ["./seed.sql"]`;
  - `enabled = false` for `[realtime]`, `[studio]`, `[local_smtp]`, `[storage]`, `[edge_runtime]` and `[analytics]`.

  The 2.122.1 template already ships the seed, confirmation and anonymous values above; they stay, stated on purpose. `[db]`, `[auth]` and `[api]` stay enabled, because `[api]` holds the gateway port 54321 that the app and the checks use. The implementer lists in the README the containers that `supabase start` leaves running.
- `supabase/seed.sql`, which opens with a header comment saying «local development only: never run against a hosted project». It holds two inserts:
  - **The user, in `auth.users`.** One idempotent insert (`on conflict (id) do nothing`) with the fixed id `00000000-0000-4000-8000-000000000001`:
    - `instance_id` all zeros; `aud` and `role` `authenticated`; `email` `default@example.com`;
    - `encrypted_password` `extensions.crypt('123@Mudar', extensions.gen_salt('bf'))`. pgcrypto lives in the `extensions` schema, so both calls are qualified;
    - `email_confirmed_at`, `created_at` and `updated_at` `now()`; `raw_app_meta_data` `{"provider":"email","providers":["email"]}`; `raw_user_meta_data` `{}`.

    Every token text column of the pinned auth schema is `''`, never NULL, because GoTrue fails to scan a NULL there: `confirmation_token`, `recovery_token`, `email_change_token_new`, `email_change_token_current`, `email_change`, `phone_change`, `phone_change_token` and `reauthentication_token`.
  - **Its identity, in `auth.identities`.** `provider` `email`, `provider_id` the user id as text, `identity_data` with `sub`, `email` and `email_verified: true`, and the timestamps. It does not write the generated `email` column, and it is idempotent through `on conflict (provider_id, provider) do nothing`.
- `package.json` scripts: `db:start:local` is `supabase start`, `db:stop:local` is `supabase stop` and `db:reset:local` is `supabase db reset --local`. `start` and `stop` only ever manage the local containers. No script uses `--linked`, `--db-url`, `db push` or `--include-seed`.
- `README.md`: a short «Local Supabase» section with:
  - the three scripts, `npx supabase status` for the API URL and the publishable key, the seeded account and the containers that remain running;
  - a warning: never run `supabase db reset --linked`, `supabase db push --include-seed` or `db reset --db-url` against a hosted database, and never turn on Supabase Branching for this repository. Each would create the account, with its public password, on a hosted project.
- Process: run `AGENTS.md`'s guidance-consistency review. Do not run its push step: nothing is pushed without the repository owner's agreement.

## Frontend (og-lab-fe)

**Which auth the app uses.** `readAuthConfig(env)` stays the only reader of `import.meta.env.VITE_*` (criterion 19). An empty value counts as not set, as it does today.

| Mode | Values set | Auth | MSW |
|---|---|---|---|
| DEV | neither | `mockAuthConfig`, as today | auth and academy handlers; tokens checked in the mock registry |
| DEV | both | `{ url, publishableKey }`; the URL is `http:` or `https:` on host `127.0.0.1` or `localhost`, with no credentials | academy handlers only; tokens checked at the local GoTrue |
| DEV | exactly one | throws «Set both VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY, or neither.», the rule of `config/publicEnv.ts:40-41`, which already stops the dev server | none |
| Build | any | unchanged | none |

- In DEV, a URL that is not loopback, not http(s), or carries credentials throws an error that names `VITE_SUPABASE_URL` and never shows the value. All the DEV logic stays inside the `import.meta.env.DEV` branch, so a production bundle drops it, as `authConfig.ts:27` intends today.
- **The build path does not change.** `config/publicEnv.ts`, its test and the dist secret sweep stay byte-identical: the build still refuses http, still requires the `sb_publishable_` prefix and still refuses other `VITE_` names. The dev server's guard already applies the pairing, prefix and credentials rules. Only the loopback rule is new, and it is runtime-only, so the build path's diff stays empty.
- **The local key.** This was checked in the `@supabase/cli-linux-x64` 2.122.1 binary by reading its strings, without running it:
  - the CLI has one fixed default local key, `sb_publishable_` followed by 31 characters, which `[auth] publishable_key` in `config.toml` can override;
  - `supabase status` prints it as «Publishable» under «Authentication Keys» (`PUBLISHABLE_KEY` with `-o env`), and the local gateway maps an `apikey` equal to it to the anon role.

  The `sb_publishable_` rule therefore holds unchanged. The secret key, the anon key and the service_role key that `status` also prints are refused by the dev server.
- **Where the values live.** Only in `.env.development.local`, which `.gitignore:70` (`.env.*`) ignores, as `git check-ignore -v` confirms. Vite reads that file only in mode `development`, so `npm test` and `npm run build` never see it. The values are never committed and never put in `.env`, in `.env.local` or in a command's environment, because those reach Vitest and the build too. No new `VITE_` name is added.

Files:

| File | Change |
|---|---|
| `src/features/auth/authConfig.ts` (+ test) | The DEV rules above. The test that asserts «the mocks even with values set» is replaced by the DEV table; the production cases stay. |
| `src/main.tsx` | Reads `readAuthConfig(import.meta.env)` before the `try`, so a configuration error is not reported as «Mock Service Worker did not start», and passes the result to `startMockWorker(search, config)`. |
| `src/mocks/devHandlers.ts` (+ test), new | `devHandlers(params, config)`: when `config === mockAuthConfig`, today's handler list. Otherwise it returns only `academyHandlers(scenarios, goTrueUserCheck(config))`, with no auth handler registered and the `login` scenario ignored. |
| `src/mocks/browser.ts` | Uses `devHandlers`. It keeps `onUnhandledFrame: 'bypass'`, which is how auth-js reaches the local GoTrue. |
| `src/mocks/academyHandlers.ts` | An optional `isLiveToken: (token) => boolean \| Promise<boolean>`, which defaults to `isLiveMockAccessToken`, so the existing callers do not change. The order stays: `session=expired`, then a missing Bearer, then the check. Each refusal gets `unauthorized.json`. |
| `src/mocks/goTrueUserCheck.ts` (+ test), new | `goTrueUserCheck(config)` sends `GET <url>/auth/v1/user` through msw's `bypass()`, with `apikey` and `Authorization: Bearer <token>` and a 5 s timeout. It answers true only for a 200 whose JSON body has a non-empty string `id`. Any other status, a network error or the timeout gives false (fail closed). It never decodes the JWT and keeps no cache, so a token whose session «Sair» ended is refused at once. |
| `src/features/auth/authClient.test.ts` | One local-mode case; see criterion F6. |
| `README.md` | «Against the local Supabase»: start the backend's stack, copy the API URL and the Publishable value into `.env.development.local`, restart `npm run dev`, and sign in with the account in og-lab-be's README. The academy data still comes from the fixtures, `login=` has no effect, and removing the file brings the mocks back. |

These stay unchanged: `src/app/App.tsx` (a non-null config already builds the real client), `vite.config.ts`, `src/env.d.ts`, `.env.example`, `contracts/`, `package.json` and the lockfile.

A difference to accept: in local mode, an access token from before a refresh stays live until it expires, as it does on the real GoTrue, while the mock registry refuses it.

## Acceptance criteria

Backend:

- **B1.** `npm run check` and `npm audit --audit-level=moderate` pass as they do on 6ca0d61. `git diff 6ca0d61 -- src` is empty.
- **B2.** `supabase/config.toml` differs from a fresh 2.122.1 `init` output only by the edits listed above. `package.json` holds no `--linked`, `--db-url`, `db push` or `--include-seed`.
- **B3.** `supabase db reset --local` applies `seed.sql`, and applying the seed a second time does not fail.
- **B4.** `POST http://127.0.0.1:54321/auth/v1/token?grant_type=password`, with the local publishable key as `apikey` and `X-Supabase-Api-Version: 2024-01-01`, returns 200 and `user.email = default@example.com` for the seeded password, and 400 with `code: invalid_credentials` for a wrong one. `POST /auth/v1/signup` is refused.
- **B5.** The README lists the containers that remain, and it carries the warning.

Frontend:

- **F1.** With the stack up and both values set, `npm run dev`, `/entrar`, `default@example.com` and `123@Mudar` lead to `/academia` with the fixture data. The password grant goes to the local origin and gets a 200. A wrong password shows «E-mail ou senha incorretos.».
- **F2.** Without the file, the dev server behaves as today: any credentials work, and every README scenario works, `login=` included.
- **F3.** `authConfig.test.ts` (DEV):
  - neither value gives `mockAuthConfig`; loopback values (`localhost`, https and a trailing slash included) give the config; exactly one value, or one value empty, gives the pairing error;
  - `https://<ref>.supabase.co`, `http://192.168.0.10:54321`, `http://127.0.0.1.nip.io:54321`, `ftp://127.0.0.1` and a URL with credentials throw, and the message does not contain the value.
- **F4.** `devHandlers.test.ts`, with msw's `getResponse`: in local mode no handler answers `<local>/auth/v1/token` or `<local>/auth/v1/logout`, even with `login=invalid-credentials`; in mock mode the mock origin answers as today; the academy paths answer in both modes.
- **F5.** `goTrueUserCheck.test.ts` uses a `node:http` stand-in for GoTrue on `127.0.0.1`, port 0, which records each request.
  - A token the stand-in knows gets the academy fixtures.
  - These get 401 `unauthorized.json`: a missing Bearer; the publishable key used as the Bearer; a JWT-shaped token with a plausible payload that the stand-in rejects; a token after the stand-in revokes it; any request once the stand-in is closed.
  - With `session=expired`, the answer is 401 and the stand-in is not called.
  - The stand-in sees `apikey` and the Bearer while the setup's unhandled-request check stays on, which proves the request bypassed MSW.
- **F6.** Memory-only. The existing negative controls pass unchanged: `persistSession: true` in `authClient.test.ts`, and the router and cache controls in `sessionFlow.test.tsx`. One new case: the DEV config read from `http://127.0.0.1:54321`, with the auth handlers mounted at that URL, goes through sign-in, a refresh (`expires_in: 60`) and sign-out under criterion 11's spies. Afterwards both storage lengths are 0, `setItem` is never called, `document.cookie` is `''` and no `BroadcastChannel` is constructed.
- **F7.** The build path: `git diff 0b6bb08 -- config vite.config.ts .env.example src/env.d.ts` is empty. With `.env.development.local` present, `npm run build` passes, and `dist/` holds neither the local URL, nor the key, nor `supabase.mock.invalid`, as today. `vite build --mode development` fails on the https rule.
- **F8.** The project check is green on the files touched, with the hygiene limits respected.

## Security notes and limits

- **The password is public.** `123@Mudar` is in `seed.sql`, in og-lab-be's README and in this spec. Its only protection is that the seed runs only through `--local` commands and the README warning. SQL cannot reliably tell a hosted project from the local one, which has the same image and the same roles, so no guard in SQL is attempted. This stays a written limit. The paths that would plant the account on a hosted database are the commands that warning names, plus Supabase Branching, whose preview branches run `supabase/seed.sql`.
- **The local keys are CLI defaults,** the same on every machine. They protect nothing, which is acceptable only because the stack holds fictitious data. If Docker publishes the stack's ports beyond loopback, anyone on that network can sign in with the public password.
- **The academy mock forwards the Bearer only to the configured GoTrue,** which DEV restricts to loopback, so a token never leaves the machine. Nothing is logged. http is allowed on loopback in DEV only; a build still refuses it.
- **The session stays in memory:** the auth client options of criterion 12 do not change (F6).

## Out of scope

The backend's own auth and JWT checks (they live on an unmerged branch); production configuration, RLS, roles and the hosted project; migrations; reaching the hosted project from development (still a follow-up of the login spec); automated tests against a running stack; `decisions.md`, which the Tech Lead writes when the batch closes; push and pull requests.

## Open questions

1. **!Aparelho. OGLAB: quem roda a checagem do Supabase local (subir os contêineres, `db reset --local` e o login de teste), já que as regras não deixam agentes rodarem comandos de banco nem scripts `db:*`?**
   - **Você, na rodada de validação, com o passo a passo pronto (Recomendado).** Por quê: as regras ficam como estão, e você vê o login funcionando na sua máquina. Contra: você precisa do Docker ligado e espera o download das imagens (a do Postgres é a maior) antes de validar.
   - **Autorizar o agente do backend a rodar uma vez, antes da revisão.** Por quê: a entrega chega já verificada, sem trabalho seu. Contra: abre uma exceção à regra de não rodar comandos de banco, e o Docker fora do sandbox pede a sua permissão.
