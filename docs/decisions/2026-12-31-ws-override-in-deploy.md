# 2026-12-31: `ws` 8.23.4 again under wrangler in `deploy/`

Decided by: the Tech Lead, to keep the «Dependency audit» CI job green; og-lab-be made the same choice the same day (its DD-011). The owner can reverse it.

- A new advisory reaches `ws` up to 8.23.3, which wrangler 4.176.2's `miniflare` 5.20261217.1 declares, so `npm --prefix deploy audit --audit-level=high` failed for every pull request, `dev` included.
- `deploy/package.json` gets back an `overrides` block with `ws` pinned to 8.23.4, the fixed release: `npm ls --prefix deploy ws` shows 8.23.4 overridden and the audit reports nothing. It replaces the removal in [2026-12-27-wrangler-without-ws-override.md](2026-12-27-wrangler-without-ws-override.md).
- Remove the override when a wrangler release brings a `miniflare` that depends on a fixed `ws` by itself.
