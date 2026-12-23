# 2026-12-22: «Baixar meus dados» carries the photos (LGPD)

Decided by: owner (asked to carry out the LGPD plan, 2026-12-21; «tem que deixar fácil a opção de apagar a própria conta e todos os dados de fotos e etc»), Tech Lead (how). Recorded in `contracts/media/v1/` (reading 9), `contracts/profile/v1/` (reading 11), [specs/profile.md](specs/profile.md) and og-lab-be's migration `20261223130000`.

- **One archive.** The button saves `oglab-meus-dados-AAAA-MM-DD.zip`: the export as `dados.json` and each of the account's own images as `imagens/<id>.<jpg|png|webp>`. The text says the photos come too.
- **The app reads the files.** og-lab-be lets an account read its own attached images under `GET /media/images/{id}`; the app reads each one the export lists, one at a time, within the reads' limit. A ZIP built by the Worker would read every file in one invocation, beyond the free plan's limits.
- **No dependency.** `src/lib/zip.ts` writes a stored ZIP (no compression: the images are already compressed and the JSON is small) with the CRC-32 by hand, in about a hundred lines with their own tests.
- **Gone meanwhile.** An image deleted or expired between the export and its read answers 404 and is left out; any other failure fails the export, so no archive misses a file silently.
