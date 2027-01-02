# Infrastructure

Where the app is published and how a commit gets there. The decisions are in [decisions.md](decisions.md) ("2026-12-07: The v0 is published on Cloudflare, in production and beta" and "2026-12-08: Sign-in returns, through a Worker proxy to og-lab-be").

## Architecture

| Environment | Address | Branch | Cloudflare Worker | GitHub environment |
|---|---|---|---|---|
| Production | https://oglab.app.br | `main` | `oglab-app-prod` | `production` |
| Beta | https://beta.oglab.app.br | `dev` | `oglab-app-beta` | `beta` |

- The app is a static bundle (`npm run build` → `dist/`) served by **Cloudflare Workers static assets**, configured in [`wrangler.jsonc`](../wrangler.jsonc), with one small script of ours that runs only for og-lab-be's paths ([API proxy](#api-proxy)).
- `not_found_handling: "single-page-application"` serves `index.html`, with a 200, for every path that is not a file, so the browser router handles it; the app's own not-found page answers unknown paths.
- `workers_dev` and `preview_urls` are off: the app answers only on its two custom domains, never on a `*.workers.dev` address.
- **og-lab-be is reached only through the Worker.** The browser calls `/session`, `/admin`, `/academy`, `/profile`, `/home`, `/diaries`, `/discussions`, `/community`, `/partners`, `/access`, `/telemetry`, `/media` and `/voice` on the app's own origin (`src/lib/apiPaths.ts`); the Worker forwards them to og-lab-be's `oglab-api` Worker, which has no public route ([API proxy](#api-proxy)).
- **The room is not published.** The app routes no live class yet and frames nothing: a build without `VITE_LIVE_ROOM_ORIGIN` sends `frame-src 'none'`.

### API proxy

`worker/index.ts`, built by `npm run build` (`vite.worker.config.ts`) into `dist-worker/index.js`, one ES module with no import, which `wrangler.jsonc` uploads as it is (`main`, `no_bundle: true`).

- **When it runs.** `assets.run_worker_first` lists `/session`, `/admin`, `/academy`, `/profile`, `/home`, `/diaries`, `/discussions`, `/community`, `/partners`, `/access`, `/telemetry`, `/media` and `/voice`, each alone and with `/*` (`*` matches deeply), the paths of `apiPathPattern`, plus `/assets/*`, `/app-config/captcha` and `/app-config/legal`; `config/wrangler.test.ts` holds them in step. Every other request, the files at the root and the SPA's navigations, is served by static assets without invoking the script. Should another path ever reach the script, it hands it to the `ASSETS` binding and adds the headers of `dist/_headers` itself, with the full app CSP (built with no room origin, so it frames nothing): that path only fails closed.
- **Hashed files (`/assets/*`).** The script asks the `ASSETS` binding for the file, without the browser's `If-None-Match` and `If-Modified-Since`, and adds the headers of `dist/_headers` itself (Cloudflare does not apply `_headers` to what a script answers), with `Cache-Control: public, max-age=31536000, immutable`. A path the build does not have comes back from the binding as the SPA's index.html (`not_found_handling`); the script answers it, and any non-2xx, with a bare 404 and `Cache-Control: no-store`, so no cache keeps an HTML page for a year under a script's name (docs/decisions.md, 2026-12-09).
- **The Turnstile site key (`GET /app-config/captcha`).** Answers `{ "siteKey": "…" }` with `Cache-Control: no-store` from the variable **`TURNSTILE_SITE_KEY`**, which is not in `wrangler.jsonc`: it is set per environment in Cloudflare's dashboard (below), and `keep_vars: true` keeps it across deploys. Without a well-formed key it answers a bare 503, and the recovery page says the check could not load; anything but `GET` or `HEAD` gets 405.
- **The operator (`GET /app-config/legal`).** Answers `{ "controller": { "name", "document", "address", "dpoName", "privacyEmail" } }` with `Cache-Control: no-store`, each from its `LEGAL_*` variable (table below) and `null` while unset or malformed (more than 200 characters, a control character, or an e-mail that is not one). OG Lab is open source, so the company's data is never in the repository: each installation sets its own, and until then `/privacidade` and `/termos` read «a informar». Anything but `GET` or `HEAD` gets 405.
- **The closed beta (`GET /app-config/beta`).** Answers `{ "closedBeta": boolean }` with `Cache-Control: no-store` from the variable **`CLOSED_BETA`**: `true` unless it reads `off` (any case), so the «Beta fechado» strip and the «Relatar problema» tab show until the owner sets `CLOSED_BETA=off` on the Worker ([specs/beta.md](specs/beta.md)). Anything but `GET` or `HEAD` gets 405.
- **Where it sends.** To the **service binding `API`**, bound to the Worker **`oglab-api`** (og-lab-be's single Worker, deployed by og-lab-be, with no public route), in both environments. A service binding is an internal call inside the account: no public hop, no extra request billed to the caller.
- **The environment.** og-lab-be serves both environments and picks the Supabase project from the request header `x-env-id`. The script deletes whatever `x-env-id` the browser sent and sets the value of the wrangler variable **`ENV_ID`**: `"prod"` in `env.prod`, `"beta"` in `env.beta`. A browser cannot pick the other environment's project.
- **The client's address.** `X-Forwarded-For` is overwritten with `CF-Connecting-IP`, never appended to, so a value the client sent never reaches og-lab-be's rate limits; without `CF-Connecting-IP` the header is removed. The other address headers a client can send, `Forwarded`, `X-Real-IP`, `True-Client-IP` and `X-Client-IP` (`droppedAddressHeaders`), are deleted, so none can pass for the client's address in og-lab-be. `CF-Connecting-IP` itself is kept: Cloudflare sets it, and a client cannot.
- **Kept intact.** The method, path, query, body, `Origin`, `Cookie` and every other request header not named above, and og-lab-be's status, body and every `Set-Cookie`. Redirects go back to the browser (`redirect: 'manual'`).
- **The public diaries API (`/diaries/public` and below).** Anyone may call it (`contracts/diaries/v1/`), so the script keeps it apart from the member routes, whatever og-lab-be does: it deletes the browser's `Cookie` and `Authorization` before forwarding (`droppedPublicRequestHeaders`), and on the answer it deletes every `Set-Cookie` and every `Access-Control-*` header and always sets `Cache-Control: no-store`. A public read never carries a session, never sets a cookie, grants no other site CORS and is never cached (docs/decisions.md, 2026-12-11).
- **Headers on API responses.** `_headers` covers only static files, so the script adds the same `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Cross-Origin-Opener-Policy`, `Cross-Origin-Resource-Policy`, `Permissions-Policy`, `X-Robots-Tag` and `Strict-Transport-Security` (from `config/baseHeaders.ts`, the source of `dist/_headers`), with `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'`. It sets `Cache-Control: no-store` when og-lab-be sent no `Cache-Control`, and always on `/session` and `/session/*`, whose answers carry tokens, and on the public diaries API.
- **Fails closed.** Without the `API` binding, without `ENV_ID` or with a value other than `prod` or `beta`, or when the binding throws, it answers 502 with an empty body and `Cache-Control: no-store`, naming nothing.
- **Ordering with og-lab-be.** A Worker whose service binding names a service that does not exist fails to deploy. **The frontend deploy requires the `oglab-api` Worker to exist in the account**: og-lab-be's first deploy comes before the first deploy of this setup, and the pull request that added it is merged only after it.

### Headers

- The build writes `dist/_headers` (`hostingHeadersPlugin` in [`config/securityHeaders.ts`](../config/securityHeaders.ts)), which Cloudflare reads from the assets directory. The values come from the same source as `vite preview`:
  - every path (`/*`): the whole Content-Security-Policy, Trusted Types included, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Resource-Policy: same-origin`, a `Permissions-Policy` that turns off geolocation, payment and USB and keeps the microphone, the camera and screen capture for the app's own origin (`microphone=(self)` for «Canais», 2026-12-28; `camera=(self)` and `display-capture=(self)` for the Academia's live class rooms, 2027-01-01), the crawler directive as `X-Robots-Tag` ([`config/crawlers.ts`](../config/crawlers.ts)) and `Strict-Transport-Security: max-age=31536000; includeSubDomains`, without `preload`: every web host of the zone is https-only and the mail hosts (`send`, `rsend`) serve no web traffic, and it stays reversible, unlike the browsers' preload list;
  - Vite's hashed files (`/assets/*`): `Cache-Control: public, max-age=31536000, immutable` (the script sets the same, since it now serves them);
  - `/definir-senha` and `/definir-senha/*`: `Cache-Control: no-store`, so the e-mailed token is never cached, with or without a trailing slash;
  - `/esqueci-senha` and `/esqueci-senha/*`: `! Content-Security-Policy`, then the recovery page's own CSP (`recoveryPageCsp`), which lets in Turnstile's script and frame from `https://challenges.cloudflare.com` and one Trusted Types policy, `oglab-turnstile`. The detach comes after the `/*` block, as Cloudflare applies the rules in file order.
- There is no `Cross-Origin-Embedder-Policy`: it would need every framed page and every resource, the room and Zoom's included, to opt in.
- The room's build writes `room/dist/_headers` the same way (`roomHeadersPlugin` in [`room/config/roomHeaders.ts`](../room/config/roomHeaders.ts)), for when the room is published: the room's CSP, whose `frame-ancestors` names only the app origin, the same fixed headers without `X-Frame-Options` (the app frames the room), a `Permissions-Policy` that keeps the camera, the microphone and screen capture for the room's own origin, the crawler directive and HSTS.
- `npm run test:dist` fails a build whose `dist/_headers` or `room/dist/_headers` is missing or loses the robots directive, the CSP (with Trusted Types for the app, with `frame-ancestors` set to one origin for the room), the isolation headers or the Permissions-Policy, or gains a COEP; for the app, also one that loses HSTS's `includeSubDomains` or gains `preload`, loses `no-store` on either `/definir-senha` block, or loses or widens the recovery page's CSP. The deploy workflow checks `dist/_headers` exists before it deploys.

### Turnstile (the captcha of «Esqueci minha senha»)

One Turnstile widget, in managed mode, serves both hostnames; nothing of it is in the repository (docs/decisions.md, 2026-12-09).

- Its **site key** is public, yet it is still not committed: it is the Worker variable `TURNSTILE_SITE_KEY`, set by the owner on `oglab-app-prod` and `oglab-app-beta` outside the repository, and `keep_vars` keeps it on every deploy. The script serves it at `/app-config/captcha` ([API proxy](#api-proxy)); until it is set, that path answers 503 and recovery cannot be sent.
- Its **secret key** belongs to og-lab-be alone (its `TURNSTILE_SECRET_KEY`), which checks every token; never here.

## Workflows

| Workflow | Trigger | What it does |
|---|---|---|
| `ci.yml` | Pull requests, pushes to `dev` and `main` | Lint, types, tests, builds, `test:dist`, the dependency audits of the app, the room and `deploy/`. No secret |
| `deploy-main.yml` («Deploy main») | By hand, from `dev` | Fast-forwards `main` to `dev`'s last commit once it passed CI ([workflow.md](workflow.md#7-release-dev-to-main)) |
| `deploy-cloudflare.yml` | Push to `dev` or `main` | Waits for «CI passed» on the pushed commit, builds the app and the Worker script in a job with no secret, then deploys the built files with `wrangler deploy --env beta` (from `dev`, GitHub environment `beta`) or `--env prod` (from `main`, environment `production`) |

So a merge into `dev` deploys beta, and «Deploy main» deploys production once its push to `main` passes CI.

- If the branch moved on before the deploy, the run skips it: the newer commit's own run deploys it, so an older commit never overwrites a newer one.
- Deploys of one environment run one at a time, without cancelling each other.
- wrangler is pinned exactly in [`deploy/package.json`](../deploy/package.json), with its own lockfile, so it never enters the app's install: `npm ci --prefix deploy --ignore-scripts`. Dependabot proposes its updates like the app's. Its one `overrides` entry pins `ws` 8.23.4 under its `miniflare`, past the advisory that reaches 8.23.3 (`docs/decisions/2026-12-31-ws-override-in-deploy.md`); remove it when a wrangler release depends on a fixed `ws` by itself.
- Every job's token is read-only.

### Deploy workflow security

The Cloudflare token can replace what https://oglab.app.br serves, so the workflow keeps it away from any code that is not already trusted:

- **Trigger: `push` to `dev` or `main` only.** Neither branch takes a direct push: `dev` changes only through a reviewed pull request with a green CI, `main` only through «Deploy main». Every job checks out `github.sha`, the pushed commit, never a ref read from an event. Pull requests, forks and other branches never start the workflow.
- **No `workflow_run` and no `pull_request_target`.** A first version deployed from `workflow_run` of CI, checking out `workflow_run.head_sha`. It guarded that with `event == 'push'`, the head repository and the branch tip, but that is the shape of the "untrusted checkout" attack (a fork's pull request from a branch named `dev` also reports `head_branch: dev`), and CodeQL flagged it. The `push` trigger removes the question instead of guarding it.
- **The build has no secret.** The `build` job runs `npm ci` (install scripts off) and `npm run build`, which executes the app's dependencies (Vite and its plugins), with no environment and no secret. A compromised package can break the build, but cannot read the token.
- **The deploy job runs none of the app's code.** It checks out only `wrangler.jsonc`, `deploy/` and `.nvmrc` (sparse), installs the pinned wrangler with scripts off, downloads the build job's `dist/` and `dist-worker/` from the same run (their digests are checked), and uploads them. Static files are uploaded, never executed. The Worker script was bundled in the build job; `no_bundle` makes wrangler upload it as it is, so the deploy job runs no bundler over the app's code. It runs on Cloudflare, never in the job.
- **CI first.** The `wait-for-ci` job polls the «CI passed» check runs of the pushed commit (with a `checks: read` token), counting only those GitHub Actions created (`app_id=15368`, since any GitHub App can name a check run «CI passed»), and deploys only when there is at least one and every one completed with success. It fails without deploying if one fails or is cancelled, or if they do not finish in 35 minutes. The one exception is a commit whose CI a newer push cancelled (`ci.yml` cancels a running CI on the same branch): when the commit's last CI run was cancelled, not failed, and the branch already moved on, the job ends green with a notice and the build and deploy jobs are skipped, since the newer commit, which contains this one, runs its own CI and deploy ([decision](decisions/2026-12-24-deploy-superseded-ci.md)). The job reads that CI run with an `actions: read` token. «Deploy main» checks `dev`'s last commit the same way.
- **The GitHub environments** hold the secrets and accept only their branch (`beta` ← `dev`, `production` ← `main`), so no other branch's run can read them, even if the workflow file changed on it. A required reviewer on `production` adds a person before every production deploy.
- **What remains trusted:** whoever can merge into `dev` (the review and the rulesets), the pinned wrangler and its lockfile, and the actions pinned by commit SHA.

### Secrets and variables

Names only; the values live in GitHub and Cloudflare, never in the repository, a `VITE_` variable or a workflow file.

| Name | Kind | Where it lives | Used by |
|---|---|---|---|
| `CLOUDFLARE_API_TOKEN` | Secret | GitHub environments `beta` and `production` | The deploy job of `deploy-cloudflare.yml`: a Cloudflare API token scoped to deploying this app's Workers |
| `CLOUDFLARE_ACCOUNT_ID` | Secret | GitHub environments `beta` and `production` | The same job |
| `MAIN_DEPLOY_KEY` | Secret | GitHub environment `main` | «Deploy main»: the private deploy key that fast-forwards `main` |
| `ENV_ID` | Worker variable | `wrangler.jsonc` (`"prod"` or `"beta"`) | The API proxy's `x-env-id` |
| `TURNSTILE_SITE_KEY` | Worker variable | Set on each Worker outside the repository, kept by `keep_vars` | `/app-config/captcha` |
| `LEGAL_CONTROLLER_NAME`, `LEGAL_CONTROLLER_DOCUMENT`, `LEGAL_CONTROLLER_ADDRESS`, `LEGAL_DPO_NAME`, `LEGAL_PRIVACY_EMAIL` | Worker variables, all optional | Set on each Worker outside the repository, kept by `keep_vars` | `/app-config/legal`: who operates this installation, named by the privacy notice and the terms |
| `CLOSED_BETA` | Worker variable, optional | Set on each Worker outside the repository, kept by `keep_vars`; `off` ends the closed beta | `/app-config/beta`: whether the «Beta fechado» strip and the «Relatar problema» tab show |

To try the configuration without deploying, run `npm run build`, then `deploy/node_modules/.bin/wrangler deploy --dry-run --env beta` (after `npm ci --prefix deploy --ignore-scripts`): it checks `wrangler.jsonc` and lists the files and bindings without uploading anything.
