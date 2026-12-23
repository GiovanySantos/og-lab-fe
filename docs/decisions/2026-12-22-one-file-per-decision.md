# 2026-12-22: One file per decision

Decided by: Tech Lead (asked to stop the repeated conflicts in the decision log while keeping its history, 2026-12-22). The owner can reverse it.

- Each new decision is a file of its own, `docs/decisions/YYYY-MM-DD-<topic>.md`, starting with `# YYYY-MM-DD: <title>`. The rules are in [README.md](README.md).
- `docs/decisions.md` keeps every entry up to 2026-12-22, unchanged, and takes no new ones. A "Later:" line may still be added under one of its entries when a new decision replaces it.
- Why: every pull request added its entry at the end of `decisions.md`, so any two open at once conflicted there (twice on #84). Git's `merge=union` would merge such appends, but GitHub does not apply merge drivers from `.gitattributes` to pull requests, so they would still show the conflict.
- `config/decisionsLog.test.ts`, part of `npm run check`, refuses a misnamed file, a heading whose date differs from the name, and a new entry in `decisions.md`.
