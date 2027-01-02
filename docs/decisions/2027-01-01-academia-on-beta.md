# 2027-01-01: The Academia OG is routed on the beta before it ships

Decided by: the owner («vamos desenvolver e testar», 2027-01-01, on testing the live classes and the recorded courses with the real services before publishing); the shape below by this change, agreed with the thread that publishes the Academia.

- **What.** On the closed beta's host, `beta.oglab.app.br`, the app runs `academiaRoutes`: the Academia OG, its live class room and «Gestão › Academia» routed and in the menu, with the live classes' in-app notice. Everywhere else it runs the published `routes`, unchanged. The choice is `routesForHost` (`src/app/academiaPreview.ts`), made once in `App.tsx`; `routes.tsx` and the navigation are not touched.
- **Why the host.** `dev` deploys to the beta and `main` to production from the same build steps, and the build allows no `VITE_` variable but the room's origin (`config/publicEnv.ts`), so the host the page was served from is the one signal that needs no new build variable, Worker route or request before the first render.
- **Why now.** The live class room and the video playback had only been tried against stand-ins; they need real accounts, og-lab-be's Worker, Cloudflare Realtime SFU and R2 before the area is shown to members.
- **Personal data.** The privacy notice is updated for the whole Academia by the publishing change, not yet. Until then the beta test should be run with the team's own accounts: a room keeps each entry's presence for 120 days (og-lab-be, `docs/decisions/2026-12-31-academy-live-classes.md`), and a lesson keeps its progress.
- **Until.** The publishing change routes the Academia in `routes`; a later change then removes `routesForHost`.

Later: 2027-01-01-publish-academy.md routes the Academia in `routes` for every host and removes `routesForHost`.
