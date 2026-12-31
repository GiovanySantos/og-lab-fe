# 2026-12-28: Voice channels on Cloudflare Realtime SFU

Decided by: the owner (canvas «Canais de voz e cotas na Saúde», approved on 2026-12-28 in its second version, and «aprovado o plano do canais, bora implementar»).

- «Canais» becomes the app's voice rooms ([docs/specs/voice.md](../specs/voice.md), `contracts/voice/v1/`), on Cloudflare Realtime SFU, with og-lab-be holding its secret and negotiating every track. RealtimeKit's ready room was set aside: it charges every listener by the minute.
- Everyone enters muted and anyone may speak when they want: no turns or speaking slots (the owner, replacing the canvas's first version). og-lab-be transmits at most 6 voices at once, chosen by who spoke most recently, without showing it, so microphones left on do not multiply the cost (the coordinator's recommendation, taken on 2026-12-28).
- Each room takes 50 people. Voice only in v1: no camera or shared screen, which cost about thirty times as much.
- «Dados» › «Saúde» gets a «Canais de voz» tile with the month's audio against the 1,000 GB free tier, the rooms now and the month's forecast, gold from 80 % or when the forecast passes the tier.
- The app's Permissions-Policy keeps the microphone for its own origin, `microphone=(self)`, in place of `microphone=()` (decisions.md, 2026-12-07): the browser asks the reader only when they enter a room, and the room never reaches the microphone. The camera and screen capture stay off. `config/distAudit.ts` checks the built headers for it.
- `/voice` joins `apiPathPattern` and `assets.run_worker_first`. The dev proxy forwards WebSockets (`ws: true`) and the hosting Worker hands back og-lab-be's `101` untouched, so the room's socket reaches og-lab-be on the app's own origin.

Later: see [2026-12-28-voice-channel-management.md](2026-12-28-voice-channel-management.md).

Later: see [2026-12-31-realtime-and-durable-objects-in-saude.md](2026-12-31-realtime-and-durable-objects-in-saude.md).
