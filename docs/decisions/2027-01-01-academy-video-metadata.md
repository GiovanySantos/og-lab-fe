# 2027-01-01: og-lab-be removes a lesson video's metadata; the app never sees a refusal for it

Decided by:
- The owner (2027-01-01): OG Lab cleans a lesson video's metadata itself, as it does a photo's; the Mestre is never made responsible for it and never refused for it. Nothing with metadata is stored or served, and nothing is re-encoded.
- The technique is og-lab-be's (`docs/decisions/2027-01-01-academy-video-metadata.md` there): each part is cleaned in the Worker before R2 stores it, part 1 holding `ftyp` and the whole `moov`, the later parts by the plan part 1 gave.

## What changes here

- **Contract, academy v1 (amended 2027-01-01).** `video-invalid.json` lost the reasons `metadata` and `extraTracks` and may now answer part 1 (a file not of the lesson's form is refused as soon as its index is read). `parts-missing.json` also answers a later part sent before part 1 is stored. Readings 13 and 14 say the server cleans each part; part 1 goes first, and a part 1 sent again with other bytes makes the server forget the later parts.
- **The app.** `videoInvalidReasons` drops the two reasons, and `videoRules.ts` their messages; a 422 on a part shows the same message a 422 on completing shows. A `parts-missing` on a part sends the upload back to what is missing, as on completing. The mocks answer it for a later part before part 1.
- **The converter keeps `tags: {}` and `tracks: 'primary'`** as belt and braces: they make a smaller file and less to clean, but the server is the guarantee, and the app never relies on the browser for privacy (AGENTS.md).
