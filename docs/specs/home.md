# Início in mosaic (v1)

- Date: 2026-12-09. Status: specified, not built.
- Sources: the owner's decisions of 2026-12-09 ([decisions.md](../decisions.md)) and the final screens plan ([canvas](https://claude.ai/artifact/Cjp4NPHV7xp6LK3pbGQVyN), boards `V2Inicio`, `V2InicioAdmin`, `V2InicioVazio`, `V2InicioCarregando`, `V2InicioErro`, `V2InicioCelular`).
- Depends on: the profile's pronoun ([profile.md](profile.md)) and the diaries' pins ([diaries.md](diaries.md#pinning)). Look: the mosaic ([design-system.md](../design-system.md#mosaic)).

## Tiles

Four tiles in the mosaic grid, as on the canvas; on a phone they stack in this order.

1. **Greeting** (`#1F6B35`): «Seja bem-vinda, [primeiro nome]!», «bem-vindo» or «bem-vinde» by the profile's pronoun (`ela`, `ele`, `elu`), «bem-vinde» when none is chosen. Below it, one short line («Bom te ver de novo por aqui.»). The first name is the first word of the display name.
2. **Feeds fixados** (`#2F5D46`): the member's pinned feeds from Discussões and Comunidade as pill links, each with its area («Discussões ·»), its title and its place. **No diaries here**: the one pinned diary has its own tile. A **gold dot** (`#E6C36A`, 10 px) marks a feed with messages newer than the member's last visit to it, with the hidden text «, tem novidade» for screen readers. Until Discussões and Comunidade exist, the tile shows its empty state.
3. **Mural de avisos** (`#16201A` with its border): the community notices, newest first, each with a title, a date and up to two lines of text. **Admins edit it** (`V2InicioAdmin`): add, edit and remove a notice from the tile itself. Members only read. **A notice lasts 24 hours** from its publication and then disappears for everyone; until then an admin may edit or delete it, and editing does not restart the 24 hours. This is where Discord's `avisos-e-anuncios` and the welcome and rules land.
4. **Diário fixado** (`#C9A24A`, the whole tile a link): the member's one pinned diary ([diaries.md](diaries.md#pinning)), with its title, its `@apelido`, its strains, its last message and the gold dot when it `hasNew`.

No tile repeats what the page already says: no section-title tiles, counters or tips ([design-system.md](../design-system.md#mosaic)).

## States

- **Empty** (`V2InicioVazio`): no pins and no notices. The greeting stays; the pinned feeds tile reads «Nenhum feed fixado.»; the notices tile reads «Nenhum aviso por enquanto.»; with no pinned diary, its tile invites to «Ver diários» (link to the list).
- **Loading** (`V2InicioCarregando`): each tile keeps its size and shows a still placeholder (no shimmer under `prefers-reduced-motion`), and the greeting waits for the profile rather than guessing a pronoun.
- **Error** (`V2InicioErro`): a tile whose data failed shows the design system's error message with «Tentar de novo»; the others still render. Errors never move the grid.

## First sign-in: the nickname

Decided by the owner (2026-12-09). Canvas: «Início — primeiro acesso (pede @apelido)».

- Every member who has no `@apelido`, new or existing, gets a **required dialog over Início** at sign-in: the `@apelido` field and the warning «Seu @apelido é público. Ele aparece nos seus diários, inclusive para quem lê pelo link sem entrar no OG Lab. Não use seu nome real nem dados que identifiquem você.», with one action, «Salvar».
- **It cannot be skipped**: no close button, Esc does nothing, focus stays inside the dialog, and nothing else in the app (menu included) is usable until it is saved. «Sair» stays reachable inside the dialog, so a person is never trapped.
- Saving calls `PUT /profile/identity` ([`contracts/profile/v1/`](../../contracts/profile/v1/README.md)); a taken or reserved nickname shows «Esse @apelido já está em uso.» next to the field, with focus on it. Once saved the dialog closes and Início is usable; the nickname is edited later in the profile.
- The server stays the rule: an account without a nickname is refused by the diary routes (`nickname-required`).

## Pronoun at sign-up

Later, the invite's «definir senha» step also asks the pronoun (optional, same three choices), so the first Início already greets correctly. Until then a member sets it in the profile.

## Contract

The greeting reads `GET /profile` ([`contracts/profile/v1/`](../../contracts/profile/v1/README.md)); the pinned diary reads `GET /diaries/pinned` ([`contracts/diaries/v1/`](../../contracts/diaries/v1/README.md)), whose `hasNew` drives the gold dot. The pinned feeds of Discussões and Comunidade come with those areas' contracts. The notice board, its 24-hour expiry included, needs its own contract (`contracts/home/v1/`), written with the Início's implementation.

## Settled with the owner (2026-12-09)

One pinned diary per member, shown in its own tile; notices last 24 hours.
