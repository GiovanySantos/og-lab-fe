# Início in mosaic (v1)

- Date: 2026-12-09, amended 2026-12-10. Status: the first delivery is built in the app against the mocks (`src/features/inicio/`); og-lab-be implements `contracts/home/v1/` in parallel.
- Sources: the owner's decisions of 2026-12-09 and 2026-12-10 ([decisions.md](../decisions.md)) and the final screens plan ([canvas](https://claude.ai/artifact/Cjp4NPHV7xp6LK3pbGQVyN), boards `V2Inicio`, `V2InicioAdmin`, `V2InicioVazio`, `V2InicioCarregando`, `V2InicioErro`, `V2InicioCelular`).
- Contract: [`contracts/home/v1/`](../../contracts/home/v1/README.md) for the notice board and the community rules.
- Depends on: the profile's pronoun ([profile.md](profile.md)) and the diaries' pins ([diaries.md](diaries.md#pinning)). Look: the mosaic ([design-system.md](../design-system.md#mosaic)).

## Tiles

Four tiles in the mosaic grid, as on the canvas; on a phone they stack in this order.

1. **Greeting** (`#1F6B35`): «Seja bem-vinda, [primeiro nome]!», «bem-vindo» or «bem-vinde» by the profile's pronoun (`ela`, `ele`, `elu`), «bem-vinde» when none is chosen. Below it, one short line («Bom te ver de novo por aqui.»). The first name is the first word of the display name. In its top right corner, the button that opens the community rules ([Community rules](#community-rules)).
2. **Feeds fixados** (`#2F5D46`): the member's pinned feeds from Discussões and Comunidade as pill links, each with its area («Discussões ·»), its title and its place. **No diaries here**: the one pinned diary has its own tile. A **gold dot** (`#E6C36A`, 10 px) marks a feed with messages newer than the member's last visit to it, with the hidden text «, tem novidade» for screen readers. It reads the pinned discussions from 2026-12-14 (plan phase 6): «Discussões · título · fórum»; then, from 2026-12-23, the pinned Comunidade tabs: «Comunidade · aba · grupo» ([community.md](community.md)), each list the most recently pinned first. With none, and for an account Discussões is closed to with no tab pinned, it reads «Nenhum feed fixado.»; either list failing shows the error with «Tentar novamente», which reads again the one that failed.
3. **Mural de avisos** (`#16201A` with its border): the community notices; see [Notice board](#notice-board). This is where Discord's `avisos-e-anuncios` lands. The welcome and the rules from Discord do **not** go here, since notices disappear in 24 hours: they are the community rules of the greeting tile.
4. **Diário fixado** (`#C9A24A`, the whole tile a link to the diary): the member's one pinned diary ([diaries.md](diaries.md#pinning)), from `GET /diaries/pinned`, with its title, «por @apelido» and its strains on the left and, from `md`, its last message on the right in a dark bubble as tall as the tile, «Última mensagem», cut at three lines, with «@apelido · dd/mm/aaaa HH:MM» (from the newest page of `GET /diaries/{id}/messages`; below `md` the bubble goes under the diary; owner, 2026-12-11, proposal A), and the dot when it `hasNew`, drawn in `tile-dark` on the gold, with the hidden text «, tem novidade». With no pin: «Nenhum diário fixado.» and «Ver diários» (decisions, 2026-12-11).

No tile repeats what the page already says: no section-title tiles, counters or tips ([design-system.md](../design-system.md#mosaic)).

## Notice board

Decided by the owner (2026-12-10). Contract: [`contracts/home/v1/`](../../contracts/home/v1/README.md).

- **A notice** has a title (1 to 80 characters), a text (1 to 500 characters), its publication date and its expiry. The text is **plain text with clickable links**: `http` and `https` URLs become links when it is shown, opening in a new tab; nothing else is ever a link, and there is no HTML, markdown or image.
- **It lasts 24 hours** from its publication, counted by og-lab-be, and then disappears for everyone. Editing does not restart the 24 hours. The board reads only the notices still valid, newest first.
- **No limit** on how many notices are valid at once. **The tile shows the 3 newest**, each with its title, its date and a summary of up to two lines of its text (cut with an ellipsis; links in the summary are plain text). Each notice in the tile is a button that **opens the whole notice** in a `Dialog` titled by the notice's title, with its date and its full text, links clickable. Under the three, **«Ver todos»** opens the list of every valid notice, newest first, each opening the same way. «Ver todos» shows whenever there is at least one notice.
- **Only admins create, edit and remove** (`V2InicioAdmin`): «Novo aviso» on the tile, and «Editar» and «Excluir» on the opened notice. Creating and editing use a `FormDialog` with «Título» and «Texto», each with its limit counted as the admin types; removing uses a `ConfirmDialog` with `tone="danger"` («Excluir este aviso?»). Members only read: they see none of these controls, and og-lab-be refuses them anyway.
- **Refusals** shown in the dialog that made the request: a notice that expired or was deleted meanwhile («Este aviso já expirou ou foi excluído.», and the board reads again), a refused field (next to it, with focus on it, from the app's own check), «Não foi possível salvar. Confira os campos.» when og-lab-be refuses an input (`invalid-input.json` names no field; owner, 2026-12-10), and the design system's error for the rest. A member who is not an admin never reaches a write.

## Community rules

Decided by the owner (2026-12-10). Contract: [`contracts/home/v1/`](../../contracts/home/v1/README.md).

- **The button.** In the top right corner of the greeting tile, an icon button with an alert icon (inline SVG, `aria-hidden`), at least 44 × 44 px, named «Regras da comunidade» (its accessible name, also its tooltip). It shows the kit's focus ring and follows the tile's hover and press states; it is one Tab stop, right after the greeting's text.
- **The alert.** While the member has not accepted the current version, the button shows the alert: a gold (`og-gold`) dot on the icon, and «, aceite pendente» added to its name for screen readers (`aria-describedby` to a hidden note), so the colour never carries the meaning alone. Once accepted, the button stays, for rereading, without the dot or the note. A new version brings the alert back for everyone.
- **The dialog.** The button opens a `Dialog` titled «Regras da comunidade», with the version's date («Atualizadas em 10/12/2026») and the full text, links clickable, scrolling inside the dialog when long. While not accepted, it ends with «Li e aceito» (primary) and «Fechar» (secondary, focus starts on it); accepting reads «Aceitando…» while the request runs, then closes the dialog with focus back on the button and a status line «Regras aceitas.». Once accepted, it ends with «Fechar» alone and the line «Você aceitou esta versão.». If the rules changed while it was open, the dialog shows the new text and says «As regras mudaram enquanto você lia. Leia de novo antes de aceitar.».
- **Editing.** Admins edit the text from the same dialog («Editar regras», a `FormDialog` with one long «Texto» field, 1 to 10 000 characters). Every saved change publishes a new version, which asks every member to accept again; the dialog says so before saving («Salvar publica uma nova versão, e todos precisam aceitar de novo.»). Publishing counts as the admin's own acceptance.
- **Versions and acceptance.** og-lab-be numbers the versions and records each member's acceptance of each version, with its time.
- **Not blocking** (owner, 2026-12-10): not accepting changes nothing else in the app; only the button's alert reminds the member ([decisions.md](../decisions.md)).
- **No rules yet** (owner, 2026-12-10): the button is always on the greeting tile. While no version was ever published it shows no alert, and its dialog says «As regras ainda não foram publicadas.»; admins also get «Escrever regras» there.
- **Later**: the 10 000-character limit of the rules may change. Every change of the rules asks every member to accept again; today only the button's alert says so, and once notifications exist, a change will also send a notification asking to accept again.

## First delivery

The Início ships right after this specification, before Diários, Discussões and Comunidade exist. Until each of those areas exists:

- **Diário fixado** was always empty, with no «Ver diários», until the Diários page existed; it now reads the pinned diary (see "Tiles", decisions 2026-12-11).
- **Feeds fixados** was always empty («Nenhum feed fixado.») until Discussões had its contract and routes; it now reads the pinned discussions (see "Tiles", decisions 2026-12-14) and the pinned Comunidade tabs (2026-12-23).
- The greeting, the community rules and the notice board work in full.

## States

- **Empty** (`V2InicioVazio`): no pins and no notices. The greeting stays; the pinned feeds tile reads «Nenhum feed fixado.»; the notices tile reads «Nenhum aviso por enquanto.»; with no pinned diary, its tile reads «Nenhum diário fixado.» and invites to «Ver diários» (link to the list).
- **Loading** (`V2InicioCarregando`): each tile keeps its size and shows a still placeholder (no shimmer under `prefers-reduced-motion`), and the greeting waits for the profile rather than guessing a pronoun.
- **Error** (`V2InicioErro`): a tile whose data failed shows the design system's error message with «Tentar de novo»; the others still render. Errors never move the grid: from `md` the pinned diary's row is a fixed share of the window, and on a phone its tile keeps the loaded tile's height in every state. A pinned diary whose last message could not be read still shows and links, with «Não foi possível carregar a última mensagem.».

## First sign-in: the nickname

Decided by the owner (2026-12-09). Canvas: «Início — primeiro acesso (pede @apelido)».

- Every member who has no `@apelido`, new or existing, gets a **required dialog over Início** at sign-in: the `@apelido` field and the warning «Seu @apelido é público. Ele aparece para todos os membros, nos seus diários, nas discussões e nas aulas ao vivo. Não use seu nome real nem dados que identifiquem você.», with one action, «Salvar».
- **An account without a name** (`GET /profile` answers `displayName: ""`, owner 2026-12-10) is asked for its «Nome» (required, 1 to 64 characters) in the same dialog, above the `@apelido`; the title then reads «Seu nome e seu @apelido». An account that has a name sees only the `@apelido`, and one that has a nickname but no name sees only «Nome» («Seu nome»).
- **It cannot be skipped**: no close button, Esc does nothing, focus stays inside the dialog, and nothing else in the app, the menu and «Sair» included, is usable until it is saved. The nickname is required: the only way on is to save one.
- Saving calls `PUT /profile/identity` ([`contracts/profile/v1/`](../../contracts/profile/v1/README.md)); a taken or reserved nickname shows «Esse @apelido já está em uso.» next to the field, with focus on it. Once saved the dialog closes and Início is usable; the nickname is edited later in the profile.
- The server stays the rule: an account without a nickname is refused by the diary routes (`nickname-required`).

## Pronoun at sign-up

Later, the invite's «definir senha» step also asks the pronoun (optional, same three choices), so the first Início already greets correctly. Until then a member sets it in the profile.

## Contract

The greeting reads `GET /profile` ([`contracts/profile/v1/`](../../contracts/profile/v1/README.md)); the pinned diary reads `GET /diaries/pinned` ([`contracts/diaries/v1/`](../../contracts/diaries/v1/README.md)), whose `hasNew` drives the gold dot. The pinned feeds read `GET /discussions/pinned` ([`contracts/discussions/v1/`](../../contracts/discussions/v1/README.md)) and `GET /community/pinned` ([`contracts/community/v1/`](../../contracts/community/v1/README.md)), whose `hasNew` drives the gold dot. The notice board and the community rules read and write [`contracts/home/v1/`](../../contracts/home/v1/README.md): `GET /home/notices` for the tile and «Ver todos», the admins' notice writes, `GET /home/rules` for the button's alert and the dialog, `POST /home/rules/accept`, and the admins' `PUT /home/rules`. Rules and notices share one contract because both belong to Início alone, share its `/home` prefix and ship together.

## Settled with the owner

- 2026-12-09: one pinned diary per member, shown in its own tile; notices last 24 hours.
- 2026-12-10: no «Sair» inside the nickname dialog; the notice board's limits and format, 3 notices on the tile and «Ver todos»; the community rules on the greeting tile, accepted per version; the empty tiles of the first delivery; accepting the rules does not block the app.

## Open questions

None. The one about whether accepting the rules blocks the app was closed by the owner on 2026-12-10: it does not ([decisions.md](../decisions.md)).
