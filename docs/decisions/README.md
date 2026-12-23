# Decisions, one file each

Since 2026-12-22 every new dated decision of `og-lab-fe` is a file of its own in this folder. The entries up to that day stay in [decisions.md](../decisions.md), which takes no new entries; its introduction (who the owner, the repository owner and the Tech Lead are, and what the log does not repeat) still applies here.

Parallel pull requests used to add their entry at the same end of `decisions.md` and collided there. A new file per decision gives each one its own path, so two branches never edit the same lines. See [2026-12-22-one-file-per-decision.md](2026-12-22-one-file-per-decision.md).

## How to add one

- Name the file `YYYY-MM-DD-<topic>.md`: the day it was decided, then a few lowercase words joined by hyphens, such as `2026-12-23-diary-images.md`. The names sort by date, so this folder's listing is the log in order. Two decisions of the same day need different topics.
- Start it with `# YYYY-MM-DD: <title>`, the same date as the name, then `Decided by:` and the decision, as the entries of `decisions.md` do.
- Never rewrite an entry. A later decision that changes an earlier one says which one it replaces, and the earlier one gets a last line `Later: see <file>.` pointing to it, whether it lives here or in `decisions.md`.
- Cite an entry by its file, such as `docs/decisions/2026-12-23-diary-images.md`. A citation such as `decisions, 2026-12-09` still means an entry of `decisions.md`.

`config/decisionsLog.test.ts` checks the names, the headings and that `decisions.md` gains no entry dated after 2026-12-22.
