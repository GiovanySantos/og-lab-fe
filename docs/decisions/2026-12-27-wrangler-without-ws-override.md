# 2026-12-27: wrangler 4.173.1, without the `ws` override

Decided by: owner (asked for Dependabot's updates to be resolved, 2026-12-27); the removal applies the condition the 2026-12-07 entry of [decisions.md](../decisions.md) («The v0 is published on Cloudflare, in production and beta») set for it.

- `deploy/package.json` pins `wrangler` 4.173.1 exactly (published 2026-12-10, past Dependabot's seven-day cooldown), replacing 4.169.1, as Dependabot proposed in #59.
- wrangler 4.173.1 depends on `miniflare` 5.20261208.1, which declares `ws` 8.23.1 itself, a release outside GHSA-37g9-w4hg-h9qr. The `overrides` block that lifted `ws` to `^8.23.1` is removed: `npm ls --prefix deploy ws` shows 8.23.1 without an override, and `npm audit --prefix deploy` reports nothing.

Later: see 2026-12-31-ws-override-in-deploy.md.
