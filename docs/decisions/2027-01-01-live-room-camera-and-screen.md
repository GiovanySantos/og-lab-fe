# 2027-01-01: The app keeps the camera and screen capture for its own live class rooms

Decided by: the owner (Gio), who chose the Academia's own live class room on Cloudflare Realtime SFU (2026-12-31); found in the first beta test, 2027-01-01.

The Academia's live class room runs inside the app, on its own origin, and sends the teacher's camera and screen. The app's `Permissions-Policy` still turned both off (`camera=()`, `display-capture=()`), so the browser refused them without asking. It now keeps them for the app's own origin, as it already kept the microphone for «Canais»: `camera=(self), microphone=(self), display-capture=(self)`. No frame gets any of the three; geolocation, payment and USB stay off. `config/distAudit.ts` checks the built `_headers` for it.
