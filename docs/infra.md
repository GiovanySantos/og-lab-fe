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
- **og-lab-be is reached only through the Worker.** The browser calls `/session`, `/admin` and `/academy` on the app's own origin (`src/lib/apiPaths.ts`); the Worker forwards them to og-lab-be's `oglab-api` Worker, which has no public route ([API proxy](#api-proxy)).
- **The room is not published.** The app routes no live class yet and frames nothing: a build without `VITE_LIVE_ROOM_ORIGIN` sends `frame-src 'none'`.

### API proxy

`worker/index.ts`, built by `npm run build` (`vite.worker.config.ts`) into `dist-worker/index.js`, one ES module with no import, which `wrangler.jsonc` uploads as it is (`main`, `no_bundle: true`).

- **When it runs.** `assets.run_worker_first` lists `/session`, `/session/*`, `/admin`, `/admin/*`, `/academy` and `/academy/*` (`*` matches deeply), the paths of `apiPathPattern`, plus `/assets/*` and `/app-config/captcha`; `config/wrangler.test.ts` holds them in step. Every other request, the files at the root and the SPA's navigations, is served by static assets without invoking the script. Should another path ever reach the script, it hands it to the `ASSETS` binding and adds the headers of `dist/_headers` itself, with the full app CSP (built with no room origin, so it frames nothing): that path only fails closed.
- **Hashed files (`/assets/*`).** The script asks the `ASSETS` binding for the file, without the browser's `If-None-Match` and `If-Modified-Since`, and adds the headers of `dist/_headers` itself (Cloudflare does not apply `_headers` to what a script answers), with `Cache-Control: public, max-age=31536000, immutable`. A path the build does not have comes back from the binding as the SPA's index.html (`not_found_handling`); the script answers it, and any non-2xx, with a bare 404 and `Cache-Control: no-store`, so no cache keeps an HTML page for a year under a script's name (docs/decisions.md, 2026-12-09).
- **The Turnstile site key (`GET /app-config/captcha`).** Answers `{ "siteKey": "…" }` with `Cache-Control: no-store` from the variable **`TURNSTILE_SITE_KEY`**, which is not in `wrangler.jsonc`: it is set per environment in Cloudflare's dashboard (below), and `keep_vars: true` keeps it across deploys. Without a well-formed key it answers a bare 503, and the recovery page says the check could not load; anything but `GET` or `HEAD` gets 405.
- **Where it sends.** To the **service binding `API`**, bound to the Worker **`oglab-api`** (og-lab-be's single Worker, deployed by og-lab-be, with no public route), in both environments. A service binding is an internal call inside the account: no public hop, no extra request billed to the caller.
- **The environment.** og-lab-be serves both environments and picks the Supabase project from the request header `x-env-id`. The script deletes whatever `x-env-id` the browser sent and sets the value of the wrangler variable **`ENV_ID`**: `"prod"` in `env.prod`, `"beta"` in `env.beta`. A browser cannot pick the other environment's project.
- **The client's address.** `X-Forwarded-For` is overwritten with `CF-Connecting-IP`, never appended to, so a value the client sent never reaches og-lab-be's rate limits; without `CF-Connecting-IP` the header is removed. The other address headers a client can send, `Forwarded`, `X-Real-IP`, `True-Client-IP` and `X-Client-IP` (`droppedAddressHeaders`), are deleted, so none can pass for the client's address in og-lab-be. `CF-Connecting-IP` itself is kept: Cloudflare sets it, and a client cannot.
- **Kept intact.** The method, path, query, body, `Origin`, `Cookie` and every other request header not named above, and og-lab-be's status, body and every `Set-Cookie`. Redirects go back to the browser (`redirect: 'manual'`).
- **Headers on API responses.** `_headers` covers only static files, so the script adds the same `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Cross-Origin-Opener-Policy`, `Cross-Origin-Resource-Policy`, `Permissions-Policy`, `X-Robots-Tag` and `Strict-Transport-Security` (from `config/baseHeaders.ts`, the source of `dist/_headers`), with `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'`. It sets `Cache-Control: no-store` when og-lab-be sent no `Cache-Control`, and always on `/session` and `/session/*`, whose answers carry tokens.
- **Fails closed.** Without the `API` binding, without `ENV_ID` or with a value other than `prod` or `beta`, or when the binding throws, it answers 502 with an empty body and `Cache-Control: no-store`, naming nothing.
- **Ordering with og-lab-be.** A Worker whose service binding names a service that does not exist fails to deploy. **The frontend deploy requires the `oglab-api` Worker to exist in the account**: og-lab-be's first deploy comes before the first deploy of this setup, and the pull request that added it is merged only after it.

### Headers

- The build writes `dist/_headers` (`hostingHeadersPlugin` in [`config/securityHeaders.ts`](../config/securityHeaders.ts)), which Cloudflare reads from the assets directory. The values come from the same source as `vite preview`:
  - every path (`/*`): the whole Content-Security-Policy, Trusted Types included, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Resource-Policy: same-origin`, a `Permissions-Policy` that turns off the camera, the microphone, geolocation, screen capture, payment and USB, the crawler directive as `X-Robots-Tag` ([`config/crawlers.ts`](../config/crawlers.ts)) and `Strict-Transport-Security: max-age=31536000; includeSubDomains`, without `preload`: every web host of the zone is https-only and the mail hosts (`send`, `rsend`) serve no web traffic, and it stays reversible, unlike the browsers' preload list;
  - Vite's hashed files (`/assets/*`): `Cache-Control: public, max-age=31536000, immutable` (the script sets the same, since it now serves them);
  - `/definir-senha` and `/definir-senha/*`: `Cache-Control: no-store`, so the e-mailed token is never cached, with or without a trailing slash;
  - `/esqueci-senha` and `/esqueci-senha/*`: `! Content-Security-Policy`, then the recovery page's own CSP (`recoveryPageCsp`), which lets in Turnstile's script and frame from `https://challenges.cloudflare.com` and one Trusted Types policy, `oglab-turnstile`. The detach comes after the `/*` block, as Cloudflare applies the rules in file order.
- There is no `Cross-Origin-Embedder-Policy`: it would need every framed page and every resource, the room and Zoom's included, to opt in.
- The room's build writes `room/dist/_headers` the same way (`roomHeadersPlugin` in [`room/config/roomHeaders.ts`](../room/config/roomHeaders.ts)), for when the room is published: the room's CSP, whose `frame-ancestors` names only the app origin, the same fixed headers without `X-Frame-Options` (the app frames the room), a `Permissions-Policy` that keeps the camera, the microphone and screen capture for the room's own origin, the crawler directive and HSTS.
- `npm run test:dist` fails a build whose `dist/_headers` or `room/dist/_headers` is missing or loses the robots directive, the CSP (with Trusted Types for the app, with `frame-ancestors` set to one origin for the room), the isolation headers or the Permissions-Policy, or gains a COEP; for the app, also one that loses HSTS's `includeSubDomains` or gains `preload`, loses `no-store` on either `/definir-senha` block, or loses or widens the recovery page's CSP. The deploy workflow checks `dist/_headers` exists before it deploys.

### Turnstile (the captcha of «Esqueci minha senha»)

Set once per environment by the owner; nothing of it is in the repository (docs/decisions.md, 2026-12-09).

1. In Cloudflare's dashboard, **Turnstile › Add widget**: mode **Managed**, hostnames `oglab.app.br` and `beta.oglab.app.br` (one widget for both, or one per environment). It gives a site key (public) and a secret key (og-lab-be's secret).
2. The site key: **Workers & Pages › `oglab-app-prod` › Settings › Variables and Secrets › Add**, type **Text**, name `TURNSTILE_SITE_KEY`; the same on `oglab-app-beta` with that environment's key. `keep_vars` keeps it on every deploy. Until it is set, `/app-config/captcha` answers 503 and recovery cannot be sent.
3. The secret key goes to og-lab-be, as its docs say; never here.

## Workflows

| Workflow | Trigger | What it does |
|---|---|---|
| `ci.yml` | Pull requests, pushes to `dev` and `main` | Lint, types, tests, builds, `test:dist`, the dependency audits of the app, the room and `deploy/`. No secret |
| `deploy-main.yml` («Deploy main») | By hand, from `dev` | Fast-forwards `main` to `dev`'s last commit once it passed CI ([workflow.md](workflow.md#7-release-dev-to-main)) |
| `deploy-cloudflare.yml` | Push to `dev` or `main` | Waits for «CI passed» on the pushed commit, builds the app and the Worker script in a job with no secret, then deploys the built files with `wrangler deploy --env beta` (from `dev`, GitHub environment `beta`) or `--env prod` (from `main`, environment `production`) |

So a merge into `dev` deploys beta, and «Deploy main» deploys production once its push to `main` passes CI.

- If the branch moved on before the deploy, the run skips it: the newer commit's own run deploys it, so an older commit never overwrites a newer one.
- Deploys of one environment run one at a time, without cancelling each other.
- wrangler is pinned exactly in [`deploy/package.json`](../deploy/package.json), with its own lockfile, so it never enters the app's install: `npm ci --prefix deploy --ignore-scripts`. Dependabot proposes its updates like the app's. `overrides` lifts its `ws` to `^8.23.1` (decisions, 2026-12-07).
- Every job's token is read-only.

### Deploy workflow security

The Cloudflare token can replace what https://oglab.app.br serves, so the workflow keeps it away from any code that is not already trusted:

- **Trigger: `push` to `dev` or `main` only.** Neither branch takes a direct push: `dev` changes only through a reviewed pull request with a green CI, `main` only through «Deploy main». Every job checks out `github.sha`, the pushed commit, never a ref read from an event. Pull requests, forks and other branches never start the workflow.
- **No `workflow_run` and no `pull_request_target`.** A first version deployed from `workflow_run` of CI, checking out `workflow_run.head_sha`. It guarded that with `event == 'push'`, the head repository and the branch tip, but that is the shape of the "untrusted checkout" attack (a fork's pull request from a branch named `dev` also reports `head_branch: dev`), and CodeQL flagged it. The `push` trigger removes the question instead of guarding it.
- **The build has no secret.** The `build` job runs `npm ci` (install scripts off) and `npm run build`, which executes the app's dependencies (Vite and its plugins), with no environment and no secret. A compromised package can break the build, but cannot read the token.
- **The deploy job runs none of the app's code.** It checks out only `wrangler.jsonc`, `deploy/` and `.nvmrc` (sparse), installs the pinned wrangler with scripts off, downloads the build job's `dist/` and `dist-worker/` from the same run (their digests are checked), and uploads them. Static files are uploaded, never executed. The Worker script was bundled in the build job; `no_bundle` makes wrangler upload it as it is, so the deploy job runs no bundler over the app's code. It runs on Cloudflare, never in the job.
- **CI first.** The `wait-for-ci` job polls the «CI passed» check runs of the pushed commit (with a `checks: read` token), counting only those GitHub Actions created (`app_id=15368`, since any GitHub App can name a check run «CI passed»), and deploys only when there is at least one and every one completed with success. It fails without deploying if one fails or is cancelled, or if they do not finish in 35 minutes. «Deploy main» checks `dev`'s last commit the same way.
- **The GitHub environments** hold the secrets and accept only their branch (`beta` ← `dev`, `production` ← `main`), so no other branch's run can read them, even if the workflow file changed on it. A required reviewer on `production` adds a person before every production deploy.
- **What remains trusted:** whoever can merge into `dev` (the review and the rulesets), the pinned wrangler and its lockfile, and the actions pinned by commit SHA.

### Deploying by hand

Normally never needed. With the two values in the shell (never in a file of the repository):

```sh
npm ci && npm run build
npm ci --prefix deploy --ignore-scripts
CLOUDFLARE_API_TOKEN=… CLOUDFLARE_ACCOUNT_ID=… deploy/node_modules/.bin/wrangler deploy --env beta
```

`deploy/node_modules/.bin/wrangler deploy --dry-run --env prod` (or `--env beta`) checks `wrangler.jsonc`, lists the files and the bindings (`env.API (oglab-api)`, `env.ASSETS`, `env.ENV_ID`) without uploading anything. Run `npm run build` first: it needs `dist/` and `dist-worker/index.js`.

## One-time setup (owner)

Done once, before the first deploy, in this order.

### 1. Cloudflare

1. The zone `oglab.app.br` is on the Cloudflare account, with its nameservers pointed at Cloudflare and the zone active. No DNS record for `oglab.app.br` or `beta.oglab.app.br` may exist yet: the custom domains create their own.
2. **Account ID:** in the dashboard, the account's home (or the zone's overview), "Account ID". Copy it.
3. **API token:** My Profile › API Tokens › Create Token › Custom token, with only:
   - Account › **Workers Scripts › Edit**, on this account;
   - Zone › **Workers Routes › Edit**, on zone `oglab.app.br` only;
   - Zone › **DNS › Read**, on zone `oglab.app.br` only.

   No other permission and no other zone. Optionally restrict it by client IP and give it an expiry. Copy the token once; Cloudflare does not show it again.

   If the first deploy refuses to attach a custom domain for lack of a permission, add Zone › **DNS › Edit** on `oglab.app.br` to the same token, and nothing more.

### 2. GitHub

Settings › Environments:

1. **`beta`**: Deployment branches and tags › Selected branches › add `dev`. Environment secrets: `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.
2. **`production`**: Deployment branches and tags › Selected branches › add `main`. The same two secrets. Optionally add yourself as a required reviewer, so every production deploy waits for a click.

Never store the token as a repository secret, in a `VITE_` variable or in a file.

### 3. First deploy

Merging the pull request that adds this setup into `dev` runs CI, then deploys beta. Run «Deploy main» to publish production. Then check https://beta.oglab.app.br and https://oglab.app.br answer with the greeting, and that `curl -sI https://oglab.app.br` shows the `content-security-policy`, `x-robots-tag` and `strict-transport-security` headers.

### 4. Sign-in through og-lab-be

Before merging the pull request that adds the API proxy:

1. og-lab-be's first deploy has created the Worker **`oglab-api`** in the same Cloudflare account, with no route and no `workers.dev` address. Check it under Workers & Pages.
2. Nothing else to configure here: the binding `API` and the variable `ENV_ID` come from `wrangler.jsonc`, and the API token's **Workers Scripts › Edit** already covers a service binding. No new secret.
3. After the deploy, check that `curl -s -o /dev/null -w '%{http_code}' -X POST https://beta.oglab.app.br/session/refresh` answers og-lab-be's status (not 502), and that signing in on beta works.

### 5. Optional

- **`www`:** a proxied DNS record for `www` (for example an `AAAA` to `100::`) and a Redirect Rule (Rules › Redirect Rules) from `www.oglab.app.br/*` to `https://oglab.app.br/${1}`, status 301, keeping the query string.
- **Keep beta private:** Zero Trust › Access › Applications › Self-hosted, domain `beta.oglab.app.br`, with a policy that allows only the team's e-mails. Production stays open: everything private there is behind the sign-in.
