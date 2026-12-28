# 2026-12-28: A closed beta strip and a bug report that works when the app does not

Decided by: the owner («Estamos chegando na reta final e quase abrindo a app para o público… precisamos de um meio de reportar bugs e erros que seja independente e não seja afetado pelos bugs da app que vão ser reportados»), who approved the plan «Relato de bugs do beta fechado» with one change: no e-mail to the team on each report, the triage is a panel. The shape below by the Tech Lead. Spec: [docs/specs/beta.md](../specs/beta.md). The backend's side is og-lab-be's `docs/decisions/2026-12-28-beta-reports.md`.

- **A strip «Beta fechado» and a gold tab «Relatar problema»** on every page of the members' app, in production and in beta, until the `CLOSED_BETA` Worker variable reads `off`. On a phone both take as little room as they can: a 28 px strip with no link, and the tab's icon alone.
- **Independent of the app.** Their own React root, the browser's `fetch`, and a journal started before the app; when the app's tree fails, the report still opens and sends. Reports without a session are accepted, without an image.
- **What goes along on its own**: the page, the build, the browser, the screen, the connection, preferences, and the last 80 steps of the journal; the tester reads all of it before sending. Nothing typed elsewhere, no body, query string, cookie, token or password.
- **One image**, chosen or pasted, no video, for a signed-in member, through media v1, so og-lab-be strips its metadata.
- **Retention**: 180 days ([2026-12-28-privacy-notice-for-beta-reports.md](2026-12-28-privacy-notice-for-beta-reports.md)).
- **Triage** is the «Bugs» tab of «Gestão», built in its own task: managing reported bugs, grouped by their cause, never a conversation with the tester.

Later: on a phone, see [2026-12-28-phone-layout.md](2026-12-28-phone-layout.md).
