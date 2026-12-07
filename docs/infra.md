# Infrastructure

Where the app is published and how a commit gets there. The decision is in [decisions.md](decisions.md) ("2026-12-07: The v0 is published on Cloudflare, in production and beta").

## Architecture

| Environment | Address | Branch | Cloudflare Worker | GitHub environment |
|---|---|---|---|---|
| Production | https://oglab.app.br | `main` | `oglab-app-prod` | `production` |
| Beta | https://beta.oglab.app.br | `dev` | `oglab-app-beta` | `beta` |

- The app is a static bundle (`npm run build` → `dist/`) served by **Cloudflare Workers static assets**: an assets-only Worker with no script of ours, configured in [`wrangler.jsonc`](../wrangler.jsonc).
- `not_found_handling: "single-page-application"` serves `index.html`, with a 200, for every path that is not a file, so the browser router handles it; the app's own not-found page answers unknown paths.
- `workers_dev` and `preview_urls` are off: the app answers only on its two custom domains, never on a `*.workers.dev` address.
- **There is no backend yet.** What is published is the v0: the shell and a home page, with no sign-in and no request to og-lab-be (`src/app/v0/`). When the full app returns, og-lab-be must answer `/session`, `/admin` and `/academy` on the app's own origin (`src/lib/apiPaths.ts`); routing those paths to it is a later change to this setup.
- **The room is not published.** The v0 frames nothing: a build without `VITE_LIVE_ROOM_ORIGIN` sends `frame-src 'none'`.

### Headers

- The build writes `dist/_headers` (`hostingHeadersPlugin` in [`config/securityHeaders.ts`](../config/securityHeaders.ts)), which Cloudflare reads from the assets directory. The values come from the same source as `vite preview`:
  - every path (`/*`): the whole Content-Security-Policy, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, the crawler directive as `X-Robots-Tag` ([`config/crawlers.ts`](../config/crawlers.ts)) and `Strict-Transport-Security: max-age=31536000`, without `includeSubDomains` or `preload`: it binds only the host that sent it, and stays reversible, unlike the browsers' preload list;
  - Vite's hashed files (`/assets/*`): `Cache-Control: public, max-age=31536000, immutable`.
- `npm run test:dist` fails a build whose `dist/_headers` is missing or loses the robots directive or the CSP, and the deploy workflow checks the file exists before it deploys.

## Workflows

| Workflow | Trigger | What it does |
|---|---|---|
| `ci.yml` | Pull requests, pushes to `dev` and `main` | Lint, types, tests, builds, `test:dist`, the dependency audits of the app, the room and `deploy/`. No secret |
| `deploy-main.yml` («Deploy main») | By hand, from `dev` | Fast-forwards `main` to `dev`'s last commit once it passed CI ([workflow.md](workflow.md#7-release-dev-to-main)) |
| `deploy-cloudflare.yml` | Push to `dev` or `main` | Waits for «CI passed» on the pushed commit, builds the app in a job with no secret, then deploys the built files with `wrangler deploy --env beta` (from `dev`, GitHub environment `beta`) or `--env prod` (from `main`, environment `production`) |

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
- **The deploy job runs none of the app's code.** It checks out only `wrangler.jsonc`, `deploy/` and `.nvmrc` (sparse), installs the pinned wrangler with scripts off, downloads the build job's `dist/` from the same run (its digest is checked), and uploads it. Static files are uploaded, never executed.
- **CI first.** The `wait-for-ci` job polls the «CI passed» check of the pushed commit (with a `checks: read` token) and fails without deploying if it fails, is cancelled or does not finish in 35 minutes.
- **The GitHub environments** hold the secrets and accept only their branch (`beta` ← `dev`, `production` ← `main`), so no other branch's run can read them, even if the workflow file changed on it. A required reviewer on `production` adds a person before every production deploy.
- **What remains trusted:** whoever can merge into `dev` (the review and the rulesets), the pinned wrangler and its lockfile, and the actions pinned by commit SHA.

### Deploying by hand

Normally never needed. With the two values in the shell (never in a file of the repository):

```sh
npm ci && npm run build
npm ci --prefix deploy --ignore-scripts
CLOUDFLARE_API_TOKEN=… CLOUDFLARE_ACCOUNT_ID=… deploy/node_modules/.bin/wrangler deploy --env beta
```

`deploy/node_modules/.bin/wrangler deploy --dry-run --env prod` (or `--env beta`) checks `wrangler.jsonc` and lists the files without uploading anything.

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

### 4. Optional

- **`www`:** a proxied DNS record for `www` (for example an `AAAA` to `100::`) and a Redirect Rule (Rules › Redirect Rules) from `www.oglab.app.br/*` to `https://oglab.app.br/${1}`, status 301, keeping the query string.
- **Keep beta private:** Zero Trust › Access › Applications › Self-hosted, domain `beta.oglab.app.br`, with a policy that allows only the team's e-mails. Production stays open, since the v0 has nothing private.
