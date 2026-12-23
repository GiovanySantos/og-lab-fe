# 2026-12-23: The privacy notice names the level and the XP

Decided by: owner (chose to put it in the same change as the XP, 2026-12-23), Tech Lead (how). Recorded in `src/features/legal/legalTexts.ts` and [contracts/profile/v1/](../../contracts/profile/v1/README.md) (`legal.default.json`, `legal.pending.json`).

- **Why.** Since [2026-12-18-xp-progression.md](2026-12-18-xp-progression.md) each action that earns XP is kept with its date, which is personal data, and the rule «Every pull request answers whether it touches personal data» (decisions, 2026-12-22) asks for the notice to say so in the same change.
- **What it says.** The XP earned by taking part, every action that earns it named, and the points the staff gives, with the reason; the date, the action and the points are kept, and no id of the content. It sets the level and what the level opens; it is kept while the account exists. The export already carries it, and erasing the account already erases it.
- **The version.** The privacy notice is now of 2026-12-23, and the terms stay of 2026-12-22. og-lab-be pins the same pair, so both change together, and a member who accepted the earlier pair accepts again. While only one side is deployed, no one can accept (`legal.outdated.json`), so both reach beta and production together.
